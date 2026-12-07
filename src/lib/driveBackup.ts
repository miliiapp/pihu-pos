export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime: string;
  size?: string;
}

const BACKUP_PREFIX = 'PIHU_POS_Backup_';
const LEGACY_PREFIX = 'VoltDesk_Nepal_Backup_';

export async function listDriveBackups(accessToken: string): Promise<DriveBackupFile[]> {
  const q = encodeURIComponent(
    `(name contains '${BACKUP_PREFIX}' or name contains '${LEGACY_PREFIX}') and mimeType = 'application/json' and trashed = false`
  );
  const fields = encodeURIComponent('files(id,name,modifiedTime,size)');
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=20&fields=${fields}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive list failed (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { files?: DriveBackupFile[] };
  return data.files ?? [];
}

export async function uploadBackupToDrive(
  accessToken: string,
  bsDate: string,
  companyName: string,
  payload: Record<string, unknown>
): Promise<DriveBackupFile> {
  const safeName = companyName.replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 28) || 'Store';
  const timeStamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
  const filename = `${BACKUP_PREFIX}${safeName}_${bsDate}_${timeStamp}.json`;

  const metadata = {
    name: filename,
    mimeType: 'application/json',
    description: `PIHU POS Store Backup (${bsDate} BS)`,
  };

  const boundary = 'pihu_pos_boundary_' + Date.now();
  const body = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(payload, null, 2),
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive upload failed (${res.status}): ${errText}`);
  }
  return (await res.json()) as DriveBackupFile;
}

export async function downloadDriveBackup<T = Record<string, unknown>>(
  accessToken: string,
  fileId: string
): Promise<T> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive download failed (${res.status}): ${errText}`);
  }
  return (await res.json()) as T;
}

export async function deleteDriveBackup(
  accessToken: string,
  fileId: string
): Promise<void> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok && res.status !== 204) {
    const errText = await res.text();
    throw new Error(`Google Drive delete failed (${res.status}): ${errText}`);
  }
}
