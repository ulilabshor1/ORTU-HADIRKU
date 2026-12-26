import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'react-qr-code';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { useNotification } from '../context/NotificationContext';
import { AttendanceStatus, Student } from '../types';
import { getTodayDateString } from '../utils/dateUtils';
import { saveAndShareFile } from '../utils/androidBridge';
import {
  buildChildMonthlyCsv,
  buildTeacherWhatsappSummaryText,
  buildTeacherWhatsappSummaryUrl,
  computeAttendanceStreakAndRisk,
  countUnreadIncomingMessages,
  summarizeLeaveRequestsForChild,
  validateChildLinkInput,
} from '../utils/parentPortalHelpers';
import {
  getBrowserAlertPermission,
  isBrowserAlertsEnabled,
  requestBrowserAlertPermission,
  setBrowserAlertsEnabled,
} from '../utils/browserAlerts';
import { exportChildMonthlyPdf } from '../utils/pdfReport';
import {
  INDONESIAN_MONTHS,
  INDONESIAN_MONTHS_SHORT,
  computeMonthlyDailySeries,
  computeMonthlyStudentMatrix,
  computeYearlyMonthlyBars,
  formatLateDuration,
  resolveClassTeacherName,
} from '../utils/reportAnalytics';
import {
  buildStudentMonthlyJournal,
  computeStudentMonthlyStats,
} from '../utils/studentPortalHelpers';
import ParentHomeView from './ParentHomeView';
import ParentLeaveView from './ParentLeaveView';
import ParentMessagesView from './ParentMessagesView';
import EcosystemIntegrationPanel from './EcosystemIntegrationPanel';
import AttendanceChart from './AttendanceChart';
import Modal from './common/Modal';
import {
  ArrowDownTrayIcon,
  CalendarDaysIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  PaperClipIcon,
  PhoneIcon,
  PlusIcon,
  PrinterIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';

export type ParentTab = 'home' | 'journal' | 'leave' | 'messages' | 'integration' | 'logout';

interface ParentPortalProps {
  activeTab: ParentTab;
  onTabChange: (tab: ParentTab) => void;
}

const formatClock = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  return `${d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;
};

const STATUS_STYLE: Record<AttendanceStatus | 'Unrecorded', { label: string; cls: string }> = {
  [AttendanceStatus.Present]: { label: 'Hadir', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  [AttendanceStatus.Sick]: { label: 'Sakit', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  [AttendanceStatus.Permit]: { label: 'Ijin', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
  [AttendanceStatus.Absent]: { label: 'Alpha', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
  Unrecorded: { label: 'Belum Tercatat', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

const ParentPortal: React.FC<ParentPortalProps> = ({ activeTab, onTabChange }) => {
  const { staffProfile, setActiveChild } = useAuth();
  const {
    students,
    attendance,
    leaveRequests,
    messages,
    generalSettings,
    ecosystemOutbox,
    pendingOutboxCount,
    lastSavedAt,
    addStudent,
    deleteStudent,
    acknowledgeAttendance,
    submitLeaveRequest,
    sendTeacherParentMessage,
    markMessagesRead,
  } = useData();
  const { notify } = useNotification();

  const today = useMemo(() => getTodayDateString(), []);
  const now = useMemo(() => new Date(), []);

  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonthIndex, setSelectedMonthIndex] = useState(now.getMonth());
  const [journalFilter, setJournalFilter] = useState<'recorded' | 'all' | 'alpha'>('recorded');
  const [leavePreset, setLeavePreset] = useState<{ tab: 'Permit' | 'Sick' | 'Alpha'; date?: string }>({
    tab: 'Permit',
  });

  // Modals
  const [addChildOpen, setAddChildOpen] = useState(false);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [attachmentPreview, setAttachmentPreview] = useState<{ name: string; dataUrl: string } | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<Student | null>(null);

  // Add Child form state
  const [newChildName, setNewChildName] = useState('');
  const [newChildNis, setNewChildNis] = useState('');
  const [newChildNisn, setNewChildNisn] = useState('');
  const [newChildClass, setNewChildClass] = useState('1A');
  const [newChildGender, setNewChildGender] = useState<'L' | 'P'>('L');
  const [addChildError, setAddChildError] = useState('');
  const [browserAlertsOn, setBrowserAlertsOn] = useState<boolean>(() =>
    isBrowserAlertsEnabled() && getBrowserAlertPermission() === 'granted'
  );
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const activeStudent = useMemo(() => {
    if (students.length === 0) return undefined;
    return (
      students.find((s) => s.id === staffProfile.studentId) ||
      students.find((s) => staffProfile.nis && s.rollNumber === staffProfile.nis) ||
      students[0]
    );
  }, [students, staffProfile.studentId, staffProfile.nis]);

  const activeStudentId = activeStudent?.id;

  // Mark incoming messages as read when parent visits Messages tab
  useEffect(() => {
    if (activeTab === 'messages' && activeStudentId) {
      markMessagesRead(activeStudentId);
    }
  }, [activeTab, activeStudentId, markMessagesRead]);

  const yearMonth = `${selectedYear}-${String(selectedMonthIndex + 1).padStart(2, '0')}`;
  const monthLabel = INDONESIAN_MONTHS[selectedMonthIndex];

  const teacherInfo = useMemo(() => {
    if (!activeStudent) return { name: 'Wali Kelas', phone: undefined as string | undefined };
    const teacherList = [
      generalSettings.teacher1,
      generalSettings.teacher2,
      generalSettings.teacher3,
      generalSettings.teacher4,
      generalSettings.teacher5,
      generalSettings.teacher6,
      generalSettings.teacher7,
      generalSettings.teacher8,
      generalSettings.teacher9,
      generalSettings.teacher10,
    ].filter(Boolean);
    const matched = teacherList.find(
      (t) => t?.className && t.className.toLowerCase() === (activeStudent.className || '').toLowerCase()
    );
    const resolvedName =
      matched?.name || resolveClassTeacherName(activeStudent.className || '', generalSettings);
    return {
      name: resolvedName,
      phone: matched?.phone,
    };
  }, [activeStudent, generalSettings]);

  const todayRecord = useMemo(() => {
    if (!activeStudent) return undefined;
    return attendance.find((r) => r.studentId === activeStudent.id && r.date === today);
  }, [attendance, activeStudent, today]);

  const monthlyStats = useMemo(() => {
    if (!activeStudent) {
      return computeStudentMonthlyStats('', [], yearMonth);
    }
    return computeStudentMonthlyStats(activeStudent.id, attendance, yearMonth);
  }, [activeStudent, attendance, yearMonth]);

  const monthlyJournal = useMemo(() => {
    if (!activeStudent) return [];
    return buildStudentMonthlyJournal(activeStudent.id, attendance, yearMonth);
  }, [activeStudent, attendance, yearMonth]);

  const streakSummary = useMemo(() => {
    if (!activeStudent) return computeAttendanceStreakAndRisk('', [], yearMonth, 90);
    return computeAttendanceStreakAndRisk(activeStudent.id, attendance, yearMonth, 90);
  }, [activeStudent, attendance, yearMonth]);

  const waSummaryUrl = useMemo(() => {
    if (!activeStudent) return null;
    const summaryText = buildTeacherWhatsappSummaryText({
      schoolName: generalSettings.schoolName || 'SD Negeri 4 Kronggen',
      parentName: staffProfile.displayName,
      student: activeStudent,
      monthLabel,
      year: selectedYear,
      presentDays: monthlyStats.presentDays,
      onTimeDays: monthlyStats.onTimeDays,
      lateDays: monthlyStats.lateDays,
      sickDays: monthlyStats.sickDays,
      permitDays: monthlyStats.permitDays,
      absentDays: monthlyStats.absentDays,
      effectiveRate: monthlyStats.effectiveRate,
      presentStreak: streakSummary.presentStreak,
      homeroomTeacher: teacherInfo.name,
    });
    return buildTeacherWhatsappSummaryUrl(teacherInfo.phone, summaryText);
  }, [
    activeStudent,
    generalSettings.schoolName,
    staffProfile.displayName,
    monthLabel,
    selectedYear,
    monthlyStats,
    streakSummary.presentStreak,
    teacherInfo.name,
    teacherInfo.phone,
  ]);

  const visibleJournalRows = useMemo(() => {
    if (journalFilter === 'all') return monthlyJournal;
    if (journalFilter === 'alpha') {
      return monthlyJournal.filter((e) => e.status === AttendanceStatus.Absent);
    }
    return monthlyJournal.filter((e) => e.status !== 'Unrecorded');
  }, [monthlyJournal, journalFilter]);

  const chartMonthlyRows = useMemo(() => {
    if (!activeStudent) return [];
    return computeMonthlyStudentMatrix([activeStudent], attendance, yearMonth);
  }, [activeStudent, attendance, yearMonth]);

  const chartDailySeries = useMemo(() => {
    if (!activeStudent) return [];
    return computeMonthlyDailySeries([activeStudent], attendance, yearMonth);
  }, [activeStudent, attendance, yearMonth]);

  const chartYearlyBars = useMemo(() => {
    if (!activeStudent) return [];
    return computeYearlyMonthlyBars([activeStudent], attendance, selectedYear);
  }, [activeStudent, attendance, selectedYear]);

  const childLeaves = useMemo(() => {
    if (!activeStudent) return [];
    return leaveRequests
      .filter((l) => l.studentId === activeStudent.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [leaveRequests, activeStudent]);

  const childAlphaHistory = useMemo(() => {
    if (!activeStudent) return [];
    return attendance
      .filter((r) => r.studentId === activeStudent.id && r.status === AttendanceStatus.Absent)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance, activeStudent]);

  const childMessages = useMemo(() => {
    if (!activeStudent) return [];
    return messages
      .filter((m) => m.studentId === activeStudent.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [messages, activeStudent]);

  const leaveSummary = useMemo(() => {
    if (!activeStudent) return { total: 0, pending: 0, approved: 0, rejected: 0 };
    return summarizeLeaveRequestsForChild(leaveRequests, activeStudent.id);
  }, [leaveRequests, activeStudent]);

  const unreadMessagesForActive = useMemo(() => {
    if (!activeStudent) return 0;
    return countUnreadIncomingMessages(messages, [activeStudent.id]);
  }, [messages, activeStudent]);

  const savedClock = useMemo(
    () =>
      new Date(lastSavedAt).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    [lastSavedAt]
  );

  const handleSelectChild = (student: Student) => {
    setActiveChild(student);
    notify(`Sekarang memantau kehadiran ${student.name} (Kelas ${student.className || '-'}).`, 'info');
  };

  const handleAddChildSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateChildLinkInput({
      name: newChildName,
      nis: newChildNis,
      className: newChildClass,
      existingStudents: students,
    });
    if (!validation.valid) {
      setAddChildError(validation.error || 'Data anak belum valid.');
      return;
    }

    const created = addStudent({
      name: newChildName.trim(),
      rollNumber: newChildNis.trim(),
      nisn: newChildNisn.trim() || undefined,
      className: newChildClass.trim().toUpperCase(),
      gender: newChildGender,
      parentName: staffProfile.displayName,
      parentContact: staffProfile.phone || '',
      homeroomTeacher: resolveClassTeacherName(newChildClass.trim().toUpperCase(), generalSettings),
    });

    setActiveChild(created);
    setNewChildName('');
    setNewChildNis('');
    setNewChildNisn('');
    setNewChildClass('1A');
    setAddChildError('');
    setAddChildOpen(false);
    notify(`Ananda ${created.name} berhasil ditautkan dan disinkronkan ke 3 aplikasi sekolah.`, 'success');
  };

  const handleAcknowledgeToday = () => {
    if (!activeStudent || !todayRecord) return;
    acknowledgeAttendance(activeStudent.id, today, staffProfile.displayName);
    notify(
      `Konfirmasi pantau kehadiran ${activeStudent.name} terkirim ke Aplikasi Siswa & Guru Kelas.`,
      'success'
    );
  };

  const handleExportMonthlyCsv = async () => {
    if (!activeStudent) return;
    const csv = buildChildMonthlyCsv(activeStudent, attendance, yearMonth);
    const filename = `Jurnal_${activeStudent.name.replace(/\s+/g, '_')}_${yearMonth}.csv`;
    const ok = await saveAndShareFile({
      filename,
      mimeType: 'text/csv;charset=utf-8;',
      textContent: csv,
      dialogTitle: `Unduh Jurnal ${monthLabel} ${selectedYear}`,
    });
    if (ok) {
      notify(`Rekap CSV ${monthLabel} ${selectedYear} berhasil diunduh.`, 'success');
    }
  };

  const handleToggleBrowserAlerts = async () => {
    if (browserAlertsOn) {
      setBrowserAlertsEnabled(false);
      setBrowserAlertsOn(false);
      notify('Notifikasi browser real-time dinonaktifkan.', 'info');
      return;
    }
    const perm = await requestBrowserAlertPermission();
    if (perm === 'granted') {
      setBrowserAlertsEnabled(true);
      setBrowserAlertsOn(true);
      notify('Notifikasi browser real-time aktif untuk absen datang, Alpha, dan pesan baru.', 'success');
    } else if (perm === 'unsupported') {
      notify('Browser ini belum mendukung notifikasi desktop/web.', 'warning');
    } else {
      notify('Izin notifikasi ditolak browser. Aktifkan lewat pengaturan situs.', 'warning');
    }
  };

  const handleExportMonthlyPdf = async () => {
    if (!activeStudent) return;
    setIsExportingPdf(true);
    try {
      const ok = await exportChildMonthlyPdf({
        student: activeStudent,
        parentName: staffProfile.displayName,
        homeroomTeacher: teacherInfo.name,
        generalSettings,
        monthLabel,
        year: selectedYear,
        stats: monthlyStats,
        streak: streakSummary,
        entries: monthlyJournal,
      });
      if (ok) {
        notify(`Laporan PDF ${monthLabel} ${selectedYear} berhasil dibuat.`, 'success');
      }
    } catch {
      notify('Gagal membuat file PDF laporan. Coba lagi.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleNavigateFromHome = (tab: 'journal' | 'leave' | 'messages' | 'integration') => {
    if (tab === 'leave') {
      setLeavePreset({ tab: 'Permit', date: today });
    }
    onTabChange(tab);
  };

  // Empty state if no linked children exist yet
  if (!activeStudent) {
    return (
      <div className="max-w-lg mx-auto py-8">
        <section className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4">
          <h1 className="font-display text-xl font-bold text-[#0F1F2E]">
            Belum Ada Anak Terhubung
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Tautkan data putra/putri Anda menggunakan NIS dari SD Negeri 4 Kronggen untuk mulai memantau kehadiran, ijin, dan pesan sekolah.
          </p>
          <div className="pt-2 flex justify-center">
            <button
              type="button"
              onClick={() => setAddChildOpen(true)}
              className="min-h-[46px] px-6 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <PlusIcon className="w-4 h-4" />
              <span>Tautkan Anak</span>
            </button>
          </div>
        </section>

        <Modal isOpen={addChildOpen} onClose={() => setAddChildOpen(false)} title="Tautkan Anak Baru">
          <form onSubmit={handleAddChildSubmit} className="p-5 space-y-3.5">
            {addChildError && (
              <p className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-800">
                {addChildError}
              </p>
            )}
            <div className="space-y-1">
              <label htmlFor="add-child-name-empty" className="block text-xs font-semibold text-slate-700">
                Nama Lengkap Anak
              </label>
              <input
                id="add-child-name-empty"
                type="text"
                value={newChildName}
                onChange={(e) => setNewChildName(e.target.value)}
                placeholder="Contoh: Ahmad Fauzi"
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="add-child-nis-empty" className="block text-xs font-semibold text-slate-700">
                  NIS Siswa
                </label>
                <input
                  id="add-child-nis-empty"
                  type="text"
                  value={newChildNis}
                  onChange={(e) => setNewChildNis(e.target.value)}
                  placeholder="Contoh: 1001"
                  className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="add-child-class-empty" className="block text-xs font-semibold text-slate-700">
                  Kelas
                </label>
                <input
                  id="add-child-class-empty"
                  type="text"
                  value={newChildClass}
                  onChange={(e) => setNewChildClass(e.target.value)}
                  placeholder="1A"
                  className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] bg-[#0E2421] text-white rounded-xl text-sm font-semibold"
            >
              Simpan &amp; Tautkan Anak
            </button>
          </form>
        </Modal>
      </div>
    );
  }

  return (
    <>
      {activeTab === 'home' && (
        <ParentHomeView
          parentName={staffProfile.displayName}
          students={students}
          activeStudent={activeStudent}
          homeroomTeacher={teacherInfo.name}
          today={today}
          todayRecord={todayRecord}
          monthlyStats={monthlyStats}
          streakSummary={streakSummary}
          browserAlertsOn={browserAlertsOn}
          onToggleBrowserAlerts={handleToggleBrowserAlerts}
          selectedMonthIndex={selectedMonthIndex}
          selectedYear={selectedYear}
          generalSettings={generalSettings}
          pendingLeavesCount={leaveSummary.pending}
          unreadMessagesCount={unreadMessagesForActive}
          recentMessages={childMessages.slice(0, 3)}
          recentOutbox={ecosystemOutbox.slice(0, 4)}
          pendingOutboxCount={pendingOutboxCount}
          savedClock={savedClock}
          onSelectChild={handleSelectChild}
          onOpenAddChild={() => {
            setAddChildError('');
            setAddChildOpen(true);
          }}
          onAcknowledgeToday={handleAcknowledgeToday}
          onOpenQr={() => setQrModalOpen(true)}
          onNavigate={handleNavigateFromHome}
        />
      )}

      {activeTab === 'journal' && (
        <div className="space-y-4">
          {/* Header & Child Switcher */}
          <section className="bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 space-y-3.5 shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
            <div className="flex flex-col @2xl:flex-row @2xl:items-center @2xl:justify-between gap-3">
              <div className="space-y-0.5 min-w-0">
                <h1 className="font-display text-xl font-bold text-[#0F1F2E] leading-snug">
                  Pantau &amp; Jurnal Kehadiran
                </h1>
                <p className="text-xs text-slate-600 truncate">
                  <span className="font-semibold text-[#0F1F2E]">{activeStudent.name}</span> · NIS{' '}
                  <span className="font-mono">{activeStudent.rollNumber}</span> · Kelas {activeStudent.className || '-'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
                <select
                  aria-label="Pilih Tahun Laporan"
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(Number(e.target.value))}
                  className="min-h-[42px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                >
                  {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={isExportingPdf}
                  onClick={handleExportMonthlyPdf}
                  className="min-h-[42px] px-3.5 bg-[#0E2421] hover:bg-slate-800 disabled:opacity-60 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <DocumentTextIcon className="w-4 h-4 shrink-0" />
                  <span>{isExportingPdf ? 'Membuat...' : 'Unduh PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportMonthlyCsv}
                  className="min-h-[42px] px-3.5 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <ArrowDownTrayIcon className="w-4 h-4 shrink-0" />
                  <span>Unduh CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="min-h-[42px] px-3.5 bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <PrinterIcon className="w-4 h-4 shrink-0" />
                  <span>Cetak</span>
                </button>
              </div>
            </div>

            {waSummaryUrl && (
              <div className="pt-1 no-print">
                <a
                  href={waSummaryUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full min-h-[40px] px-3.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <PhoneIcon className="w-4 h-4 shrink-0" />
                  <span>Kirim Ringkasan {monthLabel} ke WhatsApp Wali Kelas</span>
                </a>
              </div>
            )}

            {students.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 no-print">
                {students.map((child) => {
                  const selected = child.id === activeStudent.id;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => handleSelectChild(child)}
                      className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-[#0E2421] text-white border-[#0E2421]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {child.name} ({child.className || '-'})
                    </button>
                  );
                })}
              </div>
            )}

            {/* 12 Month Selector */}
            <div className="grid grid-cols-4 @2xl:grid-cols-6 @5xl:grid-cols-12 gap-1.5 no-print">
              {INDONESIAN_MONTHS_SHORT.map((short, idx) => {
                const isSelected = idx === selectedMonthIndex;
                return (
                  <button
                    key={short}
                    type="button"
                    onClick={() => setSelectedMonthIndex(idx)}
                    className={`min-h-[38px] rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/70'
                    }`}
                  >
                    {short}
                  </button>
                );
              })}
            </div>
          </section>

          {/* 4 KPI Strip */}
          <section className="grid grid-cols-2 @2xl:grid-cols-4 gap-3">
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs font-medium text-slate-500">Hadir ({monthLabel})</p>
              <p className="font-display text-2xl font-bold text-emerald-700 tabular-nums mt-1">
                {monthlyStats.presentDays} <span className="text-xs font-medium text-slate-500">hari</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Tepat {monthlyStats.onTimeDays} · Telat {monthlyStats.lateDays}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs font-medium text-slate-500">Sakit / Ijin</p>
              <p className="font-display text-2xl font-bold text-indigo-700 tabular-nums mt-1">
                {monthlyStats.sickDays + monthlyStats.permitDays}{' '}
                <span className="text-xs font-medium text-slate-500">hari</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                Sakit {monthlyStats.sickDays} · Ijin {monthlyStats.permitDays}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs font-medium text-slate-500">Alpha</p>
              <p className="font-display text-2xl font-bold text-rose-700 tabular-nums mt-1">
                {monthlyStats.absentDays} <span className="text-xs font-medium text-slate-500">hari</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {monthlyStats.absentDays > 0 ? 'Perlu klarifikasi wali' : 'Tidak ada Alpha'}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-2xl p-4">
              <p className="text-xs font-medium text-slate-500">Kehadiran Efektif</p>
              <p className="font-display text-2xl font-bold text-[#0F1F2E] tabular-nums mt-1">
                {monthlyStats.effectiveRate}%
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {monthlyStats.totalRecordedDays} hari tercatat
              </p>
            </div>
          </section>

          {/* Charts */}
          <AttendanceChart
            monthLabel={monthLabel}
            year={selectedYear}
            selectedMonthIndex={selectedMonthIndex}
            onSelectMonthIndex={setSelectedMonthIndex}
            monthlyRows={chartMonthlyRows}
            dailySeries={chartDailySeries}
            yearlyBars={chartYearlyBars}
          />

          {/* Daily Journal List */}
          <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
            <div className="px-4 py-3.5 border-b border-slate-200 flex flex-col @2xl:flex-row @2xl:items-center @2xl:justify-between gap-2.5">
              <div>
                <h2 className="font-display text-base font-bold text-[#0F1F2E]">
                  Rincian Harian {monthLabel} {selectedYear}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menampilkan {visibleJournalRows.length} tanggal sesuai filter aktif.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 no-print">
                {[
                  { id: 'recorded' as const, label: 'Tanggal Tercatat' },
                  { id: 'all' as const, label: 'Semua 1–31' },
                  { id: 'alpha' as const, label: 'Perlu Klarifikasi Alpha' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setJournalFilter(opt.id)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                      journalFilter === opt.id
                        ? 'bg-[#0E2421] text-white'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {visibleJournalRows.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <CalendarDaysIcon className="w-7 h-7 text-slate-300 mx-auto" />
                <p className="text-sm text-slate-500">
                  {journalFilter === 'alpha'
                    ? 'Tidak ada catatan Alpha pada bulan ini.'
                    : 'Belum ada data absensi pada filter bulan ini.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {visibleJournalRows.map((entry) => {
                  const st = STATUS_STYLE[entry.status];
                  const isLate = entry.status === AttendanceStatus.Present && entry.minutesLate > 0;
                  return (
                    <div
                      key={entry.date}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center font-mono text-sm font-bold text-[#0F1F2E] shrink-0 tabular-nums">
                          {String(entry.dayNumber).padStart(2, '0')}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-[#0F1F2E]">
                              {entry.date}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${
                                isLate ? 'bg-amber-50 text-amber-800 border-amber-200' : st.cls
                              }`}
                            >
                              {isLate ? formatLateDuration(entry.minutesLate) : st.label}
                            </span>
                            {entry.method && (
                              <span className="text-[11px] font-mono text-slate-500">
                                · {entry.method}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600">
                            {entry.status === 'Unrecorded'
                              ? 'Tidak ada aktivitas absensi pada tanggal ini.'
                              : `Datang ${formatClock(entry.scanTime)} · Pulang ${formatClock(entry.pulangTime)}${
                                  entry.note ? ` · ${entry.note}` : ''
                                }`}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pl-13 sm:pl-0 no-print">
                        {entry.attachmentDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setAttachmentPreview({
                                name: entry.attachmentName || `Bukti_${entry.date}`,
                                dataUrl: entry.attachmentDataUrl!,
                              })
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] text-xs font-semibold inline-flex items-center gap-1"
                          >
                            <PaperClipIcon className="w-3.5 h-3.5" />
                            <span>Lampiran</span>
                          </button>
                        )}
                        {entry.status === AttendanceStatus.Absent && (
                          <button
                            type="button"
                            onClick={() => {
                              setLeavePreset({ tab: 'Alpha', date: entry.date });
                              onTabChange('leave');
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <ExclamationTriangleIcon className="w-3.5 h-3.5" />
                            <span>Klarifikasi Alpha</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'leave' && (
        <ParentLeaveView
          key={`${activeStudent.id}-${leavePreset.tab}-${leavePreset.date || today}`}
          student={activeStudent}
          parentName={staffProfile.displayName}
          homeroomTeacher={teacherInfo.name}
          today={today}
          leaveRequests={childLeaves}
          alphaHistory={childAlphaHistory}
          initialTab={leavePreset.tab}
          initialDate={leavePreset.date}
          onSubmitLeave={(input) => {
            submitLeaveRequest(input);
          }}
          onSubmitAlphaClarification={(date, reason) => {
            sendTeacherParentMessage({
              studentId: activeStudent.id,
              date,
              senderRole: 'Parent',
              senderName: staffProfile.displayName,
              recipient: 'teacher',
              message: `KLARIFIKASI ALPHA (${date}): ${reason}`,
            });
          }}
          onPreviewAttachment={(att) => setAttachmentPreview(att)}
          onNotify={notify}
        />
      )}

      {activeTab === 'messages' && (
        <ParentMessagesView
          student={activeStudent}
          parentName={staffProfile.displayName}
          homeroomTeacher={teacherInfo.name}
          teacherPhone={teacherInfo.phone}
          waSummaryUrl={waSummaryUrl || undefined}
          messages={childMessages}
          onSendMessage={({ message, recipient }) => {
            sendTeacherParentMessage({
              studentId: activeStudent.id,
              date: today,
              senderRole: 'Parent',
              senderName: staffProfile.displayName,
              message,
              recipient,
            });
            notify(
              recipient === 'student'
                ? 'Pesan dikirim ke Aplikasi Siswa.'
                : recipient === 'teacher'
                ? 'Pesan dikirim ke Aplikasi Guru Kelas.'
                : 'Pesan siaran dikirim ke Siswa, Guru Kelas, dan Operator.',
              'success'
            );
          }}
        />
      )}

      {activeTab === 'integration' && (
        <EcosystemIntegrationPanel
          activeStudent={activeStudent}
          students={students}
          onSelectChild={handleSelectChild}
          onOpenAddChild={() => {
            setAddChildError('');
            setAddChildOpen(true);
          }}
          onUnlinkChild={(child) => setUnlinkTarget(child)}
        />
      )}

      {/* Modal: Add / Link Child */}
      <Modal
        isOpen={addChildOpen}
        onClose={() => {
          setAddChildOpen(false);
          setAddChildError('');
        }}
        title="Tambah / Tautkan Anak"
      >
        <form onSubmit={handleAddChildSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            Masukkan identitas siswa yang terdaftar di SD Negeri 4 Kronggen. Sistem akan menyinkronkan tautan ini ke Aplikasi Siswa, Guru Kelas, dan Operator.
          </p>

          {addChildError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-800">
              {addChildError}
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="add-child-name" className="block text-xs font-semibold text-slate-700">
              Nama Lengkap Anak
            </label>
            <input
              id="add-child-name"
              type="text"
              value={newChildName}
              onChange={(e) => setNewChildName(e.target.value)}
              placeholder="Contoh: Bima Pratama"
              className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="add-child-nis" className="block text-xs font-semibold text-slate-700">
                NIS Siswa
              </label>
              <input
                id="add-child-nis"
                type="text"
                value={newChildNis}
                onChange={(e) => setNewChildNis(e.target.value)}
                placeholder="Contoh: 2045"
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="add-child-nisn" className="block text-xs font-semibold text-slate-700">
                NISN (Opsional)
              </label>
              <input
                id="add-child-nisn"
                type="text"
                value={newChildNisn}
                onChange={(e) => setNewChildNisn(e.target.value)}
                placeholder="10 digit NISN"
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label htmlFor="add-child-class" className="block text-xs font-semibold text-slate-700">
                Kelas
              </label>
              <input
                id="add-child-class"
                type="text"
                value={newChildClass}
                onChange={(e) => setNewChildClass(e.target.value)}
                placeholder="1A"
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="add-child-gender" className="block text-xs font-semibold text-slate-700">
                Jenis Kelamin
              </label>
              <select
                id="add-child-gender"
                value={newChildGender}
                onChange={(e) => setNewChildGender(e.target.value as 'L' | 'P')}
                className="w-full min-h-[44px] px-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="L">Laki-laki</option>
                <option value="P">Perempuan</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setAddChildOpen(false)}
              className="min-h-[44px] px-4 bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] rounded-xl text-sm font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-sm font-semibold"
            >
              Tautkan Anak
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: QR Code Card */}
      <Modal isOpen={qrModalOpen} onClose={() => setQrModalOpen(false)} title="Kartu QR Absensi Anak">
        <div className="p-6 flex flex-col items-center text-center space-y-4">
          <div className="p-4 bg-white border border-slate-200 rounded-2xl">
            <QRCode
              value={JSON.stringify({
                app: 'hadirku-parent-app',
                schoolCode: 'SDN4KRO',
                studentId: activeStudent.id,
                nis: activeStudent.rollNumber,
                name: activeStudent.name,
                className: activeStudent.className || '',
              })}
              size={188}
            />
          </div>
          <div className="space-y-0.5">
            <h3 className="font-display text-lg font-bold text-[#0F1F2E]">{activeStudent.name}</h3>
            <p className="text-xs font-mono text-slate-600">
              NIS {activeStudent.rollNumber} · Kelas {activeStudent.className || '-'} · Wali {teacherInfo.name}
            </p>
          </div>
          <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
            Gunakan kode QR ini sebagai cadangan saat memindai di gerbang sekolah apabila kamera biometrik wajah sedang terkendala.
          </p>
          <button
            type="button"
            onClick={() => setQrModalOpen(false)}
            className="w-full min-h-[44px] bg-[#0E2421] text-white rounded-xl text-sm font-semibold"
          >
            Tutup Kartu QR
          </button>
        </div>
      </Modal>

      {/* Modal: Attachment Preview */}
      <Modal
        isOpen={Boolean(attachmentPreview)}
        onClose={() => setAttachmentPreview(null)}
        title={attachmentPreview?.name || 'Lampiran Bukti'}
      >
        {attachmentPreview && (
          <div className="p-5 space-y-4">
            {attachmentPreview.dataUrl.startsWith('data:image/') ? (
              <img
                src={attachmentPreview.dataUrl}
                alt={attachmentPreview.name}
                className="w-full max-h-[60vh] object-contain rounded-xl border border-slate-200 bg-slate-50"
              />
            ) : (
              <div className="p-6 bg-slate-50 border border-slate-200 rounded-xl text-center space-y-2">
                <PaperClipIcon className="w-8 h-8 text-teal-700 mx-auto" />
                <p className="text-sm font-semibold text-[#0F1F2E]">{attachmentPreview.name}</p>
                <p className="text-xs text-slate-500">
                  Dokumen terlampir siap diunduh untuk arsip orang tua.
                </p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setAttachmentPreview(null)}
                className="min-h-[44px] px-4 bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] rounded-xl text-sm font-semibold"
              >
                Tutup
              </button>
              <a
                href={attachmentPreview.dataUrl}
                download={attachmentPreview.name}
                className="min-h-[44px] px-4 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <ArrowDownTrayIcon className="w-4 h-4" />
                <span>Unduh File</span>
              </a>
            </div>
          </div>
        )}
      </Modal>

      {/* Modal: Confirm Unlink Child */}
      <Modal
        isOpen={Boolean(unlinkTarget)}
        onClose={() => setUnlinkTarget(null)}
        title="Lepas Tautan Anak?"
      >
        {unlinkTarget && (
          <div className="p-5 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Lepaskan <span className="font-bold text-[#0F1F2E]">{unlinkTarget.name}</span> (NIS{' '}
              <span className="font-mono">{unlinkTarget.rollNumber}</span>) dari tampilan akun orang tua di perangkat ini? Data resmi siswa di sekolah tetap aman.
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setUnlinkTarget(null)}
                className="min-h-[44px] px-4 bg-slate-100 hover:bg-slate-200 text-[#0F1F2E] rounded-xl text-sm font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const removed = unlinkTarget;
                  setUnlinkTarget(null);
                  deleteStudent(removed.id);
                  const remaining = students.find((s) => s.id !== removed.id);
                  if (remaining) setActiveChild(remaining);
                  notify(`Tautan ${removed.name} dilepas dari akun orang tua.`, 'info');
                }}
                className="min-h-[44px] px-4 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <TrashIcon className="w-4 h-4" />
                <span>Ya, Lepas</span>
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
};

export default ParentPortal;
