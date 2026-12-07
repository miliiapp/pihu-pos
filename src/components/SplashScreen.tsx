import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { PihuLogo } from './PihuLogo';

interface SplashScreenProps {
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 950);
    const doneTimer = window.setTimeout(onComplete, 1250);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-between bg-gradient-to-b from-blue-900 via-blue-800 to-slate-900 text-white px-6 py-12 transition-opacity duration-300 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="h-6" />

      <div className="flex flex-col items-center text-center space-y-5">
        <div className="relative">
          <div className="absolute -inset-3 rounded-3xl bg-white/10 blur-md animate-pulse" />
          <div className="relative rounded-2xl bg-white p-3 shadow-2xl">
            <PihuLogo size="lg" />
          </div>
        </div>

        <div className="space-y-1.5">
          <h1 className="text-3xl font-extrabold tracking-tight text-white">PIHU POS</h1>
          <p className="text-xs font-medium text-blue-100/90">
            Nepal Electronics POS · VAT (13%) &amp; PAN Billing
          </p>
        </div>

        <div className="w-40 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div className="h-full bg-white rounded-full animate-[splashProgress_0.95s_ease-out_forwards]" />
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[11px] font-medium text-blue-100/80">
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
        100% Offline-First · Auto-Backup Enabled
      </div>

      <style>{`
        @keyframes splashProgress {
          from { width: 12%; }
          to { width: 100%; }
        }
      `}</style>
    </div>
  );
};
