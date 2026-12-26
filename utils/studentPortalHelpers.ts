import { AttendanceRecord, AttendanceStatus, Student } from '../types';
import { getDaysInYearMonth } from './reportAnalytics';

export interface StudentBiodataCompleteness {
  filledCount: number;
  totalFields: number;
  percentage: number;
  missingLabels: string[];
}

export interface StudentMonthlyStats {
  totalRecordedDays: number;
  presentDays: number;
  onTimeDays: number;
  lateDays: number;
  totalLateMinutes: number;
  sickDays: number;
  permitDays: number;
  absentDays: number;
  effectiveRate: number;
}

export interface StudentDailyJournalEntry {
  date: string;
  dayNumber: number;
  status: AttendanceStatus | 'Unrecorded';
  scanTime?: string;
  pulangTime?: string;
  minutesLate: number;
  method?: AttendanceRecord['method'];
  note?: string;
  attachmentDataUrl?: string;
  attachmentName?: string;
  recordedBy?: string;
}

export function computeStudentBiodataCompleteness(student: Student): StudentBiodataCompleteness {
  const checks: { label: string; ok: boolean }[] = [
    { label: 'Nama Lengkap', ok: Boolean(student.name?.trim()) },
    { label: 'NIS', ok: Boolean(student.rollNumber?.trim()) },
    { label: 'NISN', ok: Boolean(student.nisn?.trim()) },
    { label: 'Kelas', ok: Boolean(student.className?.trim()) },
    { label: 'Tempat Lahir', ok: Boolean(student.birthPlace?.trim()) },
    { label: 'Tanggal Lahir', ok: Boolean(student.birthDate?.trim()) },
    { label: 'Alamat', ok: Boolean(student.address?.trim()) },
    { label: 'Nama Orang Tua / Wali', ok: Boolean((student.parentName || student.fatherName || student.motherName)?.trim()) },
    { label: 'WhatsApp Orang Tua', ok: Boolean(student.parentContact?.trim()) },
    {
      label: 'Foto / Biometrik Wajah',
      ok: Boolean(student.profilePicture) || (Array.isArray(student.faceDescriptor) && student.faceDescriptor.length === 128),
    },
  ];

  const filledCount = checks.filter((c) => c.ok).length;
  const totalFields = checks.length;
  const missingLabels = checks.filter((c) => !c.ok).map((c) => c.label);

  return {
    filledCount,
    totalFields,
    percentage: Math.round((filledCount / totalFields) * 100),
    missingLabels,
  };
}

export function computeStudentMonthlyStats(
  studentId: string,
  attendance: AttendanceRecord[],
  yearMonth: string
): StudentMonthlyStats {
  const monthRecords = attendance.filter(
    (r) => r.studentId === studentId && r.date.startsWith(yearMonth)
  );

  let presentDays = 0;
  let onTimeDays = 0;
  let lateDays = 0;
  let totalLateMinutes = 0;
  let sickDays = 0;
  let permitDays = 0;
  let absentDays = 0;

  for (const rec of monthRecords) {
    if (rec.status === AttendanceStatus.Present) {
      presentDays++;
      if ((rec.minutesLate || 0) > 0) {
        lateDays++;
        totalLateMinutes += rec.minutesLate || 0;
      } else {
        onTimeDays++;
      }
    } else if (rec.status === AttendanceStatus.Sick) {
      sickDays++;
    } else if (rec.status === AttendanceStatus.Permit) {
      permitDays++;
    } else {
      absentDays++;
    }
  }

  const totalRecordedDays = monthRecords.length;
  const effectiveDays = presentDays + sickDays + permitDays;
  const effectiveRate =
    totalRecordedDays > 0 ? Math.round((effectiveDays / totalRecordedDays) * 100) : 0;

  return {
    totalRecordedDays,
    presentDays,
    onTimeDays,
    lateDays,
    totalLateMinutes,
    sickDays,
    permitDays,
    absentDays,
    effectiveRate,
  };
}

export function buildStudentMonthlyJournal(
  studentId: string,
  attendance: AttendanceRecord[],
  yearMonth: string
): StudentDailyJournalEntry[] {
  const dates = getDaysInYearMonth(yearMonth);
  const recordByDate = new Map<string, AttendanceRecord>();

  for (const rec of attendance) {
    if (rec.studentId === studentId && rec.date.startsWith(yearMonth)) {
      recordByDate.set(rec.date, rec);
    }
  }

  return dates.map((dateStr, idx) => {
    const rec = recordByDate.get(dateStr);
    if (!rec) {
      return {
        date: dateStr,
        dayNumber: idx + 1,
        status: 'Unrecorded',
        minutesLate: 0,
      };
    }

    return {
      date: dateStr,
      dayNumber: idx + 1,
      status: rec.status,
      scanTime: rec.scanTime,
      pulangTime: rec.pulangTime,
      minutesLate: rec.minutesLate || 0,
      method: rec.method,
      note: rec.note,
      attachmentDataUrl: rec.attachmentDataUrl,
      attachmentName: rec.attachmentName,
      recordedBy: rec.recordedBy,
    };
  });
}
