import React from 'react';

export const PihuLogo: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const dims =
    size === 'sm' ? 'w-7 h-7 rounded-lg' : size === 'lg' ? 'w-11 h-11 rounded-2xl' : 'w-8 h-8 rounded-xl';

  return (
    <div
      className={`${dims} bg-gradient-to-br from-blue-800 via-blue-700 to-slate-900 flex items-center justify-center shrink-0 shadow-xs`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" className="w-[70%] h-[70%]" fill="none">
        <path
          d="M17 12 H36 C45 12 51 17.5 51 26 C51 34.5 45 40 36 40 H26 V52 H17 Z M26 20 V32 H35 C39.5 32 42 29.6 42 26 C42 22.4 39.5 20 35 20 Z"
          fill="#FFFFFF"
        />
        <rect x="30" y="45" width="20" height="7" rx="3.5" fill="#34D399" />
      </svg>
    </div>
  );
};
