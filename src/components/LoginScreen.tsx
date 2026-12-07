import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Lock, Phone, ShieldCheck } from 'lucide-react';
import {
  AuthSession,
  getRemainingLockoutSeconds,
  hasOnlyDefaultUser,
  loginWithPhonePin,
} from '../lib/authStore';
import { PihuLogo } from './PihuLogo';

interface LoginScreenProps {
  onLoginSuccess: (session: AuthSession) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockoutSec, setLockoutSec] = useState<number>(() => getRemainingLockoutSeconds());
  const pinInputRef = useRef<HTMLInputElement | null>(null);
  const showDefaultHint = hasOnlyDefaultUser();

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const timer = window.setInterval(() => {
      const rem = getRemainingLockoutSeconds();
      setLockoutSec(rem);
      if (rem <= 0) {
        setError(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSec]);

  const handlePinChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 4);
    setPin(digits);
    if (error) setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = loginWithPhonePin(phone, pin);
    if (res.ok) {
      setError(null);
      onLoginSuccess(res.session);
      return;
    }
    setError(res.error);
    if (res.lockoutSeconds) {
      setLockoutSec(res.lockoutSeconds);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm space-y-5">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-2.5">
          <PihuLogo size="lg" />
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">PIHU POS</h1>
            <p className="text-xs font-medium text-slate-500 mt-0.5">
              Nepal Electronics POS &amp; VAT/PAN Billing
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-[11px] font-semibold text-blue-800">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
            Authorized Staff &amp; Owner Access Only
          </div>
        </div>

        {/* Login Card */}
        <form
          onSubmit={handleSubmit}
          className="bg-white border border-slate-200/90 rounded-2xl shadow-sm p-5 sm:p-6 space-y-4"
        >
          <div>
            <label htmlFor="login-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Registered Phone Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="login-phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                autoFocus
                required
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="98XXXXXXXX"
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 font-numeric text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-pin" className="block text-xs font-semibold text-slate-700">
                4-Digit Security PIN
              </label>
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-800"
              >
                {showPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showPin ? 'Hide' : 'Show'}
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={pinInputRef}
                id="login-pin"
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                autoComplete="one-time-code"
                required
                value={pin}
                onChange={(e) => handlePinChange(e.target.value)}
                placeholder="••••"
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 font-numeric text-lg tracking-[0.5em] text-slate-900 placeholder:text-slate-400 placeholder:tracking-[0.35em] focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            {/* Visual 4-dot progress indicator */}
            <div className="grid grid-cols-4 gap-2 mt-2.5">
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pin.length;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => pinInputRef.current?.focus()}
                    aria-hidden="true"
                    className={`h-1.5 rounded-full transition-colors ${
                      filled ? 'bg-blue-700' : 'bg-slate-200'
                    }`}
                  />
                );
              })}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700"
            >
              {lockoutSec > 0 ? `Too many failed attempts. Try again in ${lockoutSec}s.` : error}
            </div>
          )}

          <button
            type="submit"
            disabled={lockoutSec > 0 || phone.trim().length === 0 || pin.length !== 4}
            className="w-full min-h-[48px] rounded-xl bg-blue-700 text-sm font-bold text-white shadow-xs hover:bg-blue-800 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
          >
            {lockoutSec > 0 ? `Locked (${lockoutSec}s)` : 'Sign In to POS'}
          </button>
        </form>

        {showDefaultHint && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-[11px] text-amber-900 space-y-1">
            <div className="font-bold">First-Time Owner Setup</div>
            <div>
              Phone: <span className="font-numeric font-bold">9800000000</span> · PIN:{' '}
              <span className="font-numeric font-bold">1234</span>
            </div>
            <div className="text-amber-800">
              Change this PIN or add staff in <strong>More → Authorized Users &amp; PINs</strong>.
            </div>
          </div>
        )}

        <p className="text-center text-[11px] text-slate-400">
          Need access? Ask the store owner to authorize your phone number.
        </p>
      </div>
    </div>
  );
};
