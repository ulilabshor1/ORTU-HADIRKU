import React, { ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { XMarkIcon } from '@heroicons/react/24/outline';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 bg-[#0F1F2E]/60 backdrop-blur-sm z-[1500] flex justify-center items-end sm:items-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="bg-white border border-slate-200 rounded-t-2xl sm:rounded-2xl shadow-xl w-full sm:max-w-lg relative overflow-hidden pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-9 h-1 rounded-full bg-slate-300" aria-hidden="true" />
        </div>

        {title ? (
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#0F1F2E] truncate">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center bg-slate-100 text-slate-600 rounded-lg hover:bg-rose-50 hover:text-rose-700 transition-colors shrink-0 cursor-pointer"
              aria-label="Tutup Modal"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        ) : (
          <div className="absolute top-3.5 right-3.5 z-[1501]">
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 flex items-center justify-center bg-slate-100 text-slate-600 rounded-lg hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
              aria-label="Tutup Modal"
            >
              <XMarkIcon className="w-5 h-5" />
            </button>
          </div>
        )}

        <div className="max-h-[84dvh] overflow-y-auto scrollbar-hide">{children}</div>
      </div>
    </div>,
    document.body
  );
};

export default Modal;
