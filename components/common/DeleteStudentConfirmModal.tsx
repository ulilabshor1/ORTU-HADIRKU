import React from 'react';
import Modal from './Modal';
import { Student } from '../../types';
import { ExclamationTriangleIcon, TrashIcon } from '@heroicons/react/24/outline';

interface DeleteStudentConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  student?: Student;
  parentName?: string;
  childCount?: number;
}

const DeleteStudentConfirmModal: React.FC<DeleteStudentConfirmModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  student,
  parentName,
  childCount,
}) => {
  return (
    <Modal isOpen={isOpen} onClose={onClose}>
      <div className="p-6 space-y-5">
        <div className="flex items-start gap-3 pr-8">
          <div className="w-11 h-11 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
            <ExclamationTriangleIcon className="w-6 h-6 text-rose-600" />
          </div>
          <div className="space-y-1 min-w-0">
            <h3 className="font-display text-lg font-bold text-[#0F1F2E]">
              Hapus Akun &amp; Data Orang Tua?
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {parentName ? (
                <>
                  Seluruh data lokal milik akun <span className="font-bold text-[#0F1F2E]">{parentName}</span>
                  {typeof childCount === 'number' && childCount > 0 ? ` (${childCount} anak terhubung)` : ''} akan dihapus permanen dari perangkat ini agar Anda dapat masuk atau mendaftarkan akun wali baru.
                </>
              ) : student ? (
                <>
                  Seluruh data lokal milik <span className="font-bold text-[#0F1F2E]">{student.name}</span>{' '}
                  (<span className="font-mono">NIS {student.rollNumber}</span>) akan dihapus permanen dari perangkat ini.
                </>
              ) : (
                'Seluruh data akun orang tua dan riwayat anak yang tersimpan di perangkat ini akan dihapus permanen.'
              )}
            </p>
          </div>
        </div>

        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 space-y-1">
          <p className="font-bold">Data yang akan dihapus:</p>
          <p>
            Akun login orang tua, daftar tautan anak di perangkat ini, riwayat pantau kehadiran, arsip ijin/sakit lokal, pesan, dan antrean outbox integrasi.
          </p>
          <p className="text-emerald-800 font-medium pt-1">
            Data resmi di server/aplikasi sekolah (Siswa, Guru Kelas, dan Operator) serta kode pairing sekolah tetap aman.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-4 bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] rounded-xl text-sm font-semibold transition-colors"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[46px] px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <TrashIcon className="w-4 h-4" />
            <span>Ya, Hapus Akun</span>
          </button>
        </div>
      </div>
    </Modal>
  );
};

export default DeleteStudentConfirmModal;
