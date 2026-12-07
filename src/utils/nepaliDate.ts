export interface BsDate {
  year: number;
  month: number; // 1 = Baisakh ... 12 = Chaitra
  day: number;
}

export const NEPALI_MONTHS = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

export const NEPALI_MONTHS_SHORT = [
  'Bai', 'Jes', 'Ash', 'Shr', 'Bha', 'Asw', 'Kar', 'Man', 'Pou', 'Mag', 'Fal', 'Cha',
] as const;

// Official Bikram Sambat month day lengths for BS 2070 to BS 2095
// Reference anchor: BS 2070-01-01 = AD 2013-04-14 (UTC midnight)
const BS_MONTH_DAYS: Record<number, readonly number[]> = {
  2070: [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30],
  2071: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2072: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2073: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2074: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2077: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 31, 32, 32, 31, 30, 30, 30, 29, 30, 30, 30],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2085: [30, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2086: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2087: [31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2088: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2089: [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30],
  2090: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2091: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2092: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2093: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2094: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2095: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
};

const REF_AD_UTC = Date.UTC(2013, 3, 14); // 2013-04-14 = BS 2070-01-01
const MS_PER_DAY = 86_400_000;

export const SUPPORTED_BS_YEARS = Object.keys(BS_MONTH_DAYS).map(Number);

export function getDaysInBsMonth(year: number, month: number): number {
  const days = BS_MONTH_DAYS[year];
  if (!days || month < 1 || month > 12) return 30;
  return days[month - 1];
}

export function adToBs(adDate: Date): BsDate {
  // Convert to Nepal local calendar date (UTC+05:45) if using current clock, or use date's Y/M/D
  const targetUtc = Date.UTC(adDate.getFullYear(), adDate.getMonth(), adDate.getDate());
  let diffDays = Math.floor((targetUtc - REF_AD_UTC) / MS_PER_DAY);

  if (diffDays < 0) {
    return { year: 2070, month: 1, day: 1 };
  }

  for (const year of SUPPORTED_BS_YEARS) {
    const months = BS_MONTH_DAYS[year];
    for (let m = 0; m < 12; m++) {
      const mDays = months[m];
      if (diffDays < mDays) {
        return { year, month: m + 1, day: diffDays + 1 };
      }
      diffDays -= mDays;
    }
  }
  return { year: 2095, month: 12, day: 30 };
}

export function bsToAd(year: number, month: number, day: number): Date {
  let totalDays = 0;
  for (let y = 2070; y < year; y++) {
    const months = BS_MONTH_DAYS[y];
    if (!months) break;
    totalDays += months.reduce((a, b) => a + b, 0);
  }
  const currentMonths = BS_MONTH_DAYS[year] || BS_MONTH_DAYS[2083];
  for (let m = 0; m < month - 1; m++) {
    totalDays += currentMonths[m];
  }
  totalDays += Math.max(0, day - 1);
  return new Date(REF_AD_UTC + totalDays * MS_PER_DAY);
}

export function todayBs(): BsDate {
  // Compute current date in Asia/Kathmandu (+05:45)
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const nepalDate = new Date(utcMs + (5 * 60 + 45) * 60_000);
  return adToBs(nepalDate);
}

export function formatBsDate(bs: BsDate): string {
  const y = String(bs.year).padStart(4, '0');
  const m = String(bs.month).padStart(2, '0');
  const d = String(bs.day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayBsString(): string {
  return formatBsDate(todayBs());
}

export function parseBsString(bsStr: string): BsDate {
  const parts = (bsStr || '').split('-').map(Number);
  if (parts.length === 3 && parts[0] >= 2070 && parts[1] >= 1 && parts[1] <= 12 && parts[2] >= 1 && parts[2] <= 32) {
    return { year: parts[0], month: parts[1], day: parts[2] };
  }
  return todayBs();
}

export function formatBsReadable(bsStr: string): string {
  const bs = parseBsString(bsStr);
  const monthName = NEPALI_MONTHS[bs.month - 1] || 'Shrawan';
  return `${bs.day} ${monthName} ${bs.year}`;
}

export function formatBsShort(bsStr: string): string {
  const bs = parseBsString(bsStr);
  const monthShort = NEPALI_MONTHS_SHORT[bs.month - 1] || 'Shr';
  return `${bs.day} ${monthShort} ${bs.year}`;
}

/**
 * Nepal Fiscal Year (Aarthik Barsha) starts on Shrawan 1 (BS month 4)
 * and ends on Ashadh 31/32 (BS month 3 of the following year).
 * Example: 2083-04-01 -> "2083/84", 2083-03-31 -> "2082/83"
 */
export function getFiscalYearFromBs(bs: BsDate): string {
  const startYear = bs.month >= 4 ? bs.year : bs.year - 1;
  const endShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}/${endShort}`;
}

export function getFiscalYearFromBsString(bsStr: string): string {
  return getFiscalYearFromBs(parseBsString(bsStr));
}

export function getCurrentFiscalYear(): string {
  return getFiscalYearFromBs(todayBs());
}

export interface FiscalMonthOption {
  bsYear: number;
  bsMonth: number;
  label: string;
  shortLabel: string;
  key: string; // e.g., "2083-04"
}

/**
 * Returns the 12 Nepali months in Fiscal Year order:
 * Shrawan (4) .. Chaitra (12) of startYear, then Baisakh (1) .. Ashadh (3) of startYear+1.
 */
export function getFiscalYearMonths(fiscalYear: string): FiscalMonthOption[] {
  const startYear = Number(fiscalYear.split('/')[0]) || todayBs().year;
  const order: Array<{ y: number; m: number }> = [
    { y: startYear, m: 4 },
    { y: startYear, m: 5 },
    { y: startYear, m: 6 },
    { y: startYear, m: 7 },
    { y: startYear, m: 8 },
    { y: startYear, m: 9 },
    { y: startYear, m: 10 },
    { y: startYear, m: 11 },
    { y: startYear, m: 12 },
    { y: startYear + 1, m: 1 },
    { y: startYear + 1, m: 2 },
    { y: startYear + 1, m: 3 },
  ];
  return order.map(({ y, m }) => ({
    bsYear: y,
    bsMonth: m,
    label: `${NEPALI_MONTHS[m - 1]} ${y}`,
    shortLabel: `${NEPALI_MONTHS_SHORT[m - 1]} ${String(y).slice(-2)}`,
    key: `${y}-${String(m).padStart(2, '0')}`,
  }));
}

export function getAvailableFiscalYears(centerBsYear?: number): string[] {
  const y = centerBsYear ?? todayBs().year;
  const years: string[] = [];
  for (let start = y - 2; start <= y + 1; start++) {
    years.push(`${start}/${String((start + 1) % 100).padStart(2, '0')}`);
  }
  return years;
}
