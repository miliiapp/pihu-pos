export function formatNpr(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isNeg = safe < 0;
  const abs = Math.abs(safe);
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(abs);
  return `${isNeg ? '-' : ''}Rs. ${formatted}`;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function calculateMargin(purchasePrice: number, sellingPrice: number) {
  const cost = Number.isFinite(purchasePrice) ? purchasePrice : 0;
  const sell = Number.isFinite(sellingPrice) ? sellingPrice : 0;
  const amount = round2(sell - cost);
  const percent = cost > 0 ? round2((amount / cost) * 100) : sell > 0 ? 100 : 0;
  const marginOnSell = sell > 0 ? round2((amount / sell) * 100) : 0;
  return { amount, percent, marginOnSell };
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n];
  const t = Math.floor(n / 10);
  const o = n % 10;
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t];
}

function threeDigitsToWords(n: number): string {
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (h && rem) return `${ONES[h]} Hundred ${twoDigitsToWords(rem)}`;
  if (h) return `${ONES[h]} Hundred`;
  return twoDigitsToWords(rem);
}

/**
 * Converts an NPR amount into Nepal-standard Rupees in words (Crore, Lakh, Thousand, Hundred, Paisa).
 */
export function numberToNepaliWords(amount: number): string {
  const safe = Math.abs(Number.isFinite(amount) ? amount : 0);
  const rupees = Math.floor(safe);
  const paisa = Math.round((safe - rupees) * 100);

  if (rupees === 0 && paisa === 0) return 'Rupees Zero Only';

  let n = rupees;
  const parts: string[] = [];

  const arab = Math.floor(n / 1_000_000_000);
  n %= 1_000_000_000;
  const crore = Math.floor(n / 10_000_000);
  n %= 10_000_000;
  const lakh = Math.floor(n / 100_000);
  n %= 100_000;
  const thousand = Math.floor(n / 1_000);
  n %= 1_000;
  const hundredPart = n;

  if (arab) parts.push(`${twoDigitsToWords(arab)} Arab`);
  if (crore) parts.push(`${twoDigitsToWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundredPart) parts.push(threeDigitsToWords(hundredPart));

  let result = `Rupees ${parts.join(' ') || 'Zero'}`;
  if (paisa > 0) {
    result += ` and ${twoDigitsToWords(paisa)} Paisa`;
  }
  return `${result} Only`;
}

/**
 * Normalizes a Nepal phone number (e.g. 9841234567 -> 9779841234567) and returns a WhatsApp deep link.
 */
export function buildWhatsAppUrl(phone: string, message: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  let normalized = digits;
  if (digits.length === 10 && (digits.startsWith('9') || digits.startsWith('0'))) {
    normalized = `977${digits.replace(/^0/, '')}`;
  } else if (digits.length === 9 && digits.startsWith('9')) {
    normalized = `977${digits}`;
  }
  const base = normalized ? `https://wa.me/${normalized}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(message)}`;
}

/**
 * Compresses an uploaded image file to a compact WebP/JPEG data URL (< 25KB) for Firestore storage.
 */
export function compressImageToDataUrl(file: File, maxDim = 220): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadJson(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
