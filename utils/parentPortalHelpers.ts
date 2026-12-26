import {
  AttendanceRecord,
  AttendanceStatus,
  LeaveRequest,
  Student,
  TeacherParentMessage,
} from '../types';
import { formatLateDuration } from './reportAnalytics';

export interface ChildLinkValidationResult {
  valid: boolean;
  error?: string;
}

export function validateChildLinkInput(input: {
  name: string;
  nis: string;
  className: string;
  existingStudents: Student[];
}): ChildLinkValidationResult {
  const cleanName = input.name.trim();
  const cleanNis = input.nis.trim();
  const cleanClass = input.className.trim();

  if (!cleanName) {
    return { valid: false, error: 'Nama lengkap anak wajib diisi.' };
  }
  if (!cleanNis || cleanNis.length < 3) {
    return { valid: false, error: 'NIS anak minimal 3 karakter.' };
  }
  if (!cleanClass) {
    return { valid: false, error: 'Kelas anak wajib diisi (contoh: 1A, 4A).' };
  }

  const duplicate = input.existingStudents.some(
    (s) => s.rollNumber.trim().toLowerCase() === cleanNis.toLowerCase()
  );
  if (duplicate) {
    return {
      valid: false,
      error: `Anak dengan NIS "${cleanNis}" sudah terhubung di akun orang tua ini.`,
    };
  }

  return { valid: true };
}

export function filterMessagesByRole(
  messages: TeacherParentMessage[],
  studentId: string,
  roleFilter: 'all' | TeacherParentMessage['senderRole']
): TeacherParentMessage[] {
  return messages
    .filter((m) => m.studentId === studentId && (roleFilter === 'all' || m.senderRole === roleFilter))
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function countUnreadIncomingMessages(
  messages: TeacherParentMessage[],
  studentIds?: string[]
): number {
  const idSet = studentIds ? new Set(studentIds) : null;
  return messages.filter((m) => {
    if (m.senderRole === 'Parent' || m.read) return false;
    if (idSet && !idSet.has(m.studentId)) return false;
    return true;
  }).length;
}

export function summarizeLeaveRequestsForChild(
  leaveRequests: LeaveRequest[],
  studentId: string
): {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
} {
  const scoped = leaveRequests.filter((r) => r.studentId === studentId);
  let pending = 0;
  let approved = 0;
  let rejected = 0;

  for (const r of scoped) {
    if (r.status === 'Pending') pending++;
    else if (r.status === 'Approved') approved++;
    else rejected++;
  }

  return {
    total: scoped.length,
    pending,
    approved,
    rejected,
  };
}

export function describeParentTodayStatus(record?: AttendanceRecord): {
  headline: string;
  subline: string;
  tone: 'emerald' | 'amber' | 'sky' | 'indigo' | 'rose' | 'slate';
  needsAcknowledgement: boolean;
} {
  if (!record) {
    return {
      headline: 'Belum Ada Absen Hari Ini',
      subline: 'Menunggu catatan masuk dari Aplikasi Siswa atau scanner gerbang sekolah.',
      tone: 'slate',
      needsAcknowledgement: false,
    };
  }

  if (record.status === AttendanceStatus.Present) {
    const isLate = (record.minutesLate || 0) > 0;
    const isHome = Boolean(record.pulangTime);
    return {
      headline: isHome
        ? 'Sudah Hadir & Pulang Sekolah'
        : isLate
        ? formatLateDuration(record.minutesLate)
        : 'Hadir Tepat Waktu di Sekolah',
      subline: isHome
        ? 'Ananda telah melakukan absensi kepulangan.'
        : 'Ananda tercatat hadir di lingkungan sekolah.',
      tone: isLate ? 'amber' : 'emerald',
      needsAcknowledgement: !record.parentAcknowledgedAt,
    };
  }

  if (record.status === AttendanceStatus.Sick) {
    return {
      headline: 'Tercatat Sakit',
      subline: record.note || 'Keterangan sakit telah diterima sekolah.',
      tone: 'sky',
      needsAcknowledgement: !record.parentAcknowledgedAt,
    };
  }

  if (record.status === AttendanceStatus.Permit) {
    return {
      headline: 'Tercatat Ijin',
      subline: record.note || 'Keterangan ijin telah diterima sekolah.',
      tone: 'indigo',
      needsAcknowledgement: !record.parentAcknowledgedAt,
    };
  }

  return {
    headline: 'Alpha (Tanpa Keterangan)',
    subline: record.note || 'Mohon kirim klarifikasi ke Wali Kelas apabila ananda berhalangan.',
    tone: 'rose',
    needsAcknowledgement: !record.parentAcknowledgedAt,
  };
}

export function buildChildMonthlyCsv(
  student: Student,
  records: AttendanceRecord[],
  yearMonth: string
): string {
  const header = ['Tanggal', 'NIS', 'Nama Siswa', 'Kelas', 'Status', 'Metode', 'Jam Datang', 'Jam Pulang', 'Terlambat (Menit)', 'Catatan', 'Dipantau Ortu'];
  const escape = (val: string | number | undefined) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = records
    .filter((r) => r.studentId === student.id && r.date.startsWith(yearMonth))
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => {
      const statusText =
        r.status === AttendanceStatus.Present
          ? (r.minutesLate || 0) > 0
            ? 'Terlambat'
            : 'Hadir'
          : r.status === AttendanceStatus.Sick
          ? 'Sakit'
          : r.status === AttendanceStatus.Permit
          ? 'Ijin'
          : 'Alpha';

      const inClock = r.scanTime
        ? new Date(r.scanTime).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        : '-';
      const outClock = r.pulangTime
        ? new Date(r.pulangTime).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        : '-';

      return [
        r.date,
        student.rollNumber,
        student.name,
        student.className || '-',
        statusText,
        r.method,
        inClock,
        outClock,
        r.minutesLate || 0,
        r.note || '',
        r.parentAcknowledgedAt ? 'Ya' : 'Belum',
      ]
        .map(escape)
        .join(',');
    });

  return [header.join(','), ...rows].join('\n');
}

export type AttendanceRiskLevel = 'aman' | 'perhatian' | 'risiko';

export interface AttendanceStreakSummary {
  presentStreak: number;
  onTimeStreak: number;
  monthlyRate: number;
  targetRate: number;
  progressPercent: number;
  riskLevel: AttendanceRiskLevel;
  badgeLabel: string;
  headline: string;
  guidance: string;
  alphaCount: number;
  lateCount: number;
  recordedCount: number;
}

export function computeAttendanceStreakAndRisk(
  studentId: string,
  records: AttendanceRecord[],
  yearMonth: string,
  targetRate = 90
): AttendanceStreakSummary {
  const childRecords = records
    .filter((r) => r.studentId === studentId)
    .sort((a, b) => b.date.localeCompare(a.date));

  let presentStreak = 0;
  for (const r of childRecords) {
    if (r.status === AttendanceStatus.Present) presentStreak++;
    else break;
  }

  let onTimeStreak = 0;
  for (const r of childRecords) {
    if (r.status === AttendanceStatus.Present && (r.minutesLate || 0) === 0) onTimeStreak++;
    else break;
  }

  const monthRecords = childRecords.filter((r) => r.date.startsWith(yearMonth));
  const recordedCount = monthRecords.length;
  let presentCount = 0;
  let lateCount = 0;
  let alphaCount = 0;

  for (const r of monthRecords) {
    if (r.status === AttendanceStatus.Present) {
      presentCount++;
      if ((r.minutesLate || 0) > 0) lateCount++;
    } else if (r.status === AttendanceStatus.Absent) {
      alphaCount++;
    }
  }

  const monthlyRate = recordedCount > 0 ? Math.round((presentCount / recordedCount) * 100) : 100;
  const progressPercent = Math.max(0, Math.min(100, Math.round((monthlyRate / targetRate) * 100)));

  let riskLevel: AttendanceRiskLevel = 'aman';
  let badgeLabel = 'Target Tercapai';
  let headline = `Kehadiran ${monthlyRate}% (Target ${targetRate}%)`;
  let guidance =
    presentStreak >= 3
      ? `Hebat! Ananda hadir berturut-turut ${presentStreak} hari sekolah.`
      : 'Pertahankan kedisiplinan hadir tepat waktu setiap hari.';

  if (recordedCount === 0) {
    riskLevel = 'aman';
    badgeLabel = 'Belum Tercatat';
    headline = `Target kehadiran ${targetRate}% bulan ini`;
    guidance = 'Menunggu catatan absensi pertama pada bulan yang dipilih.';
  } else if (alphaCount >= 3 || monthlyRate < 80) {
    riskLevel = 'risiko';
    badgeLabel = 'Peringatan Dini';
    headline = `Perlu tindak lanjut (${monthlyRate}% · ${alphaCount} Alpha)`;
    guidance = 'Segera konfirmasi dengan Wali Kelas atau kirim surat keterangan/klarifikasi.';
  } else if (alphaCount >= 1 || lateCount >= 3 || monthlyRate < targetRate) {
    riskLevel = 'perhatian';
    badgeLabel = 'Perlu Perhatian';
    headline = `Mendekati target (${monthlyRate}% · ${lateCount} telat)`;
    guidance = 'Cukup jaga kehadiran tanpa Alpha agar kembali mencapai target bulanan.';
  }

  return {
    presentStreak,
    onTimeStreak,
    monthlyRate,
    targetRate,
    progressPercent,
    riskLevel,
    badgeLabel,
    headline,
    guidance,
    alphaCount,
    lateCount,
    recordedCount,
  };
}

export function buildTeacherWhatsappSummaryText(params: {
  schoolName: string;
  parentName: string;
  student: Student;
  monthLabel: string;
  year: number;
  presentDays: number;
  onTimeDays: number;
  lateDays: number;
  sickDays: number;
  permitDays: number;
  absentDays: number;
  effectiveRate: number;
  presentStreak: number;
  homeroomTeacher: string;
}): string {
  return [
    `Assalamu'alaikum ${params.homeroomTeacher},`,
    `Saya ${params.parentName} (wali dari *${params.student.name}*, NIS ${params.student.rollNumber}, Kelas ${params.student.className || '-'}).`,
    '',
    `Berikut ringkasan kehadiran ${params.monthLabel} ${params.year} di ${params.schoolName}:`,
    `- Hadir: ${params.presentDays} hari (${params.onTimeDays} tepat waktu, ${params.lateDays} terlambat)`,
    `- Sakit: ${params.sickDays} hari | Ijin: ${params.permitDays} hari | Alpha: ${params.absentDays} hari`,
    `- Efektivitas: ${params.effectiveRate}% | Streak hadir: ${params.presentStreak} hari`,
    '',
    'Mohon arahan apabila ada catatan khusus di kelas. Terima kasih.',
  ].join('\n');
}

export function buildTeacherWhatsappSummaryUrl(phone: string | undefined, message: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

