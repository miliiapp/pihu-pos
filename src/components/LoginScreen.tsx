import React, { useEffect, useRef, useState } from 'react';
import { Delete, Eye, EyeOff, Lock, Phone, ShieldCheck } from 'lucide-react';
import {
  AuthSession,
  getRemainingLockoutSeconds,
  isValidTenDigitPhone,
  loginWithPhonePin,
  normalizePhone,
} from '../lib/authStore';
import { PihuLogo } from './PihuLogo';
import { PWAInstallBanner } from './PWAInstallBanner';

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

  const handlePhoneChange = (value: string) => {
    const normalized = normalizePhone(value).slice(0, 10);
    setPhone(normalized);
    if (error) setError(null);
  };

  const handlePinChange = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 4);
    setPin(digits);
    if (error) setError(null);
  };

  const handleKeypadDigit = (digit: string) => {
    if (lockoutSec > 0 || pin.length >= 4) return;
    const next = `${pin}${digit}`;
    setPin(next);
    if (error) setError(null);
  };

  const handleKeypadBackspace = () => {
    if (pin.length === 0) return;
    setPin((prev) => prev.slice(0, -1));
    if (error) setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidTenDigitPhone(phone)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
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

  const phoneReady = phone.length === 10;
  const canSubmit = lockoutSec <= 0 && phoneReady && pin.length === 4;

  return (
    <div className="min-h-screen bg-[#F6F8FB] flex flex-col">
      <PWAInstallBanner />

      <div className="flex-1 flex flex-col items-center justify-center px-4 py-6">
        <div className="w-full max-w-sm space-y-5">
          {/* App Brand Header */}
          <div className="flex flex-col items-center text-center space-y-2">
            <div className="rounded-2xl bg-white p-2.5 shadow-sm border border-slate-200/80">
              <PihuLogo size="lg" />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">PIHU POS</h1>
              <p className="text-xs font-medium text-slate-500 mt-0.5">
                Authorized Counter &amp; Owner Sign In
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200 px-3 py-1 text-[11px] font-semibold text-blue-800">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
              Authorized Users Only
            </div>
          </div>

          {/* Mobile-App Login Card */}
          <form
            onSubmit={handleSubmit}
            className="bg-white border border-slate-200/90 rounded-3xl shadow-sm p-5 space-y-4"
          >
            {/* 10-Digit Mobile Number */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-phone" className="text-xs font-semibold text-slate-700">
                  Mobile Number (10 digits)
                </label>
                <span
                  className={`text-[11px] font-numeric font-semibold ${
                    phoneReady ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                >
                  {phone.length}/10
                </span>
              </div>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-phone"
                  type="tel"
                  inputMode="numeric"
                  pattern="\d{10}"
                  maxLength={10}
                  autoComplete="tel"
                  autoFocus
                  required
                  value={phone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full min-h-[48px] rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 font-numeric text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>
            </div>

            {/* 4-Digit PIN */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-pin" className="text-xs font-semibold text-slate-700">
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
                  className="w-full min-h-[48px] rounded-2xl border border-slate-200 bg-slate-50/70 pl-10 pr-3.5 font-numeric text-lg tracking-[0.5em] text-slate-900 placeholder:text-slate-400 placeholder:tracking-[0.35em] focus:bg-white focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 transition-all"
                />
              </div>

              {/* 4-Digit Visual Indicator */}
              <div className="grid grid-cols-4 gap-2 mt-2.5">
                {[0, 1, 2, 3].map((idx) => {
                  const filled = idx < pin.length;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => pinInputRef.current?.focus()}
                      className={`h-9 rounded-xl border text-sm font-numeric font-bold flex items-center justify-center transition-all ${
                        filled
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-slate-50 text-slate-300'
                      }`}
                    >
                      {filled ? (showPin ? pin[idx] : '•') : '—'}
                    </button>
                  );
                })}
              </div>

              {/* Compact Touch Keypad for Mobile / Counter */}
              <div className="grid grid-cols-3 gap-1.5 mt-3">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => handleKeypadDigit(digit)}
                    className="h-10 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-slate-200/80 font-numeric text-sm font-bold text-slate-800 transition-colors"
                  >
                    {digit}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setPin('')}
                  className="h-10 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-[11px] font-semibold text-slate-500 transition-colors"
                >
                  Clear
                </button>
                <button
                  type="button"
                  onClick={() => handleKeypadDigit('0')}
                  className="h-10 rounded-xl bg-slate-50 hover:bg-slate-100 active:bg-slate-200 border border-slate-200/80 font-numeric text-sm font-bold text-slate-800 transition-colors"
                >
                  0
                </button>
                <button
                  type="button"
                  onClick={handleKeypadBackspace}
                  aria-label="Backspace PIN"
                  className="h-10 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 flex items-center justify-center text-slate-600 transition-colors"
                >
                  <Delete className="w-4 h-4" />
                </button>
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
              disabled={!canSubmit}
              className="w-full min-h-[48px] rounded-2xl bg-blue-700 text-sm font-bold text-white shadow-xs hover:bg-blue-800 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {lockoutSec > 0 ? `Locked (${lockoutSec}s)` : 'Sign In'}
            </button>
          </form>

          <p className="text-center text-[11px] text-slate-400">
            Access restricted to authorized store personnel only.
          </p>
        </div>
      </div>
    </div>
  );
};
