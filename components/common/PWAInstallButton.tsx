import React, { useState } from 'react';
import { DevicePhoneMobileIcon, ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { usePWAInstall, useOnlineStatus } from '../../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="Install Aplikasi Android"
        className={`flex items-center gap-2 rounded-xl bg-[#0D9488] text-white font-semibold hover:bg-[#0F766E] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-xs'
        }`}
      >
        <ArrowDownTrayIcon className="w-4 h-4 shrink-0" />
        <span>{compact ? 'Install App' : 'Install Aplikasi'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Panduan Install di iOS"
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
        >
          <DevicePhoneMobileIcon className="w-4 h-4" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-[2000] flex items-center justify-center bg-[#0F1F2E]/70 backdrop-blur-sm p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="font-display text-base font-bold text-[#0F1F2E]">
                Pasang di iPhone / iPad
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                1. Ketuk tombol <strong>Bagikan (Share)</strong> pada toolbar Safari.
                <br />
                2. Gulir ke bawah lalu pilih{' '}
                <strong>Tambah ke Layar Utama (Add to Home Screen)</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-[#0F1F2E] py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-4 z-[900] flex items-center gap-2 rounded-xl bg-amber-100 border border-amber-300 px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-sm no-print"
    >
      <span className="h-2 w-2 rounded-full bg-amber-600" />
      <span>Mode Offline · Data Lokal Aktif</span>
    </div>
  );
};
