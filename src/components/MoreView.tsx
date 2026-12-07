import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronRight,
  Cloud,
  Download,
  FileSpreadsheet,
  FileText,
  HardDrive,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
  Truck,
  Upload,
  Users,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  deleteDriveBackup,
  downloadDriveBackup,
  DriveBackupFile,
  listDriveBackups,
  uploadBackupToDrive,
} from '../lib/driveBackup';
import {
  buildBackupSnapshot,
  restoreStoreSnapshot,
  StoreBackupSnapshot,
  syncLocalWorkspaceToCloud,
  updateStoreProfile,
} from '../lib/storeService';
import { AuthSession } from '../lib/authStore';
import {
  getAutoBackupMeta,
  getLatestAutoBackupSnapshot,
  restoreFromAutoBackup,
} from '../lib/localStore';
import { MoreSubView } from '../types/store';
import { downloadJson } from '../utils/formatters';
import { getAvailableFiscalYears, todayBsString } from '../utils/nepaliDate';
import { AuthorizedUsersView } from './AuthorizedUsersView';
import { PurchasesView } from './PurchasesView';
import { PWAInstallButton } from './PWAInstallButton';
import { ReportsView } from './ReportsView';
import { SalesReturnView } from './SalesReturnView';

interface MoreViewProps {
  subView: MoreSubView;
  setSubView: (v: MoreSubView) => void;
  authSession: AuthSession;
  onLogout: () => void;
}

export const MoreView: React.FC<MoreViewProps> = ({
  subView,
  setSubView,
  authSession,
  onLogout,
}) => {
  const {
    store,
    stores,
    selectStore,
    storageMode,
    user,
    isOwner,
    products,
    customers,
    suppliers,
    sales,
    salesReturns,
    purchases,
    payments,
    driveAccessToken,
    refreshDriveToken,
    signIn,
    signOut,
    resetDemoData,
    clearLocalData,
    showToast,
  } = useStore();

  // Company Setup State
  const [companyName, setCompanyName] = useState(store.companyName);
  const [address, setAddress] = useState(store.address);
  const [phone, setPhone] = useState(store.phone);
  const [vatPanNo, setVatPanNo] = useState(store.vatPanNo);
  const [currentFiscalYear, setCurrentFiscalYear] = useState(store.currentFiscalYear);
  const [vatRate, setVatRate] = useState(String(store.vatRate ?? 13));
  const [staffEmailsText, setStaffEmailsText] = useState((store.staffEmails || []).join('\n'));
  const [savingCompany, setSavingCompany] = useState(false);

  // Cloud Sync & Drive Backup State
  const [driveFiles, setDriveFiles] = useState<DriveBackupFile[]>([]);
  const [driveBusy, setDriveBusy] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<{
    sourceLabel: string;
    snapshot: StoreBackupSnapshot;
  } | null>(null);
  const [pendingDeleteDriveFile, setPendingDeleteDriveFile] = useState<DriveBackupFile | null>(
    null
  );
  const [confirmLocalAction, setConfirmLocalAction] = useState<'reset' | 'clear' | null>(null);
  const localJsonInputRef = useRef<HTMLInputElement | null>(null);

  if (subView === 'purchases') {
    return <PurchasesView onBack={() => setSubView('menu')} />;
  }
  if (subView === 'sales-return') {
    return <SalesReturnView onBack={() => setSubView('menu')} />;
  }
  if (subView === 'monthly-reports') {
    return <ReportsView mode="monthly" onBack={() => setSubView('menu')} />;
  }
  if (subView === 'profit-report') {
    return <ReportsView mode="profit" onBack={() => setSubView('menu')} />;
  }
  if (subView === 'due-report') {
    return <ReportsView mode="due" onBack={() => setSubView('menu')} />;
  }
  if (subView === 'sales-history') {
    return <ReportsView mode="history" onBack={() => setSubView('menu')} />;
  }

  const openCompanySetup = () => {
    setCompanyName(store.companyName);
    setAddress(store.address);
    setPhone(store.phone);
    setVatPanNo(store.vatPanNo);
    setCurrentFiscalYear(store.currentFiscalYear);
    setVatRate(String(store.vatRate ?? 13));
    setStaffEmailsText((store.staffEmails || []).join('\n'));
    setSubView('company-setup');
  };

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner) return;
    setSavingCompany(true);
    try {
      const emails = staffEmailsText
        .split(/[\n,]+/)
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      await updateStoreProfile(
        store.id,
        {
          companyName,
          address,
          phone,
          vatPanNo,
          currentFiscalYear,
          vatRate: Number(vatRate) || 13,
          staffEmails: emails,
        },
        store.ownerEmail
      );
      showToast('Company profile & multi-phone settings updated.');
    } catch {
      showToast('Failed to update company settings.', 'error');
    } finally {
      setSavingCompany(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    try {
      await signIn();
      showToast('Connected with Google. Cloud sync & Google Drive backups ready.');
    } catch {
      showToast('Google sign-in was cancelled or blocked.', 'error');
    } finally {
      setSigningIn(false);
    }
  };

  const handleUploadLocalToCloud = async () => {
    if (!user) {
      await handleGoogleSignIn();
      return;
    }
    setSyncingCloud(true);
    try {
      const newCloudId = await syncLocalWorkspaceToCloud({
        ownerUid: user.uid,
        ownerEmail: user.email || 'owner@pihupos.local',
      });
      selectStore(newCloudId);
      showToast('Uploaded PIHU POS store to real-time Cloud Sync for 2–3 phones.');
    } catch {
      showToast('Could not upload local store to Cloud Sync.', 'error');
    } finally {
      setSyncingCloud(false);
    }
  };

  // --- Google Drive Helpers ---
  const ensureToken = async (): Promise<string | null> => {
    try {
      const token = driveAccessToken || (await refreshDriveToken());
      if (!token) {
        showToast('Connect Google to authorize Google Drive backups.', 'error');
        return null;
      }
      return token;
    } catch {
      showToast('Could not authorize Google Drive right now.', 'error');
      return null;
    }
  };

  const handleRefreshDriveList = async () => {
    setDriveBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const files = await listDriveBackups(token);
      setDriveFiles(files);
      showToast(`Found ${files.length} backup file(s) in Google Drive.`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Could not fetch Google Drive backups.',
        'error'
      );
    } finally {
      setDriveBusy(false);
    }
  };

  const handleBackupToDrive = async () => {
    setDriveBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const snapshot = buildBackupSnapshot({
        store,
        products,
        customers,
        suppliers,
        sales,
        salesReturns,
        purchases,
        payments,
      });
      const uploaded = await uploadBackupToDrive(
        token,
        todayBsString(),
        store.companyName,
        snapshot as unknown as Record<string, unknown>
      );
      setDriveFiles((prev) => [uploaded, ...prev]);
      showToast(`Uploaded "${uploaded.name}" to Google Drive.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Google Drive backup failed.', 'error');
    } finally {
      setDriveBusy(false);
    }
  };

  const handlePrepareDriveRestore = async (file: DriveBackupFile) => {
    setDriveBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      const snapshot = await downloadDriveBackup<StoreBackupSnapshot>(token, file.id);
      setPendingRestore({ sourceLabel: `Google Drive: ${file.name}`, snapshot });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not download backup.', 'error');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore) return;
    setDriveBusy(true);
    try {
      const res = await restoreStoreSnapshot(store.id, pendingRestore.snapshot, {
        products: new Set(products.map((p) => p.id)),
        customers: new Set(customers.map((c) => c.id)),
        suppliers: new Set(suppliers.map((s) => s.id)),
      });
      showToast(`Restored ${res.restoredCount} records into ${store.companyName}.`);
      setPendingRestore(null);
    } catch {
      showToast('Failed to restore backup snapshot.', 'error');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleConfirmDeleteDriveFile = async () => {
    if (!pendingDeleteDriveFile) return;
    setDriveBusy(true);
    try {
      const token = await ensureToken();
      if (!token) return;
      await deleteDriveBackup(token, pendingDeleteDriveFile.id);
      setDriveFiles((prev) => prev.filter((f) => f.id !== pendingDeleteDriveFile.id));
      showToast(`Deleted "${pendingDeleteDriveFile.name}" from Google Drive.`);
      setPendingDeleteDriveFile(null);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete Drive file.', 'error');
    } finally {
      setDriveBusy(false);
    }
  };

  const handleDownloadLocalJson = () => {
    const snapshot = buildBackupSnapshot({
      store,
      products,
      customers,
      suppliers,
      sales,
      salesReturns,
      purchases,
      payments,
    });
    downloadJson(`PIHU_POS_Backup_${todayBsString()}.json`, snapshot);
    showToast('Downloaded full PIHU POS local JSON backup.');
  };

  const handleLocalJsonImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as StoreBackupSnapshot;
      setPendingRestore({ sourceLabel: `Local File: ${file.name}`, snapshot: parsed });
    } catch {
      showToast('Invalid JSON backup file.', 'error');
    }
    e.target.value = '';
  };

  // --- AUTHORIZED USERS & PINS VIEW ---
  if (subView === 'authorized-users') {
    return (
      <AuthorizedUsersView
        authSession={authSession}
        onBack={() => setSubView('menu')}
        onLogout={onLogout}
      />
    );
  }

  // --- COMPANY SETUP VIEW ---
  if (subView === 'company-setup') {
    return (
      <div className="space-y-5 max-w-2xl">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubView('menu')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Company Setup &amp; Multi-Phone Sync</h1>
            <p className="text-xs text-slate-500">
              Printed on every Nepal VAT &amp; PAN Bill · Fiscal Year starts Shrawan 1
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleSaveCompany(e)}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Company / Store Name *
            </label>
            <input
              type="text"
              required
              disabled={!isOwner}
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm disabled:bg-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="tel"
                disabled={!isOwner}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01-XXXXXXX / 98XXXXXXXX"
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 font-numeric text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                VAT / PAN Number
              </label>
              <input
                type="text"
                disabled={!isOwner}
                value={vatPanNo}
                onChange={(e) => setVatPanNo(e.target.value)}
                placeholder="9-digit IRD VAT/PAN No."
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 font-numeric text-sm disabled:bg-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Store Address</label>
            <input
              type="text"
              disabled={!isOwner}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="New Road, Kathmandu, Nepal"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 text-sm disabled:bg-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fiscal Year (Starts Shrawan 1)
              </label>
              <select
                disabled={!isOwner}
                value={currentFiscalYear}
                onChange={(e) => setCurrentFiscalYear(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 font-numeric text-sm disabled:bg-slate-100"
              >
                {getAvailableFiscalYears().map((fy) => (
                  <option key={fy} value={fy}>
                    FY {fy}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nepal VAT Rate (%)
              </label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                disabled={!isOwner}
                value={vatRate}
                onChange={(e) => setVatRate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 font-numeric text-sm disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* 2-3 Mobile Team Sync */}
          <div className="pt-3 border-t border-slate-100 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-800">
              Staff Google Emails for 2–3 Mobile Sync (max 5, one per line)
            </label>
            <p className="text-[11px] text-slate-500">
              When your counter staff sign in on their Android phones with these Google emails, they
              automatically sync with your cloud store in real time.
            </p>
            <textarea
              rows={3}
              disabled={!isOwner}
              value={staffEmailsText}
              onChange={(e) => setStaffEmailsText(e.target.value)}
              placeholder="staff1@gmail.com&#10;staff2@gmail.com"
              className="w-full rounded-xl border border-slate-300 p-3 font-numeric text-xs disabled:bg-slate-100 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {isOwner ? (
            <button
              type="submit"
              disabled={savingCompany}
              className="w-full min-h-[46px] rounded-xl bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {savingCompany ? 'Saving Settings...' : 'Save Company Setup'}
            </button>
          ) : (
            <p className="text-xs text-slate-500">
              Signed in as staff ({user?.email}). Only the store owner ({store.ownerEmail}) can edit
              company setup.
            </p>
          )}
        </form>
      </div>
    );
  }

  // --- CLOUD SYNC, GOOGLE DRIVE & LOCAL BACKUP VIEW ---
  if (subView === 'backup-drive') {
    const cloudStores = stores.filter((s) => s.id !== 'local-offline-store');

    return (
      <div className="space-y-5 max-w-2xl">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSubView('menu')}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Cloud Sync, Google Drive &amp; Offline Storage
            </h1>
            <p className="text-xs text-slate-500">
              Works 100% offline on this phone · Optional Google sync across 2–3 devices
            </p>
          </div>
        </div>

        {/* Multi-Phone Firebase Cloud Sync Card */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-700" />
                Real-Time Sync (2–3 Android Phones)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {storageMode === 'cloud'
                  ? `Active: Cloud Sync (${store.companyName}) · Synced as ${user?.email}`
                  : 'Active: Offline Device Mode (0ms local storage, zero internet required)'}
              </p>
            </div>
            {storageMode === 'cloud' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <HardDrive className="w-5 h-5 text-blue-700 shrink-0" />
            )}
          </div>

          {!user ? (
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleGoogleSignIn()}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-content-wrapper">
                <svg className="gsi-material-button-icon" viewBox="0 0 48 48" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>
                  {signingIn
                    ? 'Connecting Google...'
                    : 'Sign in with Google for Cloud Sync & Drive'}
                </span>
              </div>
            </button>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">
                  Google Account: <strong className="text-slate-900">{user.email}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="text-red-600 font-semibold hover:underline"
                >
                  Disconnect
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {storageMode === 'local' && (
                  <button
                    type="button"
                    disabled={syncingCloud}
                    onClick={() => void handleUploadLocalToCloud()}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                  >
                    <Cloud className="w-4 h-4" />
                    {syncingCloud ? 'Uploading to Cloud...' : 'Sync Local Store to Cloud'}
                  </button>
                )}

                {stores.length > 1 && (
                  <select
                    value={store.id}
                    onChange={(e) => {
                      selectStore(e.target.value);
                      showToast('Switched active store workspace.');
                    }}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
                  >
                    <option value="local-offline-store">
                      Offline Device · {stores[0]?.companyName}
                    </option>
                    {cloudStores.map((cs) => (
                      <option key={cs.id} value={cs.id}>
                        Cloud Sync · {cs.companyName}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Google Drive Actions */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Cloud className="w-4 h-4 text-blue-700" />
              Google Drive JSON Backups
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Archive complete PIHU POS snapshots (products, customers, VAT/PAN bills, purchases)
              directly to your Google Drive.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={driveBusy}
              onClick={() => void handleBackupToDrive()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              {driveBusy ? 'Working...' : 'Back Up to Google Drive'}
            </button>
            <button
              type="button"
              disabled={driveBusy}
              onClick={() => void handleRefreshDriveList()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className="w-4 h-4" />
              List Drive Backups
            </button>
          </div>

          {driveFiles.length > 0 && (
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 overflow-hidden">
              {driveFiles.map((f) => (
                <div
                  key={f.id}
                  className="px-3.5 py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 truncate">{f.name}</div>
                    <div className="text-[11px] text-slate-500 font-numeric">
                      {new Date(f.modifiedTime).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={driveBusy}
                      onClick={() => void handlePrepareDriveRestore(f)}
                      className="min-h-[34px] px-2.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-800 font-semibold hover:bg-blue-100"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      disabled={driveBusy}
                      onClick={() => setPendingDeleteDriveFile(f)}
                      title="Delete Drive Backup"
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg border border-slate-200 text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Local Device Backup, Demo Reset & Android PWA Install */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900">Local Device Storage &amp; Phone App</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDownloadLocalJson}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Download className="w-4 h-4" />
              Download Local JSON
            </button>
            <button
              type="button"
              onClick={() => localJsonInputRef.current?.click()}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Upload className="w-4 h-4" />
              Import Local JSON
            </button>
            <input
              ref={localJsonInputRef}
              type="file"
              accept="application/json"
              onChange={(e) => void handleLocalJsonImport(e)}
              className="hidden"
            />
          </div>

          {storageMode === 'local' && (
            <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmLocalAction('reset')}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
              >
                <Sparkles className="w-4 h-4" />
                Restore Sample Nepal Store
              </button>
              <button
                type="button"
                onClick={() => setConfirmLocalAction('clear')}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50/70 px-3.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="w-4 h-4" />
                Start Fresh (Clear Data)
              </button>
            </div>
          )}

          {/* Automatic Local + IndexedDB Backup Status */}
          {(() => {
            const autoMeta = getAutoBackupMeta();
            return (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="text-xs font-bold text-emerald-900">
                      Auto-Backup Active (Local + IndexedDB)
                    </span>
                  </div>
                  {autoMeta && (
                    <span className="text-[11px] font-numeric text-emerald-800">
                      {autoMeta.recordCount} records
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-emerald-800">
                  {autoMeta
                    ? `Last automatic snapshot: ${new Date(autoMeta.savedAt).toLocaleString()}`
                    : 'Every change is automatically backed up to device storage & IndexedDB.'}
                </p>
                {autoMeta && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const res = restoreFromAutoBackup();
                        if (res.ok) {
                          showToast(`Restored ${res.recordCount} records from auto-backup.`);
                        } else {
                          showToast(res.error, 'error');
                        }
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800"
                    >
                      Restore Latest Auto-Backup
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const snap = getLatestAutoBackupSnapshot();
                        if (!snap) {
                          showToast('No auto-backup snapshot available.', 'error');
                          return;
                        }
                        downloadJson(`PIHU_POS_AutoBackup_${todayBsString()}.json`, snap.state);
                        showToast('Downloaded latest auto-backup JSON.');
                      }}
                      className="min-h-[36px] px-3 rounded-lg border border-emerald-300 bg-white text-emerald-800 text-xs font-semibold hover:bg-emerald-50"
                    >
                      Download Auto-Backup
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          <PWAInstallButton variant="full" />
        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-sm font-semibold text-red-700 hover:bg-red-100"
        >
          <Lock className="w-4 h-4" />
          Lock / Sign Out POS ({authSession.name})
        </button>
        </div>

        {/* Confirmation Modal for Local Reset / Clear */}
        {confirmLocalAction && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <h3 className="text-base font-bold text-slate-900">
                {confirmLocalAction === 'reset'
                  ? 'Restore Sample Nepal Store?'
                  : 'Clear All Local Offline Data?'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {confirmLocalAction === 'reset'
                  ? 'This resets your offline device workspace back to the preloaded PIHU Electronics & Mobiles catalog, customers, purchases, and sample VAT/PAN bills.'
                  : 'This empties products, customers, bills, and purchases from this device so you can start entering your own live store inventory from zero.'}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmLocalAction(null)}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (confirmLocalAction === 'reset') {
                      resetDemoData();
                    } else {
                      clearLocalData();
                    }
                    setConfirmLocalAction(null);
                  }}
                  className={`flex-1 min-h-[42px] rounded-xl text-xs font-semibold text-white ${
                    confirmLocalAction === 'reset'
                      ? 'bg-blue-700 hover:bg-blue-800'
                      : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {confirmLocalAction === 'reset' ? 'Restore Sample Data' : 'Clear All Data'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Explicit Confirmation Modal for Restoring Snapshot */}
        {pendingRestore && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <h3 className="text-base font-bold text-slate-900">Confirm Store Restore?</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                This will merge and overwrite matching products, customers, and suppliers in{' '}
                <strong>{store.companyName}</strong> from{' '}
                <strong>{pendingRestore.sourceLabel}</strong> (exported{' '}
                <span className="font-numeric">{pendingRestore.snapshot.exportedBsDate}</span> BS):
              </p>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs font-numeric text-slate-700 space-y-1">
                <div>Products: {pendingRestore.snapshot.products?.length ?? 0}</div>
                <div>Customers: {pendingRestore.snapshot.customers?.length ?? 0}</div>
                <div>Suppliers: {pendingRestore.snapshot.suppliers?.length ?? 0}</div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingRestore(null)}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={driveBusy}
                  onClick={() => void handleConfirmRestore()}
                  className="flex-1 min-h-[42px] rounded-xl bg-blue-700 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                >
                  {driveBusy ? 'Restoring...' : 'Confirm Restore'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Explicit Confirmation Modal for Deleting Google Drive File */}
        {pendingDeleteDriveFile && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
            <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <h3 className="text-base font-bold text-slate-900">Delete Backup from Google Drive?</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Are you sure you want to permanently delete{' '}
                <strong>{pendingDeleteDriveFile.name}</strong> from your Google Drive? This action
                cannot be undone.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteDriveFile(null)}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={driveBusy}
                  onClick={() => void handleConfirmDeleteDriveFile()}
                  className="flex-1 min-h-[42px] rounded-xl bg-red-600 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {driveBusy ? 'Deleting...' : 'Delete File'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- MAIN "MORE" CONTROL & MODULES MENU ---
  const menuGroups: Array<{
    title: string;
    items: Array<{
      label: string;
      desc: string;
      icon: React.ReactNode;
      action: () => void;
    }>;
  }> = [
    {
      title: 'Store Operations',
      items: [
        {
          label: 'Purchases & Supplier Ledger',
          desc: 'Stock-in bills, discount, shipping/extra charges & weighted avg cost',
          icon: <Truck className="w-5 h-5 text-blue-700" />,
          action: () => setSubView('purchases'),
        },
        {
          label: 'Sales Return (By Bill Number)',
          desc: 'Fetch any VAT/PAN bill, return items, restock & adjust dues',
          icon: <RotateCcw className="w-5 h-5 text-red-600" />,
          action: () => setSubView('sales-return'),
        },
        {
          label: 'Sales Bills Archive',
          desc: 'Search, reprint, or re-send any PAN or VAT bill via WhatsApp',
          icon: <FileText className="w-5 h-5 text-slate-700" />,
          action: () => setSubView('sales-history'),
        },
      ],
    },
    {
      title: 'Nepal Accounting & Reports',
      items: [
        {
          label: 'Monthly VAT & PAN Reports',
          desc: 'Nepali month-wise (Shrawan–Ashadh) VAT 13% & PAN bill registers',
          icon: <FileSpreadsheet className="w-5 h-5 text-blue-700" />,
          action: () => setSubView('monthly-reports'),
        },
        {
          label: 'Profit & Margin Report',
          desc: 'Weighted-average purchase price profit & total purchase vs. sales',
          icon: <TrendingUp className="w-5 h-5 text-emerald-700" />,
          action: () => setSubView('profit-report'),
        },
        {
          label: 'Full Due Report',
          desc: 'Customer credit receivables, credit limits & supplier payables',
          icon: <Users className="w-5 h-5 text-amber-700" />,
          action: () => setSubView('due-report'),
        },
      ],
    },
    {
      title: 'Company Setup, Devices & Backup',
      items: [
        {
          label: 'Authorized Users & PINs',
          desc: 'Manage phone numbers, 4-digit PINs & owner/staff access',
          icon: <ShieldCheck className="w-5 h-5 text-blue-700" />,
          action: () => setSubView('authorized-users'),
        },
        {
          label: 'Company Setup & Team Phones',
          desc: 'Store name, address, phone, VAT/PAN no., Shrawan 1 FY & 2–3 phone emails',
          icon: <Building2 className="w-5 h-5 text-slate-700" />,
          action: openCompanySetup,
        },
        {
          label: 'Cloud Sync, Google Drive & Offline Data',
          desc: 'Sync across 2–3 phones, Google Drive backup, JSON export or reset store',
          icon: <Cloud className="w-5 h-5 text-blue-700" />,
          action: () => setSubView('backup-drive'),
        },
      ],
    },
  ];

  return (
    <div className="space-y-5 max-w-3xl">
      {menuGroups.map((group) => (
        <div key={group.title} className="space-y-2">
          <h2 className="text-xs font-semibold text-slate-500 px-1">{group.title}</h2>
          <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
            {group.items.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.action}
                className="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0">
                    {item.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900">{item.label}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            ))}
          </div>
        </div>
      ))}

      {/* Install PWA + Optional Google Sync / Sign Out */}
      <div className="space-y-3 pt-1">
        <PWAInstallButton variant="full" />
        <button
          type="button"
          onClick={onLogout}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-sm font-semibold text-red-700 hover:bg-red-100"
        >
          <Lock className="w-4 h-4" />
          Lock / Sign Out POS ({authSession.name})
        </button>
        {user ? (
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="w-4 h-4" />
            Sign Out Google ({user.email})
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSubView('backup-drive')}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 text-sm font-semibold text-blue-800 hover:bg-blue-100"
          >
            <Cloud className="w-4 h-4" />
            Enable 2–3 Phone Cloud Sync &amp; Google Drive
          </button>
        )}
      </div>
    </div>
  );
};
