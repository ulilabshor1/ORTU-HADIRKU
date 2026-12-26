import React from 'react';
import { useAuth } from '../context/AuthContext';
import { SCHOOL_MOTTO_DEFAULT, useData } from '../context/DataContext';
import { useNotification } from '../context/NotificationContext';
import { BrandLogoImg } from './common/BrandAssets';
import DeleteStudentConfirmModal from './common/DeleteStudentConfirmModal';
import {
  ArrowLeftOnRectangleIcon,
  ArrowUturnLeftIcon,
  CheckCircleIcon,
  ShieldCheckIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';

interface LogoutPageProps {
  onCancel: () => void;
  onConfirmLogout: () => void;
}

const LogoutPage: React.FC<LogoutPageProps> = ({ onCancel, onConfirmLogout }) => {
  const { staffProfile, clearParentAccount } = useAuth();
  const { students, attendance, leaveRequests, generalSettings, lastSavedAt, clearStudentDatabase } =
    useData();
  const { notify } = useNotification();
  const [deleteModalOpen, setDeleteModalOpen] = React.useState(false);

  const savedClock = new Date(lastSavedAt).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const childIdSet = new Set(students.map((s) => s.id));
  const totalAttendanceCount = attendance.filter((a) => childIdSet.has(a.studentId)).length;
  const totalLeaveCount = leaveRequests.filter((l) => childIdSet.has(l.studentId)).length;

  return (
    <div className="max-w-xl mx-auto py-2 space-y-5">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 p-1.5 shrink-0">
              <BrandLogoImg
                src={generalSettings.schoolLogoUrl}
                fallbackType="school"
                alt="Logo SD Negeri 4 Kronggen"
              />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-xl sm:text-2xl font-bold text-[#0F1F2E]">
                Halaman Log Out Orang Tua
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                SD Negeri 4 Kronggen · {generalSettings.tagline || SCHOOL_MOTTO_DEFAULT}
              </p>
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-50 border border-slate-200 p-1 shrink-0">
            <BrandLogoImg
              src={generalSettings.appLogoUrl}
              fallbackType="mascot"
              alt="Logo Aplikasi Hadirku"
            />
          </div>
        </div>

        {/* Auto-save Verification Card */}
        <div className="p-4 sm:p-5 bg-emerald-50 border border-emerald-200 rounded-2xl space-y-3">
          <div className="flex items-start gap-3">
            <CheckCircleIcon className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-emerald-950">
                Seluruh Data Orang Tua &amp; Anak Tersimpan Otomatis
              </h2>
              <p className="text-xs text-emerald-800 mt-0.5">
                Penyimpanan lokal terakhir: <span className="font-mono font-semibold">{savedClock} WIB</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-200/70 text-center">
            <div className="bg-white/80 rounded-xl py-2.5 px-2">
              <p className="text-lg font-display font-bold text-[#0F1F2E] tabular-nums">
                {students.length}
              </p>
              <p className="text-[11px] text-slate-600">Anak Terhubung</p>
            </div>
            <div className="bg-white/80 rounded-xl py-2.5 px-2">
              <p className="text-lg font-display font-bold text-emerald-800 tabular-nums">
                {totalAttendanceCount}
              </p>
              <p className="text-[11px] text-slate-600">Catatan Hadir</p>
            </div>
            <div className="bg-white/80 rounded-xl py-2.5 px-2">
              <p className="text-lg font-display font-bold text-teal-800 tabular-nums">
                {totalLeaveCount}
              </p>
              <p className="text-[11px] text-slate-600">Ajuan Ijin/Sakit</p>
            </div>
          </div>
        </div>

        {/* Active Session Summary */}
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col gap-1">
          <div className="flex items-center gap-3 min-w-0">
            <ShieldCheckIcon className="w-5 h-5 text-slate-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-slate-500">Akun Wali Aktif</p>
              <p className="text-sm font-bold text-[#0F1F2E] truncate">
                {staffProfile.displayName} ({staffProfile.relation || 'Wali'})
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-teal-800 pl-8 font-mono">
            WA {staffProfile.phone || '-'} · {students.map((s) => `${s.name} (${s.className || '-'})`).join(', ') || 'Belum ada anak'}
          </span>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed">
          Anda dapat keluar dengan aman kapan saja. Daftar anak terhubung, riwayat pemantauan kehadiran, lampiran surat ijin/sakit, pesan, dan antrean integrasi ke Aplikasi Siswa, Guru Kelas, dan Operator tetap tersimpan di perangkat ini.
        </p>

        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] px-4 bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowUturnLeftIcon className="w-4 h-4" />
            <span>Kembali ke Portal</span>
          </button>
          <button
            type="button"
            onClick={onConfirmLogout}
            className="min-h-[48px] px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeftOnRectangleIcon className="w-4 h-4" />
            <span>Konfirmasi Log Out</span>
          </button>
        </div>

        {/* Switch User / Reset Parent Account */}
        <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-xl space-y-2.5">
          <div>
            <h2 className="text-xs font-bold text-rose-900">
              Hapus Akun &amp; Ganti Pengguna
            </h2>
            <p className="text-xs text-rose-800/90 mt-0.5 leading-relaxed">
              Hapus seluruh data lokal akun orang tua saat ini jika ingin mendaftarkan akun wali baru di perangkat ini.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            className="w-full min-h-[44px] px-4 bg-white hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-300 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <TrashIcon className="w-4 h-4" />
            <span>Hapus Akun &amp; Data</span>
          </button>
        </div>

        <div className="pt-4 border-t border-slate-100 text-center text-xs text-slate-500 space-y-0.5">
          <p className="font-semibold text-[#0F2922]">
            SD Negeri 4 Kronggen · {SCHOOL_MOTTO_DEFAULT}
          </p>
          <p>INTEGRATED PRESENCE-STUDENT GUARDIANS · FOR INTERNAL ENVIRONMENT ONLY · © 2026</p>
        </div>
      </section>

      <DeleteStudentConfirmModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={() => {
          setDeleteModalOpen(false);
          clearStudentDatabase();
          clearParentAccount();
          notify('Akun dan data orang tua berhasil dihapus. Silakan masuk atau daftar ulang.', 'success');
        }}
        parentName={staffProfile.displayName}
        childCount={students.length}
      />
    </div>
  );
};

export default LogoutPage;
