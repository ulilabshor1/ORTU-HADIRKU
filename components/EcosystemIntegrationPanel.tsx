import React, { useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useNotification } from '../context/NotificationContext';
import { Student } from '../types';
import { ECOSYSTEM_CHANNEL_NAME } from '../utils/ecosystemSync';
import DeleteStudentConfirmModal from './common/DeleteStudentConfirmModal';
import {
  AcademicCapIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  ArrowUpTrayIcon,
  CheckCircleIcon,
  CloudArrowDownIcon,
  CloudArrowUpIcon,
  DevicePhoneMobileIcon,
  PlusIcon,
  ServerStackIcon,
  TrashIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';

interface EcosystemIntegrationPanelProps {
  activeStudent: Student;
  students: Student[];
  onSelectChild: (student: Student) => void;
  onOpenAddChild: () => void;
  onUnlinkChild: (student: Student) => void;
}

const EVENT_LABELS: Record<string, string> = {
  STUDENT_REGISTERED: 'Penautan Anak Baru',
  BIODATA_UPDATED: 'Pembaruan Biodata',
  FACE_ENROLLED: 'Rekam Face Biometric',
  ATTENDANCE_CHECKIN: 'Absen Datang',
  ATTENDANCE_CHECKOUT: 'Absen Pulang',
  ATTENDANCE_ACKNOWLEDGED: 'Konfirmasi Pantau Ortu',
  LEAVE_SUBMITTED: 'Pengajuan Ijin/Sakit',
  LEAVE_REVIEWED: 'Keputusan Guru Kelas',
  ALPHA_CLARIFIED: 'Klarifikasi Alpha',
  MESSAGE_SENT: 'Pesan Antar-Aplikasi',
  PARENT_PROFILE_UPDATED: 'Pembaruan Profil Wali',
  SCHOOL_SETTINGS_UPDATED: 'Jadwal Sekolah',
};

const EcosystemIntegrationPanel: React.FC<EcosystemIntegrationPanelProps> = ({
  activeStudent,
  students,
  onSelectChild,
  onOpenAddChild,
  onUnlinkChild,
}) => {
  const { staffProfile, firebaseUser, loginWithGoogle, updateParentProfile, clearParentAccount } = useAuth();
  const {
    ecosystemConfig,
    setEcosystemConfig,
    ecosystemOutbox,
    pendingOutboxCount,
    isSyncing,
    syncEcosystemNow,
    pullEcosystemUpdates,
    exportEcosystemManifest,
    importEcosystemManifest,
    clearSyncedOutbox,
    notifyParentProfileUpdated,
    clearStudentDatabase,
    cloudSyncStatus,
    lastCloudSyncedAt,
    pushAllToCloud,
  } = useData();
  const { notify } = useNotification();

  const [schoolCodeInput, setSchoolCodeInput] = useState(ecosystemConfig.schoolCode);
  const [hubUrlInput, setHubUrlInput] = useState(ecosystemConfig.hubUrl);
  const [hubTokenInput, setHubTokenInput] = useState(ecosystemConfig.hubToken);

  const [parentNameInput, setParentNameInput] = useState(staffProfile.displayName || '');
  const [parentPhoneInput, setParentPhoneInput] = useState(staffProfile.phone || activeStudent.parentContact || '');
  const [parentRelationInput, setParentRelationInput] = useState<'Ayah' | 'Ibu' | 'Wali'>(
    staffProfile.relation || 'Ayah'
  );
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const importInputRef = useRef<HTMLInputElement>(null);

  const syncedCount = ecosystemOutbox.filter((e) => e.status === 'synced').length;

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setEcosystemConfig((prev) => ({
      ...prev,
      schoolCode: schoolCodeInput.trim().toUpperCase() || 'SDN4KRO',
      hubUrl: hubUrlInput.trim() || 'https://hub.hadirku-digital.com',
      hubToken: hubTokenInput.trim(),
    }));
    notify('Konfigurasi integrasi ekosistem orang tua berhasil disimpan.', 'success');
  };

  const handleSaveParentProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = parentNameInput.trim();
    const cleanPhone = parentPhoneInput.trim();
    if (!cleanName) {
      notify('Nama lengkap orang tua/wali wajib diisi.', 'warning');
      return;
    }
    updateParentProfile({
      displayName: cleanName,
      phone: cleanPhone,
      relation: parentRelationInput,
    });
    notifyParentProfileUpdated({
      student: activeStudent,
      parentName: cleanName,
      parentContact: cleanPhone,
      relation: parentRelationInput,
    });
    notify('Profil orang tua diperbarui dan disinkronkan ke 3 aplikasi sekolah.', 'success');
  };

  const handlePushNow = async () => {
    const res = await syncEcosystemNow();
    notify(res.message, res.success ? 'success' : 'info');
  };

  const handlePullNow = async () => {
    const res = await pullEcosystemUpdates();
    notify(res.message, res.success ? 'success' : 'warning');
  };

  const handleExportManifest = async () => {
    const ok = await exportEcosystemManifest(activeStudent);
    if (ok) {
      notify('Paket integrasi JSON berhasil diekspor untuk Aplikasi Siswa, Guru Kelas, dan Operator.', 'success');
    }
  };

  const handleImportManifest = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const res = importEcosystemManifest(text);
      notify(res.message, res.success ? 'success' : 'warning');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const toggleTarget = (key: 'studentApp' | 'teacherApp' | 'operatorApp') => {
    setEcosystemConfig((prev) => ({
      ...prev,
      targets: {
        ...prev.targets,
        [key]: !prev.targets[key],
      },
    }));
  };

  return (
    <div className="space-y-4">
      {/* Header Summary */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 flex flex-col @2xl:flex-row @2xl:items-center @2xl:justify-between gap-3.5 shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
        <div className="space-y-1 min-w-0">
          <h1 className="font-display text-xl font-bold text-[#0F1F2E] leading-snug">
            Integrasi Ekosistem &amp; Profil Wali
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">
            Menghubungkan <span className="font-semibold text-[#0F1F2E]">{staffProfile.displayName}</span> ({students.length} anak) ke Aplikasi Siswa, Guru Kelas, dan Operator.
          </p>
        </div>

        <div className="grid grid-cols-2 @2xl:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handlePushNow}
            disabled={isSyncing}
            className="min-h-[42px] px-3 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <CloudArrowUpIcon className="w-4 h-4 shrink-0" />
            <span>Sinkron ({pendingOutboxCount})</span>
          </button>
          <button
            type="button"
            onClick={handlePullNow}
            disabled={isSyncing}
            className="min-h-[42px] px-3 py-2 bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <CloudArrowDownIcon className="w-4 h-4 text-teal-700 shrink-0" />
            <span>Tarik Data</span>
          </button>
        </div>
      </section>

      {/* Firebase Cloud Sync Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 flex flex-col @2xl:flex-row @2xl:items-center @2xl:justify-between gap-3.5 shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-bold text-[#0F1F2E]">
              Sinkronisasi Cloud Firebase
            </h2>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border ${
                firebaseUser
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-slate-100 border-slate-200 text-slate-600'
              }`}
            >
              {firebaseUser ? 'Terhubung Cloud' : 'Mode Lokal'}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {firebaseUser
              ? `Akun Google: ${firebaseUser.email || firebaseUser.displayName || 'Terhubung'}${
                  lastCloudSyncedAt
                    ? ` · Sinkron terakhir ${new Date(lastCloudSyncedAt).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })} WIB`
                    : ''
                }`
              : 'Hubungkan akun Google Anda agar data anak, presensi, ijin, dan pesan tersinkron otomatis lintas perangkat.'}
          </p>
        </div>

        <div className="shrink-0">
          {firebaseUser ? (
            <button
              type="button"
              disabled={cloudSyncStatus === 'syncing'}
              onClick={async () => {
                const res = await pushAllToCloud();
                notify(res.message, res.success ? 'success' : 'warning');
              }}
              className="w-full @2xl:w-auto min-h-[42px] px-4 bg-[#0E2421] hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ArrowPathIcon className="w-4 h-4 shrink-0" />
              <span>{cloudSyncStatus === 'syncing' ? 'Menyinkronkan...' : 'Unggah ke Cloud'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={async () => {
                const res = await loginWithGoogle();
                notify(res.message || (res.success ? 'Berhasil terhubung ke Firebase Cloud.' : 'Gagal terhubung.'), res.success ? 'success' : 'warning');
              }}
              className="w-full @2xl:w-auto min-h-[42px] px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <CloudArrowUpIcon className="w-4 h-4 shrink-0" />
              <span>Hubungkan Google Cloud</span>
            </button>
          )}
        </div>
      </section>

      {/* 3 Target Separate Apps Grid */}
      <section className="grid grid-cols-1 @2xl:grid-cols-3 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <DevicePhoneMobileIcon className="w-5 h-5" />
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(ecosystemConfig.targets.studentApp)}
                aria-label="Aktifkan Integrasi Aplikasi Siswa"
                onClick={() => toggleTarget('studentApp')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  ecosystemConfig.targets.studentApp
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {ecosystemConfig.targets.studentApp ? 'Terintegrasi' : 'Nonaktif'}
              </button>
            </div>
            <h2 className="font-display text-base font-bold text-[#0F1F2E]">Aplikasi Siswa</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Menerima absen Face Biometric datang/pulang, pengajuan ijin mandiri, dan mengirim pesan pengingat langsung ke perangkat anak.
            </p>
          </div>
          <p className="text-[11px] font-mono text-slate-500 pt-3 border-t border-slate-100 truncate">
            hadirku-student-app · NIS {activeStudent.rollNumber}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <AcademicCapIcon className="w-5 h-5" />
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={ecosystemConfig.targets.teacherApp}
                aria-label="Aktifkan Integrasi Aplikasi Guru Kelas"
                onClick={() => toggleTarget('teacherApp')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  ecosystemConfig.targets.teacherApp
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {ecosystemConfig.targets.teacherApp ? 'Terintegrasi' : 'Nonaktif'}
              </button>
            </div>
            <h2 className="font-display text-base font-bold text-[#0F1F2E]">Aplikasi Guru Kelas</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Mengirim pengajuan ijin/sakit beserta bukti surat, klarifikasi alpha, konfirmasi pantau, dan menerima persetujuan wali kelas {activeStudent.className || '-'}.
            </p>
          </div>
          <p className="text-[11px] font-mono text-slate-500 pt-3 border-t border-slate-100 truncate">
            teacher-app · Kelas {activeStudent.className || '-'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
                <ServerStackIcon className="w-5 h-5" />
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={ecosystemConfig.targets.operatorApp}
                aria-label="Aktifkan Integrasi Aplikasi Operator"
                onClick={() => toggleTarget('operatorApp')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  ecosystemConfig.targets.operatorApp
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {ecosystemConfig.targets.operatorApp ? 'Terintegrasi' : 'Nonaktif'}
              </button>
            </div>
            <h2 className="font-display text-base font-bold text-[#0F1F2E]">Aplikasi Operator</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Sinkronisasi data induk siswa, kontak darurat orang tua, rekap kehadiran bulanan, dan pembaruan jadwal masuk/pulang sekolah.
            </p>
          </div>
          <p className="text-[11px] font-mono text-slate-500 pt-3 border-t border-slate-100 truncate">
            operator-app · Kode {ecosystemConfig.schoolCode}
          </p>
        </div>
      </section>

      {/* Parent Profile & Linked Children */}
      <div className="grid grid-cols-1 @2xl:grid-cols-2 gap-4 items-stretch">
        <section className="bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 space-y-4 shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
          <div className="flex items-center gap-2.5">
            <UserCircleIcon className="w-6 h-6 text-teal-700 shrink-0" />
            <div>
              <h2 className="font-display text-base font-bold text-[#0F1F2E]">Profil Orang Tua / Wali</h2>
              <p className="text-xs text-slate-500">
                Perubahan akan disinkronkan ke kontak darurat di sekolah.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveParentProfile} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="parent-profile-name" className="block text-xs font-semibold text-slate-700">
                Nama Lengkap Orang Tua / Wali
              </label>
              <input
                id="parent-profile-name"
                type="text"
                value={parentNameInput}
                onChange={(e) => setParentNameInput(e.target.value)}
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="parent-profile-phone" className="block text-xs font-semibold text-slate-700">
                  Nomor WhatsApp Aktif
                </label>
                <input
                  id="parent-profile-phone"
                  type="tel"
                  value={parentPhoneInput}
                  onChange={(e) => setParentPhoneInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="parent-profile-relation" className="block text-xs font-semibold text-slate-700">
                  Hubungan Keluarga
                </label>
                <select
                  id="parent-profile-relation"
                  value={parentRelationInput}
                  onChange={(e) => setParentRelationInput(e.target.value as 'Ayah' | 'Ibu' | 'Wali')}
                  className="w-full min-h-[44px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                >
                  <option value="Ayah">Ayah</option>
                  <option value="Ibu">Ibu</option>
                  <option value="Wali">Wali</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full min-h-[44px] px-4 bg-[#0E2421] hover:bg-[#173632] text-white rounded-xl text-xs font-semibold transition-colors"
            >
              Simpan &amp; Sinkronkan Profil Wali
            </button>
          </form>
        </section>

        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F1F2E]">
                Anak Terhubung ({students.length})
              </h2>
              <p className="text-xs text-slate-500">
                Pantau lebih dari satu putra/putri dalam satu akun.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenAddChild}
              className="min-h-[40px] px-3 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <PlusIcon className="w-4 h-4" />
              <span>Tambah Anak</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {students.map((child) => {
              const isSelected = child.id === activeStudent.id;
              return (
                <div
                  key={child.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                    isSelected ? 'bg-teal-50/70 border-teal-400' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectChild(child)}
                    className="min-w-0 text-left flex-1"
                  >
                    <p className="text-sm font-bold text-[#0F1F2E] truncate">{child.name}</p>
                    <p className="text-xs text-slate-600 font-mono truncate">
                      NIS {child.rollNumber} · Kelas {child.className || '-'}
                      {isSelected ? ' · Aktif Dipantau' : ''}
                    </p>
                  </button>

                  {students.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onUnlinkChild(child)}
                      className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-50 inline-flex items-center gap-1 shrink-0"
                    >
                      <TrashIcon className="w-3.5 h-3.5" />
                      <span>Lepas</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Configuration & Outbox */}
      <div className="grid grid-cols-1 @2xl:grid-cols-12 gap-4 items-stretch">
        {/* Cloud Hub & Auto-Sync Configuration */}
        <section className="@2xl:col-span-6 bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 space-y-4 shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
          <div>
            <h2 className="font-display text-base font-bold text-[#0F1F2E]">
              Pengaturan Jembatan &amp; Hub Sinkronisasi
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Skema Kontrak v{ecosystemConfig.schemaVersion} · Saluran Lokal:{' '}
              <span className="font-mono">{ECOSYSTEM_CHANNEL_NAME}</span>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <label className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3 cursor-pointer">
              <div className="text-xs">
                <span className="font-bold text-[#0F1F2E] block">Auto-Sync Aksi Ortu</span>
                <span className="text-slate-500">Kirim otomatis saat pantau/ijin</span>
              </div>
              <input
                type="checkbox"
                checked={ecosystemConfig.autoSyncEnabled}
                onChange={(e) =>
                  setEcosystemConfig((prev) => ({ ...prev, autoSyncEnabled: e.target.checked }))
                }
                className="w-5 h-5 accent-teal-700 shrink-0"
              />
            </label>

            <label className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3 cursor-pointer">
              <div className="text-xs">
                <span className="font-bold text-[#0F1F2E] block">Jembatan Live Lokal</span>
                <span className="text-slate-500">BroadcastChannel tab/device</span>
              </div>
              <input
                type="checkbox"
                checked={ecosystemConfig.broadcastBridgeEnabled}
                onChange={(e) =>
                  setEcosystemConfig((prev) => ({
                    ...prev,
                    broadcastBridgeEnabled: e.target.checked,
                  }))
                }
                className="w-5 h-5 accent-teal-700 shrink-0"
              />
            </label>
          </div>

          <form onSubmit={handleSaveConfig} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="eco-school-code" className="block text-xs font-semibold text-slate-700">
                  Kode Sekolah (Pairing Key)
                </label>
                <input
                  id="eco-school-code"
                  type="text"
                  value={schoolCodeInput}
                  onChange={(e) => setSchoolCodeInput(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="eco-hub-token" className="block text-xs font-semibold text-slate-700">
                  Token Hub Sekolah (Opsional)
                </label>
                <input
                  id="eco-hub-token"
                  type="password"
                  value={hubTokenInput}
                  onChange={(e) => setHubTokenInput(e.target.value)}
                  placeholder="Isi saat Hub server aktif"
                  className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="eco-hub-url" className="block text-xs font-semibold text-slate-700">
                URL Cloud Hub Ekosistem (REST API v2)
              </label>
              <input
                id="eco-hub-url"
                type="url"
                value={hubUrlInput}
                onChange={(e) => setHubUrlInput(e.target.value)}
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="submit"
                className="w-full min-h-[44px] px-4 bg-[#0F1F2E] hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition-colors"
              >
                Simpan Konfigurasi Integrasi
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleExportManifest}
                  className="min-h-[44px] px-4 bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ArrowDownTrayIcon className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>Ekspor Paket JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  className="min-h-[44px] px-4 bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-900 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <ArrowUpTrayIcon className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>Impor Paket JSON</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportManifest}
                  className="hidden"
                />
              </div>
            </div>
          </form>
        </section>

        {/* Real Event Outbox Queue */}
        <section className="@2xl:col-span-6 bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F1F2E]">
                Antrean Outbox Integrasi ({ecosystemOutbox.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                Menunggu kirim: {pendingOutboxCount} · Terkirim: {syncedCount}
                {ecosystemConfig.lastSyncedAt
                  ? ` · Terakhir: ${new Date(ecosystemConfig.lastSyncedAt).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })} WIB`
                  : ''}
              </p>
            </div>

            {syncedCount > 0 && (
              <button
                type="button"
                onClick={clearSyncedOutbox}
                className="min-h-[36px] px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <TrashIcon className="w-3.5 h-3.5" />
                <span>Bersihkan</span>
              </button>
            )}
          </div>

          <div className="p-4 space-y-2.5 max-h-[380px] overflow-y-auto">
            {ecosystemOutbox.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <ArrowPathIcon className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500">
                  Belum ada event antrean. Setiap konfirmasi pantau, pengajuan ijin/sakit, klarifikasi alpha, pesan, atau pembaruan profil akan tercatat otomatis di sini.
                </p>
              </div>
            ) : (
              ecosystemOutbox.slice(0, 30).map((evt) => (
                <div
                  key={evt.id}
                  className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#0F1F2E]">
                      {EVENT_LABELS[evt.eventType] || evt.eventType}
                    </span>
                    <span
                      className={`font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                        evt.status === 'synced' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {evt.status === 'synced' && <CheckCircleIcon className="w-3.5 h-3.5" />}
                      {evt.status === 'synced' ? 'Terkirim' : 'Siap Kirim'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 font-mono tabular-nums truncate">
                    NIS {evt.nis} · Target: {evt.targetApps.join(', ')} ·{' '}
                    {new Date(evt.createdAt).toLocaleTimeString('id-ID', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Danger Zone: Reset Parent Account */}
      <section className="bg-rose-50/70 border border-rose-200 rounded-2xl p-4 @2xl:p-5 flex flex-col @2xl:flex-row @2xl:items-center @2xl:justify-between gap-3.5">
        <div className="space-y-0.5">
          <h2 className="text-sm font-bold text-rose-900">Hapus Akun &amp; Ganti Pengguna</h2>
          <p className="text-xs text-rose-800/90 leading-relaxed">
            Hapus seluruh data akun orang tua dan anak terhubung di perangkat ini jika ingin masuk atau mendaftarkan akun wali baru.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDeleteModalOpen(true)}
          className="min-h-[44px] px-4 bg-white hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-300 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
        >
          <TrashIcon className="w-4 h-4" />
          <span>Hapus Akun &amp; Data</span>
        </button>
      </section>

      <DeleteStudentConfirmModal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={() => {
          setDeleteModalOpen(false);
          clearStudentDatabase();
          clearParentAccount();
          notify('Akun dan data orang tua berhasil dihapus dari perangkat ini.', 'success');
        }}
        parentName={staffProfile.displayName}
        childCount={students.length}
      />
    </div>
  );
};

export default EcosystemIntegrationPanel;
