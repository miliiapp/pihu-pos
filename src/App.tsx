/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Cloud,
  HardDrive,
  LayoutDashboard,
  Lock,
  Menu,
  Package,
  ShoppingBag,
  Users,
} from 'lucide-react';
import { CustomersView } from './components/CustomersView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { InventoryView } from './components/InventoryView';
import { LoginScreen } from './components/LoginScreen';
import { MoreView } from './components/MoreView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PihuLogo } from './components/PihuLogo';
import { PosView } from './components/PosView';
import { PWAInstallBanner } from './components/PWAInstallBanner';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SplashScreen } from './components/SplashScreen';
import { StoreProvider, useStore } from './context/StoreContext';
import { AuthSession, getCurrentSession, logoutSession } from './lib/authStore';
import { MoreSubView, PrimaryTab } from './types/store';
import { formatBsShort, todayBsString } from './utils/nepaliDate';

const NAV_ITEMS: Array<{
  id: PrimaryTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'pos', label: 'POS', icon: ShoppingBag },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'more', label: 'More', icon: Menu },
];

const AppShell: React.FC<{ authSession: AuthSession; onLogout: () => void }> = ({
  authSession,
  onLogout,
}) => {
  const { store, stores, storageMode, selectStore, toast } = useStore();
  const [activeTab, setActiveTab] = useState<PrimaryTab>('dashboard');
  const [moreSubView, setMoreSubView] = useState<MoreSubView>('menu');

  const handleNavigate = (tab: PrimaryTab, moreSub?: MoreSubView) => {
    setActiveTab(tab);
    if (tab === 'more') {
      setMoreSubView(moreSub ?? 'menu');
    } else {
      setMoreSubView('menu');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!navigator.onLine && (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r'))) {
        e.preventDefault();
      }
    };
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!navigator.onLine) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  const todayBs = todayBsString();

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 flex">
      <OfflineIndicator />

      {/* Desktop Left Sidebar (248px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/90 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200/80">
          <PihuLogo size="md" />
          <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
            PIHU POS
          </span>
        </div>

        {/* Store Selector & Mode Readout */}
        <div className="px-4 py-3.5 border-b border-slate-100 space-y-2">
          {stores.length > 1 ? (
            <select
              value={store.id}
              onChange={(e) => selectStore(e.target.value)}
              aria-label="Select store workspace"
              className="w-full h-9 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.companyName} {s.id === 'local-pihu-store' ? '(Offline)' : '(Cloud)'}
                </option>
              ))}
            </select>
          ) : (
            <div className="text-xs font-bold text-slate-900 truncate">{store.companyName}</div>
          )}

          <div className="flex items-center justify-between text-[11px] text-slate-500">
            <span className="font-numeric">
              {formatBsShort(todayBs)} · FY {store.currentFiscalYear}
            </span>
          </div>

          <button
            type="button"
            onClick={() => handleNavigate('more', 'backup-drive')}
            className="w-full flex items-center justify-between rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 px-2.5 py-2 text-[11px] font-semibold text-slate-700 transition-colors"
          >
            <span className="flex items-center gap-1.5 whitespace-nowrap">
              {storageMode === 'cloud' ? (
                <Cloud className="w-3.5 h-3.5 text-blue-700" />
              ) : (
                <HardDrive className="w-3.5 h-3.5 text-emerald-700" />
              )}
              {storageMode === 'cloud' ? 'Cloud Sync Active' : 'Offline Mode Ready'}
            </span>
            <span className="text-blue-700">Manage</span>
          </button>
        </div>

        <nav aria-label="Primary Sidebar Navigation" className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-700 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-500'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{authSession.name}</div>
              <div className="text-[11px] font-numeric text-slate-500 truncate">
                {authSession.phone} · {authSession.role === 'owner' ? 'Owner' : 'Staff'}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              title="Lock / Sign Out POS"
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 shrink-0"
            >
              <Lock className="w-3 h-3" />
              Lock
            </button>
          </div>
          <PWAInstallButton variant="full" />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        <PWAInstallBanner />
        {/* Compact Sticky Top Bar (52px mobile, 64px desktop) */}
        <header className="sticky top-0 z-20 h-[52px] lg:h-16 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden">
              <PihuLogo size="sm" />
            </div>
            <div className="min-w-0">
              <div className="text-sm lg:text-base font-extrabold tracking-tight text-slate-900 truncate">
                <span className="lg:hidden">PIHU POS</span>
                <span className="hidden lg:inline">{store.companyName}</span>
              </div>
              <div className="lg:hidden text-[11px] font-numeric text-slate-500 leading-none truncate">
                {todayBs} BS · {store.companyName}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="compact" />
            <button
              type="button"
              onClick={onLogout}
              title="Lock / Sign Out POS"
              className="lg:hidden min-h-[38px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock
            </button>
            {activeTab !== 'pos' && (
              <button
                type="button"
                onClick={() => handleNavigate('pos')}
                className="min-h-[38px] rounded-xl bg-blue-700 px-3.5 text-xs font-semibold text-white hover:bg-blue-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
              >
                New Bill
              </button>
            )}
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 sm:px-5 lg:px-6 py-4 sm:py-5 pb-24 lg:pb-8">
          {activeTab === 'dashboard' && <DashboardView onNavigate={handleNavigate} />}
          {activeTab === 'customers' && <CustomersView />}
          {activeTab === 'pos' && <PosView />}
          {activeTab === 'inventory' && <InventoryView />}
          {activeTab === 'more' && (
            <MoreView
              subView={moreSubView}
              setSubView={setMoreSubView}
              authSession={authSession}
              onLogout={onLogout}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar: [Dashboard | Customers | POS | Inventory | More] */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 pb-safe"
      >
        <div className="grid grid-cols-5 h-[60px] items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const isPosCenter = item.id === 'pos';

            if (isPosCenter) {
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className="flex flex-col items-center justify-center min-h-[48px] -mt-3"
                >
                  <div
                    className={`w-12 h-10 rounded-2xl flex items-center justify-center shadow-sm transition-transform active:scale-95 ${
                      active
                        ? 'bg-blue-800 text-white ring-2 ring-blue-200'
                        : 'bg-blue-700 text-white'
                    }`}
                  >
                    <Icon className="w-5 h-5 stroke-[2.2]" />
                  </div>
                  <span
                    className={`text-[10px] font-bold tracking-tight mt-0.5 leading-none whitespace-nowrap ${
                      active ? 'text-blue-800' : 'text-slate-600'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            }

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  active ? 'text-blue-700' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.8]'}`} />
                <span className="text-[10px] font-semibold tracking-tight leading-none whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 lg:bottom-6 right-4 z-50 max-w-sm rounded-xl px-4 py-3 text-xs font-semibold text-white shadow-lg ${
            toast.type === 'error'
              ? 'bg-red-700'
              : toast.type === 'info'
              ? 'bg-slate-900'
              : 'bg-emerald-700'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
};

export default function App() {
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => getCurrentSession());
  const [showSplash, setShowSplash] = useState(true);

  const handleLogout = () => {
    logoutSession();
    setAuthSession(null);
  };

  return (
    <ErrorBoundary>
      {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
      {!authSession ? (
        <LoginScreen onLoginSuccess={setAuthSession} />
      ) : (
        <StoreProvider>
          <AppShell authSession={authSession} onLogout={handleLogout} />
        </StoreProvider>
      )}
    </ErrorBoundary>
  );
}
