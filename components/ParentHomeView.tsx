import React from 'react';
import { AttendanceRecord, AttendanceStatus, EcosystemSyncEvent, GeneralSettings, Student, TeacherParentMessage } from '../types';
import { AttendanceStreakSummary, describeParentTodayStatus } from '../utils/parentPortalHelpers';
import { INDONESIAN_MONTHS } from '../utils/reportAnalytics';
import { StudentMonthlyStats } from '../utils/studentPortalHelpers';
import {
  ArrowsRightLeftIcon,
  BellAlertIcon,
  CalendarDaysIcon,
  ChatBubbleLeftRightIcon,
  CheckCircleIcon,
  ClockIcon,
  DocumentPlusIcon,
  ExclamationTriangleIcon,
  FireIcon,
  PlusIcon,
  QrCodeIcon,
} from '@heroicons/react/24/outline';

interface ParentHomeViewProps {
  parentName: string;
  students: Student[];
  activeStudent: Student;
  homeroomTeacher: string;
  today: string;
  todayRecord?: AttendanceRecord;
  monthlyStats: StudentMonthlyStats;
  streakSummary: AttendanceStreakSummary;
  browserAlertsOn: boolean;
  onToggleBrowserAlerts: () => void;
  selectedMonthIndex: number;
  selectedYear: number;
  generalSettings: GeneralSettings;
  pendingLeavesCount: number;
  unreadMessagesCount: number;
  recentMessages: TeacherParentMessage[];
  recentOutbox: EcosystemSyncEvent[];
  pendingOutboxCount: number;
  savedClock: string;
  onSelectChild: (student: Student) => void;
  onOpenAddChild: () => void;
  onAcknowledgeToday: () => void;
  onOpenQr: () => void;
  onNavigate: (tab: 'journal' | 'leave' | 'messages' | 'integration') => void;
}

const formatClock = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return `${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
};

const EVENT_SHORT_LABELS: Record<string, string> = {
  STUDENT_REGISTERED: 'Tautkan Anak Baru',
  BIODATA_UPDATED: 'Perbarui Biodata Anak',
  ATTENDANCE_ACKNOWLEDGED: 'Konfirmasi Pantau Ortu',
  LEAVE_SUBMITTED: 'Ajukan Ijin / Sakit',
  ALPHA_CLARIFIED: 'Klarifikasi Alpha',
  MESSAGE_SENT: 'Pesan Terkirim',
  PARENT_PROFILE_UPDATED: 'Perbarui Profil Wali',
};

const ParentHomeView: React.FC<ParentHomeViewProps> = ({
  parentName,
  students,
  activeStudent,
  homeroomTeacher,
  today,
  todayRecord,
  monthlyStats,
  streakSummary,
  browserAlertsOn,
  onToggleBrowserAlerts,
  selectedMonthIndex,
  selectedYear,
  generalSettings,
  pendingLeavesCount,
  unreadMessagesCount,
  recentMessages,
  recentOutbox,
  pendingOutboxCount,
  savedClock,
  onSelectChild,
  onOpenAddChild,
  onAcknowledgeToday,
  onOpenQr,
  onNavigate,
}) => {
  const statusInfo = describeParentTodayStatus(todayRecord);
  const timeCfg = generalSettings.timeSettings;

  const toneClasses: Record<typeof statusInfo.tone, { box: string; text: string }> = {
    emerald: { box: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800' },
    amber: { box: 'bg-amber-50 border-amber-200', text: 'text-amber-800' },
    sky: { box: 'bg-sky-50 border-sky-200', text: 'text-sky-800' },
    indigo: { box: 'bg-indigo-50 border-indigo-200', text: 'text-indigo-800' },
    rose: { box: 'bg-rose-50 border-rose-200', text: 'text-rose-800' },
    slate: { box: 'bg-slate-50 border-slate-200', text: 'text-slate-700' },
  };

  const statusTone = toneClasses[statusInfo.tone];

  return (
    <div className="space-y-4">
      {/* Greeting + Sibling Child Switcher */}
      <section className="flex flex-col @2xl:flex-row @2xl:items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <p className="text-[11px] font-medium text-teal-700 leading-snug">
            Beranda Orang Tua · Tersimpan otomatis{' '}
            <span className="whitespace-nowrap tabular-nums">{savedClock} WIB</span>
          </p>
          <h1 className="font-display text-xl @2xl:text-2xl font-bold text-[#0F1F2E] tracking-tight leading-snug">
            Selamat Datang, {parentName}
          </h1>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide pb-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleBrowserAlerts}
            aria-label={browserAlertsOn ? 'Matikan Notifikasi Browser' : 'Aktifkan Notifikasi Browser'}
            className={`min-h-[40px] px-3 rounded-xl border text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              browserAlertsOn
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <BellAlertIcon className="w-4 h-4 shrink-0" />
            <span>{browserAlertsOn ? 'Notif Aktif' : 'Notif Off'}</span>
          </button>
          {students.map((child) => {
            const isActive = child.id === activeStudent.id;
            return (
              <button
                key={child.id}
                type="button"
                onClick={() => onSelectChild(child)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#0E2421] text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {child.name.split(' ')[0]} · {child.className || '-'}
              </button>
            );
          })}
          <button
            type="button"
            onClick={onOpenAddChild}
            aria-label="Tambah Anak Terhubung"
            className="min-h-[40px] px-3 bg-white border border-dashed border-slate-300 hover:border-teal-600 text-slate-700 hover:text-teal-700 rounded-xl text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusIcon className="w-4 h-4" />
            <span>Tambah Anak</span>
          </button>
        </div>
      </section>

      {/* Primary Hero Row: Active Child Status + Quick Actions */}
      <div className="grid grid-cols-1 @2xl:grid-cols-12 gap-4 items-stretch">
        {/* Child Identity & Today's Live Attendance */}
        <section className="@2xl:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-14 h-14 rounded-2xl bg-[#0E2421] text-white flex items-center justify-center font-display text-xl font-bold overflow-hidden shrink-0">
                {activeStudent.profilePicture ? (
                  <img
                    src={activeStudent.profilePicture}
                    alt={activeStudent.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  activeStudent.name.charAt(0)
                )}
              </div>
              <div className="min-w-0 space-y-0.5">
                <h2 className="font-display text-lg font-bold text-[#0F1F2E] leading-tight truncate">
                  {activeStudent.name}
                </h2>
                <p className="text-[11px] text-slate-600 font-mono tabular-nums truncate">
                  NIS {activeStudent.rollNumber}
                  {activeStudent.nisn ? ` · ${activeStudent.nisn}` : ''}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  Kelas {activeStudent.className || '-'} · {homeroomTeacher}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenQr}
              aria-label="Lihat Kartu QR Anak"
              className="min-w-[42px] min-h-[42px] px-2.5 bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
            >
              <QrCodeIcon className="w-5 h-5 text-teal-700" />
              <span className="hidden @2xl:inline">Kartu QR</span>
            </button>
          </div>

          {/* Today Status Panel */}
          <div className={`rounded-2xl border p-4 space-y-3 ${statusTone.box}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>Status Kehadiran Hari Ini ({today})</span>
              {todayRecord?.method && (
                <span className="font-mono font-semibold text-slate-700">
                  Via {todayRecord.method} · {todayRecord.recordedBy || 'Sekolah'}
                </span>
              )}
            </div>

            <div className="flex items-start gap-2.5">
              {todayRecord?.status === AttendanceStatus.Absent ? (
                <ExclamationTriangleIcon className={`w-5 h-5 shrink-0 mt-0.5 ${statusTone.text}`} />
              ) : (
                <CheckCircleIcon className={`w-5 h-5 shrink-0 mt-0.5 ${statusTone.text}`} />
              )}
              <div className="space-y-0.5">
                <p className={`font-display text-lg font-bold leading-snug ${statusTone.text}`}>
                  {statusInfo.headline}
                </p>
                <p className="text-xs text-slate-600">{statusInfo.subline}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="bg-white/90 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                <span className="text-[11px] text-slate-500 block">Jam Datang</span>
                <span className="font-mono text-sm font-bold text-[#0F1F2E] tabular-nums">
                  {formatClock(todayRecord?.scanTime)}
                </span>
              </div>
              <div className="bg-white/90 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
                <span className="text-[11px] text-slate-500 block">Jam Pulang</span>
                <span className="font-mono text-sm font-bold text-[#0F1F2E] tabular-nums">
                  {formatClock(todayRecord?.pulangTime)}
                </span>
              </div>
            </div>

            {/* Parent Acknowledgement Action */}
            {todayRecord && (
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                {todayRecord.parentAcknowledgedAt ? (
                  <p className="text-xs font-medium text-emerald-800 inline-flex items-center gap-1.5">
                    <CheckCircleIcon className="w-4 h-4 shrink-0" />
                    <span>
                      Sudah Anda pantau pukul {formatClock(todayRecord.parentAcknowledgedAt)}
                    </span>
                  </p>
                ) : (
                  <>
                    <span className="text-xs text-slate-600">
                      Konfirmasi bahwa Anda telah melihat status hari ini.
                    </span>
                    <button
                      type="button"
                      onClick={onAcknowledgeToday}
                      className="min-h-[42px] px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Saya Sudah Memantau
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Quick Actions & Schedule */}
        <section className="@2xl:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#0F1F2E]">Aksi Cepat Orang Tua</h2>
              <ClockIcon className="w-4 h-4 text-slate-400" />
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('leave')}
                className="min-h-[50px] px-3.5 py-2.5 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <DocumentPlusIcon className="w-5 h-5 shrink-0" />
                  <span className="truncate">Ajukan Ijin / Sakit</span>
                </span>
                {pendingLeavesCount > 0 && (
                  <span className="text-xs font-mono bg-white/20 px-2 py-0.5 rounded-md tabular-nums whitespace-nowrap shrink-0">
                    {pendingLeavesCount} menunggu
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('messages')}
                className="min-h-[50px] px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#0F1F2E] rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ChatBubbleLeftRightIcon className="w-5 h-5 text-teal-700 shrink-0" />
                  <span className="truncate">Pesan Guru &amp; Anak</span>
                </span>
                {unreadMessagesCount > 0 && (
                  <span className="text-xs font-mono font-bold text-teal-800 tabular-nums whitespace-nowrap shrink-0">
                    {unreadMessagesCount} baru
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('journal')}
                className="min-h-[50px] px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#0F1F2E] rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <CalendarDaysIcon className="w-5 h-5 text-teal-700 shrink-0" />
                  <span className="truncate">Jurnal &amp; Rekap</span>
                </span>
                <span className="text-xs text-slate-500 font-normal whitespace-nowrap shrink-0">
                  Jan–Des
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('integration')}
                className="min-h-[50px] px-3.5 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[#0F1F2E] rounded-xl text-sm font-semibold flex items-center justify-between gap-2 transition-colors text-left cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <ArrowsRightLeftIcon className="w-5 h-5 text-teal-700 shrink-0" />
                  <span className="truncate">Integrasi Ekosistem</span>
                </span>
                <span className="text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap shrink-0">
                  {pendingOutboxCount} antrean
                </span>
              </button>
            </div>
          </div>

          {/* School Schedule Strip */}
          <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
            <p className="font-semibold text-[#0F1F2E]">Jadwal Presensi Kelas {activeStudent.className || '-'}</p>
            <div className="flex items-center justify-between gap-2 text-slate-600">
              <span className="truncate">Masuk Tepat Waktu</span>
              <span className="font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap shrink-0">
                {timeCfg?.startAttendance || '06:30'}–{timeCfg?.onTimeEnd || '07:15'} WIB
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 text-slate-600">
              <span className="truncate">Jam Pulang</span>
              <span className="font-mono font-semibold text-[#0F1F2E] tabular-nums whitespace-nowrap shrink-0">
                {activeStudent.className?.startsWith('1') || activeStudent.className?.startsWith('2')
                  ? `${timeCfg?.onTimePulangStartClass12 || '10:45'} WIB`
                  : `${timeCfg?.onTimePulangStart || '12:10'} WIB`}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Monthly KPI Strip (2x2 Portrait, 4-col Landscape) */}
      <section className="grid grid-cols-2 @2xl:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-[0_2px_10px_rgba(14,36,33,0.02)]">
          <p className="text-[11px] text-slate-500 truncate">
            Efektivitas ({INDONESIAN_MONTHS[selectedMonthIndex].slice(0, 3)} {selectedYear})
          </p>
          <p className="font-display text-2xl font-bold text-[#0F1F2E] tabular-nums mt-1">
            {monthlyStats.effectiveRate}%
          </p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-[0_2px_10px_rgba(14,36,33,0.02)]">
          <p className="text-[11px] text-slate-500">Hari Hadir</p>
          <p className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {monthlyStats.presentDays}
            <span className="text-[11px] font-mono font-normal text-slate-500 ml-1">
              ({monthlyStats.onTimeDays} tepat)
            </span>
          </p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-[0_2px_10px_rgba(14,36,33,0.02)]">
          <p className="text-[11px] text-slate-500">Terlambat</p>
          <p className="font-display text-2xl font-bold text-amber-700 tabular-nums mt-1">
            {monthlyStats.lateDays}
            <span className="text-[11px] font-mono font-normal text-slate-500 ml-1">
              ({monthlyStats.totalLateMinutes}m)
            </span>
          </p>
        </div>
        <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-[0_2px_10px_rgba(14,36,33,0.02)]">
          <p className="text-[11px] text-slate-500">Sakit · Ijin · Alpha</p>
          <p className="font-display text-xl font-bold text-indigo-700 tabular-nums mt-1.5 whitespace-nowrap">
            {monthlyStats.sickDays}S · {monthlyStats.permitDays}I ·{' '}
            <span className="text-rose-700">{monthlyStats.absentDays}A</span>
          </p>
        </div>
      </section>

      {/* Target Streak & Early-Warning Card */}
      <section
        className={`border rounded-2xl p-4 space-y-3 shadow-[0_2px_10px_rgba(14,36,33,0.02)] ${
          streakSummary.riskLevel === 'risiko'
            ? 'bg-rose-50/80 border-rose-200'
            : streakSummary.riskLevel === 'perhatian'
            ? 'bg-amber-50/80 border-amber-200'
            : 'bg-emerald-50/70 border-emerald-200'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {streakSummary.riskLevel === 'risiko' ? (
              <ExclamationTriangleIcon className="w-5 h-5 text-rose-700 shrink-0" />
            ) : (
              <FireIcon
                className={`w-5 h-5 shrink-0 ${
                  streakSummary.riskLevel === 'perhatian' ? 'text-amber-700' : 'text-emerald-700'
                }`}
              />
            )}
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-[#0F1F2E]">
                {streakSummary.badgeLabel} · Target {streakSummary.targetRate}%
              </p>
              <p className="text-xs text-slate-600">{streakSummary.guidance}</p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <p className="font-mono text-xs font-bold text-[#0F1F2E] tabular-nums">
              Streak {streakSummary.presentStreak} hari
            </p>
            <p className="text-[11px] font-mono text-slate-500 tabular-nums">
              Tepat waktu: {streakSummary.onTimeStreak} hari
            </p>
          </div>
        </div>

        <div className="space-y-1">
          <div className="w-full h-2.5 bg-white/80 rounded-full overflow-hidden border border-slate-200/70">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                streakSummary.riskLevel === 'risiko'
                  ? 'bg-rose-600'
                  : streakSummary.riskLevel === 'perhatian'
                  ? 'bg-amber-500'
                  : 'bg-[#0D9488]'
              }`}
              style={{ width: `${streakSummary.progressPercent}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-600 tabular-nums">
            <span>{streakSummary.headline}</span>
            <span>{streakSummary.progressPercent}% dari target</span>
          </div>
        </div>
      </section>

      {/* Bottom Row: Latest Messages & Ecosystem Activity */}
      <div className="grid grid-cols-1 @2xl:grid-cols-2 gap-4 items-stretch">
        <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col shadow-[0_2px_10px_rgba(14,36,33,0.02)]">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F1F2E]">
                Pesan Terbaru Sekolah
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Dari Wali Kelas, Ananda, dan Operator
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('messages')}
              className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat Semua
            </button>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {recentMessages.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                Belum ada pesan untuk {activeStudent.name}.
              </p>
            ) : (
              recentMessages.slice(0, 3).map((msg) => (
                <div key={msg.id} className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0F1F2E] truncate">{msg.senderName}</span>
                    <span className="font-mono text-slate-500 shrink-0 tabular-nums">{msg.date}</span>
                  </div>
                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{msg.message}</p>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col shadow-[0_2px_10px_rgba(14,36,33,0.02)]">
          <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#0F1F2E]">
                Aktivitas Integrasi Ekosistem
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Terhubung ke Aplikasi Siswa · Guru · Operator
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('integration')}
              className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kelola
            </button>
          </div>

          <div className="divide-y divide-slate-100 flex-1">
            {recentOutbox.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                Belum ada aktivitas sinkronisasi terbaru.
              </p>
            ) : (
              recentOutbox.slice(0, 3).map((evt) => (
                <div key={evt.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#0F1F2E] truncate">
                      {EVENT_SHORT_LABELS[evt.eventType] || evt.eventType}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">
                      NIS {evt.nis} · {evt.targetApps.length} aplikasi tujuan
                    </p>
                  </div>
                  <span
                    className={`font-semibold whitespace-nowrap shrink-0 ${
                      evt.status === 'synced' ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {evt.status === 'synced' ? 'Terkirim' : 'Siap Kirim'}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

export default ParentHomeView;
