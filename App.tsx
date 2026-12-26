import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DataProvider, SCHOOL_MOTTO_DEFAULT, useData } from './context/DataContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { NotificationProvider, useNotification } from './context/NotificationContext';
import Login from './components/Login';
import LogoutPage from './components/LogoutPage';
import ParentPortal, { ParentTab } from './components/ParentPortal';
import { PWAInstallButton, OfflineIndicator } from './components/common/PWAInstallButton';
import { BrandLogoImg } from './components/common/BrandAssets';
import { initAndroidRuntime } from './utils/androidBridge';
import { countUnreadIncomingMessages } from './utils/parentPortalHelpers';
import {
  ArrowRightOnRectangleIcon,
  ArrowsRightLeftIcon,
  BellIcon,
  ChartBarIcon,
  ChatBubbleLeftRightIcon,
  DocumentTextIcon,
  HomeIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import {
  ArrowsRightLeftIcon as ArrowsRightLeftIconSolid,
  ChartBarIcon as ChartBarIconSolid,
  ChatBubbleLeftRightIcon as ChatBubbleLeftRightIconSolid,
  DocumentTextIcon as DocumentTextIconSolid,
  HomeIcon as HomeIconSolid,
} from '@heroicons/react/24/solid';

const PARENT_TAB_LABELS: Record<ParentTab, string> = {
  home: 'Beranda Orang Tua',
  journal: 'Pantau & Jurnal Kehadiran',
  leave: 'Ijin, Sakit & Klarifikasi',
  messages: 'Pesan Antar-Aplikasi',
  integration: 'Integrasi Ekosistem & Profil',
  logout: 'Halaman Log Out',
};

function detectViewportOrientation(): 'portrait' | 'landscape' {
  if (typeof window === 'undefined') return 'portrait';
  return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
}

const AppContent: React.FC = () => {
  const { isAuthenticated, staffProfile, logout, loginWithDemoParent } = useAuth();
  const { notify } = useNotification();
  const {
    students,
    messages,
    generalSettings,
    pendingOutboxCount,
    lastSavedAt,
    lastIncomingNotice,
    clearIncomingNotice,
    loadParentDemoData,
  } = useData();
  const [parentTab, setParentTab] = useState<ParentTab>('home');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(() =>
    detectViewportOrientation()
  );

  const navStateRef = useRef({ parentTab });
  navStateRef.current = { parentTab };
  const mainScrollRef = useRef<HTMLElement>(null);
  const autoStartAttemptedRef = useRef(false);

  // Track automatic device rotation & viewport resize
  useEffect(() => {
    const syncOrientation = () => setOrientation(detectViewportOrientation());
    syncOrientation();
    window.addEventListener('resize', syncOrientation, { passive: true });
    window.addEventListener('orientationchange', syncOrientation, { passive: true });
    const screenOrientation = window.screen?.orientation;
    screenOrientation?.addEventListener?.('change', syncOrientation);

    return () => {
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
      screenOrientation?.removeEventListener?.('change', syncOrientation);
    };
  }, []);

  // Optional ?autostart=1 demo mode for instant preview
  useEffect(() => {
    if (autoStartAttemptedRef.current || isAuthenticated) return;
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      autoStartAttemptedRef.current = true;
      const demo = loadParentDemoData();
      if (demo.students[0]) {
        loginWithDemoParent({
          fullName: demo.parentAccount.fullName,
          phone: demo.parentAccount.phone,
          relation: demo.parentAccount.relation,
          firstStudent: demo.students[0],
          password: demo.parentAccount.password,
        });
      }
    }
  }, [isAuthenticated, loadParentDemoData, loginWithDemoParent]);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [parentTab]);

  useEffect(() => {
    if (!isAuthenticated) {
      setParentTab('home');
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const cleanupAndroid = initAndroidRuntime(() => {
      if (navStateRef.current.parentTab !== 'home') {
        setParentTab('home');
        return true;
      }
      return false;
    });
    return () => cleanupAndroid();
  }, []);

  const unreadMessagesCount = useMemo(
    () =>
      countUnreadIncomingMessages(
        messages,
        students.map((s) => s.id)
      ),
    [messages, students]
  );

  const savedTimeLabel = new Date(lastSavedAt).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });

  if (!isAuthenticated) {
    return (
      <div
        data-orientation={orientation}
        className="min-h-dvh w-full bg-white flex flex-col items-stretch overflow-x-hidden"
      >
        <OfflineIndicator />
        <Login />
      </div>
    );
  }

  const navItems: Array<{
    id: Exclude<ParentTab, 'logout'>;
    label: string;
    icon: React.ReactNode;
    activeIcon: React.ReactNode;
    badge?: number;
  }> = [
    {
      id: 'home',
      label: 'Beranda',
      icon: <HomeIcon className="w-5 h-5" />,
      activeIcon: <HomeIconSolid className="w-5 h-5" />,
    },
    {
      id: 'journal',
      label: 'Pantau',
      icon: <ChartBarIcon className="w-5 h-5" />,
      activeIcon: <ChartBarIconSolid className="w-5 h-5" />,
    },
    {
      id: 'leave',
      label: 'Ijin',
      icon: <DocumentTextIcon className="w-5 h-5" />,
      activeIcon: <DocumentTextIconSolid className="w-5 h-5" />,
    },
    {
      id: 'messages',
      label: 'Pesan',
      icon: <ChatBubbleLeftRightIcon className="w-5 h-5" />,
      activeIcon: <ChatBubbleLeftRightIconSolid className="w-5 h-5" />,
      badge: unreadMessagesCount,
    },
    {
      id: 'integration',
      label: 'Integrasi',
      icon: <ArrowsRightLeftIcon className="w-5 h-5" />,
      activeIcon: <ArrowsRightLeftIconSolid className="w-5 h-5" />,
      badge: pendingOutboxCount,
    },
  ];

  const activeBreadcrumb = PARENT_TAB_LABELS[parentTab];

  const renderPage = () => {
    if (parentTab === 'logout') {
      return (
        <LogoutPage
          onCancel={() => setParentTab('home')}
          onConfirmLogout={() => logout()}
        />
      );
    }
    return <ParentPortal activeTab={parentTab} onTabChange={setParentTab} />;
  };

  return (
    <div
      data-orientation={orientation}
      className="min-h-dvh h-dvh w-full bg-[#F4F7F5] flex overflow-hidden font-sans text-[#0F1F2E]"
    >
      <OfflineIndicator />

      {/* Persistent Desktop Sidebar Navigation (lg+ viewports) */}
      <aside
        aria-label="Navigasi Utama"
        className="hidden lg:flex lg:flex-col w-64 xl:w-72 bg-[#0E2421] text-white border-r border-emerald-950 shrink-0 z-40 no-print"
      >
        {/* Brand Block */}
        <div className="px-5 py-5 border-b border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 bg-white rounded-xl p-1 shrink-0">
                <BrandLogoImg
                  src={generalSettings.schoolLogoUrl}
                  fallbackType="school"
                  alt="Logo SD Negeri 4 Kronggen"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-sm leading-tight text-white truncate">
                  HADIRKU Orang Tua
                </p>
                <p className="text-[11px] text-emerald-200/85 leading-snug truncate">
                  {generalSettings.schoolName || 'SD Negeri 4 Kronggen'}
                </p>
              </div>
            </div>
            <div className="w-9 h-9 bg-white/95 rounded-lg p-0.5 shrink-0">
              <BrandLogoImg
                src={generalSettings.appLogoUrl}
                fallbackType="mascot"
                alt="Logo Aplikasi Hadirku"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-white/10 space-y-0.5">
            <p className="text-[9.5px] xl:text-[10px] font-bold text-emerald-300 tracking-[0.04em] xl:tracking-[0.06em] leading-snug whitespace-nowrap">
              INTEGRATED PRESENCE-STUDENT GUARDIANS
            </p>
            <p className="text-[9px] font-medium text-emerald-100/75 tracking-[0.08em] leading-snug whitespace-nowrap">
              FOR INTERNAL ENVIRONMENT ONLY
            </p>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto scrollbar-hide">
          {navItems.map((item) => {
            const active = parentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setParentTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between gap-3 text-sm transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0D9488] text-white font-semibold'
                    : 'text-emerald-100/85 hover:bg-white/10 hover:text-white font-medium'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span className="shrink-0">{active ? item.activeIcon : item.icon}</span>
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0 ${
                      active ? 'bg-white text-[#0E2421]' : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {item.badge > 9 ? '9+' : item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Account Summary & Log Out */}
        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="min-w-0">
            <p className="text-[11px] text-emerald-200/75">Akun Wali Aktif</p>
            <p className="text-sm font-semibold text-white truncate">
              {staffProfile.displayName}
            </p>
            <p className="text-[11px] font-mono text-emerald-200/70 tabular-nums truncate">
              {students.length} anak terhubung · {savedTimeLabel} WIB
            </p>
          </div>
          <button
            type="button"
            onClick={() => setParentTab('logout')}
            className={`w-full min-h-[42px] px-3.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
              parentTab === 'logout'
                ? 'bg-rose-600 text-white'
                : 'bg-white/10 hover:bg-white/15 text-white'
            }`}
          >
            <ArrowRightOnRectangleIcon className="w-4 h-4 shrink-0" />
            <span>Halaman Log Out</span>
          </button>
        </div>
      </aside>

      {/* Main Fluid Content Column */}
      <div className="flex-1 min-w-0 h-dvh min-h-dvh flex flex-col overflow-hidden bg-[#F4F7F5]">
        {/* Adaptive Top Header Bar */}
        <header className="min-h-14 lg:h-16 [@media(orientation:landscape)_and_(max-height:560px)]:min-h-11 pt-[env(safe-area-inset-top)] pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] lg:px-8 bg-[#0E2421] lg:bg-white text-white lg:text-[#0F1F2E] flex items-center justify-between gap-3 border-b border-emerald-950 lg:border-slate-200 shrink-0 z-30 no-print">
          {/* Mobile / Tablet Brand + Title */}
          <div className="flex lg:hidden items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <div className="w-8 h-8 [@media(orientation:landscape)_and_(max-height:560px)]:w-7 [@media(orientation:landscape)_and_(max-height:560px)]:h-7 bg-white rounded-lg p-1 shrink-0">
                <BrandLogoImg
                  src={generalSettings.schoolLogoUrl}
                  fallbackType="school"
                  alt="Logo SD Negeri 4 Kronggen"
                />
              </div>
              <div className="w-8 h-8 [@media(orientation:landscape)_and_(max-height:560px)]:w-7 [@media(orientation:landscape)_and_(max-height:560px)]:h-7 bg-white rounded-lg p-0.5 shrink-0">
                <BrandLogoImg
                  src={generalSettings.appLogoUrl}
                  fallbackType="mascot"
                  alt="Logo Aplikasi Hadirku"
                />
              </div>
            </div>

            <div className="flex flex-col min-w-0">
              <span className="block font-display font-bold text-[13px] sm:text-sm leading-tight text-white whitespace-nowrap truncate">
                HADIRKU Orang Tua
              </span>
              <span className="block text-[10px] sm:text-[11px] leading-tight text-emerald-200/90 truncate">
                {activeBreadcrumb}
              </span>
            </div>
          </div>

          {/* Desktop Clean Single-Line Breadcrumb */}
          <div className="hidden lg:flex items-center gap-2.5 min-w-0">
            <span className="font-display text-base font-bold text-[#0F1F2E] whitespace-nowrap truncate">
              {activeBreadcrumb}
            </span>
            <span className="text-slate-300" aria-hidden="true">/</span>
            <span className="text-xs text-slate-500 whitespace-nowrap truncate">
              {generalSettings.schoolName || 'SD Negeri 4 Kronggen'}
            </span>
          </div>

          {/* Right Action Utilities */}
          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton compact />

            <button
              type="button"
              aria-label="Status Integrasi dan Simpan Otomatis"
              onClick={() => {
                if (pendingOutboxCount > 0) {
                  setParentTab('integration');
                } else {
                  notify(
                    `Tersimpan otomatis pukul ${savedTimeLabel} WIB · Akun wali: ${staffProfile.displayName}.`,
                    'info'
                  );
                }
              }}
              className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-emerald-100 lg:text-slate-600 hover:bg-white/10 lg:hover:bg-slate-100 transition-colors relative cursor-pointer"
            >
              <BellIcon className="w-5 h-5" />
              {pendingOutboxCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-[9px] font-bold text-slate-950 flex items-center justify-center tabular-nums">
                  {pendingOutboxCount > 9 ? '9+' : pendingOutboxCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setParentTab('logout')}
              aria-label="Buka Halaman Log Out"
              className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <ArrowRightOnRectangleIcon className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Content Region with Container Queries */}
        <main
          ref={mainScrollRef}
          className="flex-grow overflow-y-auto pl-[max(0.875rem,env(safe-area-inset-left))] pr-[max(0.875rem,env(safe-area-inset-right))] sm:px-6 lg:px-8 py-4 lg:py-6 [@media(orientation:landscape)_and_(max-height:560px)]:py-3 scrollbar-hide print:overflow-visible print:p-0 bg-[#F4F7F5]"
        >
          <div className="@container w-full max-w-7xl mx-auto animate-fade-in print:max-w-none pb-4">
            {lastIncomingNotice && (
              <div className="mb-4 px-4 py-2.5 bg-teal-50 border border-teal-200 rounded-xl flex items-center justify-between gap-2.5 text-xs text-teal-950 no-print">
                <span className="font-medium leading-snug">{lastIncomingNotice}</span>
                <button
                  type="button"
                  onClick={clearIncomingNotice}
                  aria-label="Tutup pemberitahuan sinkronisasi"
                  className="p-1 rounded-lg hover:bg-teal-100 text-teal-800 shrink-0 cursor-pointer"
                >
                  <XMarkIcon className="w-4 h-4" />
                </button>
              </div>
            )}

            {renderPage()}

            <footer className="mt-8 pt-4 border-t border-slate-200/80 text-center text-[11px] text-slate-500 space-y-0.5 no-print">
              <p className="font-semibold text-[#0E2421]">
                SD Negeri 4 Kronggen · {generalSettings.tagline || SCHOOL_MOTTO_DEFAULT}
              </p>
              <p>
                INTEGRATED PRESENCE-STUDENT GUARDIANS · FOR INTERNAL ENVIRONMENT ONLY · © 2026
              </p>
            </footer>
          </div>
        </main>

        {/* Mobile & Tablet Bottom Navigation Bar (hidden on lg+ desktop) */}
        <nav
          aria-label="Navigasi Bawah"
          className="lg:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] shrink-0 z-40 no-print"
        >
          <div className="grid grid-cols-5 items-center h-16 [@media(orientation:landscape)_and_(max-height:560px)]:h-12 max-w-xl mx-auto px-1">
            {navItems.map((item) => {
              const active = parentTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setParentTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className="relative flex flex-col items-center justify-center gap-1 min-h-[48px] [@media(orientation:landscape)_and_(max-height:560px)]:min-h-[42px] w-full min-w-0 py-1 active:scale-95 transition-transform cursor-pointer"
                >
                  <span
                    className={`w-8 h-6 rounded-full flex items-center justify-center relative transition-colors ${
                      active ? 'bg-teal-50 text-teal-700' : 'text-slate-500'
                    }`}
                  >
                    {active ? item.activeIcon : item.icon}
                    {item.badge && item.badge > 0 ? (
                      <span className="absolute -top-1 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-[9px] font-bold text-slate-950 flex items-center justify-center tabular-nums">
                        {item.badge > 9 ? '9+' : item.badge}
                      </span>
                    ) : null}
                  </span>
                  <span
                    className={`text-[10px] leading-none whitespace-nowrap truncate max-w-full ${
                      active ? 'font-bold text-[#0E2421]' : 'font-medium text-slate-500'
                    }`}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
};

const App: React.FC = () => (
  <NotificationProvider>
    <AuthProvider>
      <DataProvider>
        <AppContent />
      </DataProvider>
    </AuthProvider>
  </NotificationProvider>
);

export default App;