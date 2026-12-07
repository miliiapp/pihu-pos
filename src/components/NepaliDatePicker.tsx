import React from 'react';
import { Calendar } from 'lucide-react';
import {
  formatBsDate,
  getDaysInBsMonth,
  NEPALI_MONTHS,
  parseBsString,
  SUPPORTED_BS_YEARS,
  todayBs,
} from '../utils/nepaliDate';

interface NepaliDatePickerProps {
  value: string; // YYYY-MM-DD (BS)
  onChange: (bsDate: string) => void;
  label?: string;
  compact?: boolean;
}

export const NepaliDatePicker: React.FC<NepaliDatePickerProps> = ({
  value,
  onChange,
  label,
  compact = false,
}) => {
  const parsed = parseBsString(value);
  const maxDays = getDaysInBsMonth(parsed.year, parsed.month);

  const handleChange = (nextYear: number, nextMonth: number, nextDay: number) => {
    const clampedDay = Math.min(nextDay, getDaysInBsMonth(nextYear, nextMonth));
    onChange(formatBsDate({ year: nextYear, month: nextMonth, day: clampedDay }));
  };

  return (
    <div className={compact ? 'inline-flex flex-wrap items-center gap-1.5' : 'space-y-1.5'}>
      {label && (
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            {label} (BS)
          </label>
          <button
            type="button"
            onClick={() => onChange(formatBsDate(todayBs()))}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
          >
            Today
          </button>
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <select
          aria-label="Nepali Year (BS)"
          value={parsed.year}
          onChange={(e) => handleChange(Number(e.target.value), parsed.month, parsed.day)}
          className={`rounded-lg border border-slate-300 bg-white font-numeric text-slate-900 focus:border-blue-600 focus:outline-none ${
            compact ? 'h-9 px-2 text-xs' : 'min-h-[42px] px-2.5 text-sm'
          }`}
        >
          {SUPPORTED_BS_YEARS.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>

        <select
          aria-label="Nepali Month (BS)"
          value={parsed.month}
          onChange={(e) => handleChange(parsed.year, Number(e.target.value), parsed.day)}
          className={`rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:outline-none ${
            compact ? 'h-9 px-2 text-xs' : 'min-h-[42px] px-2.5 text-sm flex-1'
          }`}
        >
          {NEPALI_MONTHS.map((mName, idx) => (
            <option key={mName} value={idx + 1}>
              {String(idx + 1).padStart(2, '0')} - {mName}
            </option>
          ))}
        </select>

        <select
          aria-label="Nepali Day (BS)"
          value={Math.min(parsed.day, maxDays)}
          onChange={(e) => handleChange(parsed.year, parsed.month, Number(e.target.value))}
          className={`rounded-lg border border-slate-300 bg-white font-numeric text-slate-900 focus:border-blue-600 focus:outline-none ${
            compact ? 'h-9 px-2 text-xs' : 'min-h-[42px] px-2.5 text-sm'
          }`}
        >
          {Array.from({ length: maxDays }, (_, idx) => idx + 1).map((d) => (
            <option key={d} value={d}>
              {String(d).padStart(2, '0')}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
};
