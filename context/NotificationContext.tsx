import React, { createContext, useContext, useState, useCallback, ReactNode, useRef } from 'react';
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  InformationCircleIcon,
  XCircleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

interface NotificationContextType {
  notify: (message: string, type?: ToastType) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const confirmResolverRef = useRef<((value: boolean) => void) | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((message: string, type: ToastType = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      if (confirmResolverRef.current) {
        confirmResolverRef.current(false);
      }
      confirmResolverRef.current = resolve;
      setConfirmState(options);
    });
  }, []);

  const handleConfirmResult = (result: boolean) => {
    if (confirmResolverRef.current) {
      confirmResolverRef.current(result);
      confirmResolverRef.current = null;
    }
    setConfirmState(null);
  };

  return (
    <NotificationContext.Provider value={{ notify, confirm }}>
      {children}

      {/* Non-blocking Toast / Android Snackbar Stack */}
      <div
        className="fixed bottom-20 lg:bottom-6 right-3 sm:right-6 z-[2000] flex flex-col gap-2 w-[calc(100%-1.5rem)] max-w-sm pointer-events-none no-print"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl border backdrop-blur-xl animate-fade-in ${
              toast.type === 'success'
                ? 'bg-[#0E2421]/95 border-emerald-500/40 text-emerald-50'
                : toast.type === 'error'
                ? 'bg-rose-950/95 border-rose-500/40 text-rose-50'
                : toast.type === 'warning'
                ? 'bg-amber-950/95 border-amber-500/40 text-amber-50'
                : 'bg-slate-900/95 border-teal-500/30 text-slate-50'
            }`}
          >
            {toast.type === 'success' && <CheckCircleIcon className="w-5 h-5 text-emerald-400 shrink-0" />}
            {toast.type === 'error' && <XCircleIcon className="w-5 h-5 text-rose-400 shrink-0" />}
            {toast.type === 'warning' && <ExclamationTriangleIcon className="w-5 h-5 text-amber-400 shrink-0" />}
            {toast.type === 'info' && <InformationCircleIcon className="w-5 h-5 text-teal-300 shrink-0" />}
            <p className="text-xs font-semibold leading-snug flex-grow whitespace-pre-line">{toast.message}</p>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Tutup notifikasi"
              className="p-1.5 rounded-full hover:bg-white/10 transition-colors shrink-0"
            >
              <XMarkIcon className="w-4 h-4 opacity-70" />
            </button>
          </div>
        ))}
      </div>

      {/* Non-blocking Accessible Android M3 Confirm Dialog */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[2100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 no-print"
          onClick={() => handleConfirmResult(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
        >
          <div
            className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-6 space-y-5 animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-2 text-center">
              <h3 id="confirm-dialog-title" className="font-display text-lg font-bold text-[#0F1F2E]">
                {confirmState.title}
              </h3>
              <p className="text-xs font-medium text-slate-500 leading-relaxed">{confirmState.message}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleConfirmResult(false)}
                className="min-h-[44px] py-2.5 bg-slate-100 text-slate-700 rounded-xl text-xs font-semibold hover:bg-slate-200 transition-colors"
              >
                {confirmState.cancelText || 'Batal'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmResult(true)}
                className={`py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest text-white shadow-lg transition-all ${
                  confirmState.danger ? 'bg-rose-600 hover:bg-rose-700' : 'bg-slate-900 hover:bg-black'
                }`}
              >
                {confirmState.confirmText || 'Ya, Lanjutkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </NotificationContext.Provider>
  );
};

export const useNotification = (): NotificationContextType => {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error('useNotification must be used within NotificationProvider');
  return ctx;
};
