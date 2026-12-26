import { AttendanceRecord, AttendanceStatus, GeneralSettings, LeaveRequest, Student } from '../types';
import { parseTimeToMinutes } from './attendanceRules';

export interface DailyAttendanceRow {
  student: Student;
  status: AttendanceStatus;
  scanTime?: string;
  pulangTime?: string;
  minutesLate?: number;
  method?: AttendanceRecord['method'];
  note?: string;
  attachmentDataUrl?: string;
  attachmentName?: string;
  recordedBy?: string;
}

export interface DailyClassSummary {
  total: number;
  present: number;
  onTime: number;
  late: number;
  sick: number;
  permit: number;
  absent: number;
  checkedOut: number;
  attendanceRate: number;
  effectiveRate: number;
}

export interface ClassBreakdownItem {
  className: string;
  teacherName: string;
  total: number;
  present: number;
  late: number;
  excused: number;
  absent: number;
  rate: number;
}

export interface MonthlyStudentRow {
  student: Student;
  presentDays: number;
  onTimeDays: number;
  lateDays: number;
  totalLateMinutes: number;
  sickDays: number;
  permitDays: number;
  absentDays: number;
  recordedDays: number;
  effectiveRate: number;
}

export interface MonthlyDailySeriesPoint {
  date: string;
  day: number;
  onTime: number;
  late: number;
  sick: number;
  permit: number;
  absent: number;
  hasActivity: boolean;
}

export interface YearlyMonthBarPoint {
  monthIndex: number;
  monthKey: string;
  monthLabel: string;
  shortLabel: string;
  present: number;
  late: number;
  sick: number;
  permit: number;
  absent: number;
  activeDays: number;
  attendanceRate: number;
}

export const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatLateDuration(minutes?: number): string {
  if (!minutes || minutes <= 0) return 'Tepat Waktu';
  if (minutes < 60) return `Terlambat ${minutes} menit`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `Terlambat ${hours} jam ${rem} menit` : `Terlambat ${hours} jam`;
}

export function expandDateRange(startDate: string, endDate?: string): string[] {
  const cleanStart = startDate.trim();
  const cleanEnd = (endDate || startDate).trim();
  if (!cleanStart) return [];
  const start = new Date(`${cleanStart}T00:00:00`);
  const end = new Date(`${cleanEnd}T00:00:00`);
  if (isNaN(start.getTime())) return [];
  if (isNaN(end.getTime()) || end < start) return [cleanStart];

  const dates: string[] = [];
  const cursor = new Date(start);
  let safety = 0;
  while (cursor <= end && safety < 62) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    dates.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
    safety++;
  }
  return dates;
}

export function getDaysInYearMonth(yearMonth: string): string[] {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return [];
  }
  const daysCount = new Date(year, month, 0).getDate();
  const list: string[] = [];
  for (let day = 1; day <= daysCount; day++) {
    list.push(`${yStr}-${mStr.padStart(2, '0')}-${String(day).padStart(2, '0')}`);
  }
  return list;
}

export function computeDailyClassSummary(
  rows: DailyAttendanceRow[],
  generalSettings?: GeneralSettings
): DailyClassSummary {
  const ts = generalSettings?.timeSettings;
  const startAttendance = parseTimeToMinutes(ts?.startAttendance || '06:30', 390);
  const onTimeEnd = parseTimeToMinutes(ts?.onTimeEnd || '07:15', 435);
  const lateEndLimit = parseTimeToMinutes(ts?.lateEndLimit || '09:00', 540);

  const total = rows.length;
  let present = 0;
  let onTime = 0;
  let late = 0;
  let sick = 0;
  let permit = 0;
  let absent = 0;
  let checkedOut = 0;

  for (const row of rows) {
    if (row.status === AttendanceStatus.Present) {
      present++;
      if (row.pulangTime) checkedOut++;

      if (typeof row.minutesLate === 'number') {
        if (row.minutesLate > 0) late++;
        else onTime++;
      } else if (row.scanTime) {
        const d = new Date(row.scanTime);
        const m = d.getHours() * 60 + d.getMinutes();
        if (m >= startAttendance && m <= onTimeEnd) onTime++;
        else if (m > onTimeEnd && m <= lateEndLimit) late++;
        else onTime++;
      } else {
        onTime++;
      }
    } else if (row.status === AttendanceStatus.Sick) {
      sick++;
    } else if (row.status === AttendanceStatus.Permit) {
      permit++;
    } else {
      absent++;
    }
  }

  const attendanceRate = total > 0 ? Math.round((present / total) * 100) : 0;
  const effectiveRate = total > 0 ? Math.round(((present + sick + permit) / total) * 100) : 0;

  return {
    total,
    present,
    onTime,
    late,
    sick,
    permit,
    absent,
    checkedOut,
    attendanceRate,
    effectiveRate,
  };
}

export function resolveClassTeacherName(
  className: string,
  generalSettings?: GeneralSettings
): string {
  if (!generalSettings) return 'Belum Ditentukan';
  const teachers = [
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
  ];

  const matchedByClass = teachers.find(
    (t) => t?.name && t.className && t.className.trim().toLowerCase() === className.trim().toLowerCase()
  );
  if (matchedByClass?.name) return matchedByClass.name;

  const gradeMatch = className.match(/^(\d+)/);
  if (gradeMatch) {
    const gradeIdx = parseInt(gradeMatch[1], 10) - 1;
    if (gradeIdx >= 0 && gradeIdx < teachers.length && teachers[gradeIdx]?.name) {
      return teachers[gradeIdx]!.name;
    }
  }

  return 'Wali Kelas';
}

export function computeClassBreakdown(
  students: Student[],
  attendance: AttendanceRecord[],
  date: string,
  generalSettings?: GeneralSettings
): ClassBreakdownItem[] {
  const groups = new Map<string, Student[]>();
  for (const s of students) {
    const key = (s.className || 'Tanpa Kelas').trim() || 'Tanpa Kelas';
    const arr = groups.get(key) || [];
    arr.push(s);
    groups.set(key, arr);
  }

  const recordMap = new Map<string, AttendanceRecord>();
  for (const rec of attendance) {
    if (rec.date === date) {
      recordMap.set(rec.studentId, rec);
    }
  }

  const result: ClassBreakdownItem[] = [];
  const sortedClasses = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b, 'id'));

  for (const cls of sortedClasses) {
    const list = groups.get(cls) || [];
    let present = 0;
    let late = 0;
    let excused = 0;
    let absent = 0;

    for (const st of list) {
      const rec = recordMap.get(st.id);
      if (!rec || rec.status === AttendanceStatus.Absent) {
        absent++;
      } else if (rec.status === AttendanceStatus.Present) {
        present++;
        if ((rec.minutesLate || 0) > 0) late++;
      } else {
        excused++;
      }
    }

    const total = list.length;
    const rate = total > 0 ? Math.round(((present + excused) / total) * 100) : 0;

    result.push({
      className: cls,
      teacherName: resolveClassTeacherName(cls, generalSettings),
      total,
      present,
      late,
      excused,
      absent,
      rate,
    });
  }

  return result;
}

export function computeMonthlyStudentMatrix(
  students: Student[],
  attendance: AttendanceRecord[],
  yearMonth: string,
  classFilter: string = 'all'
): MonthlyStudentRow[] {
  const filteredStudents = students
    .filter((s) => classFilter === 'all' || (s.className || 'Tanpa Kelas') === classFilter)
    .sort((a, b) => a.name.localeCompare(b.name, 'id'));

  const monthRecords = attendance.filter((a) => a.date.startsWith(yearMonth));
  const activeDatesInMonth = Array.from(new Set(monthRecords.map((r) => r.date))).sort();

  return filteredStudents.map((student) => {
    const studentMonthRecords = monthRecords.filter((r) => r.studentId === student.id);
    let presentDays = 0;
    let onTimeDays = 0;
    let lateDays = 0;
    let totalLateMinutes = 0;
    let sickDays = 0;
    let permitDays = 0;
    let explicitAbsentDays = 0;

    for (const rec of studentMonthRecords) {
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
        explicitAbsentDays++;
      }
    }

    const totalSchoolDays = Math.max(activeDatesInMonth.length, studentMonthRecords.length);
    const unaccountedDays = Math.max(
      0,
      activeDatesInMonth.filter((d) => !studentMonthRecords.some((r) => r.date === d)).length
    );
    const absentDays = explicitAbsentDays + unaccountedDays;

    const effectiveRate =
      totalSchoolDays > 0
        ? Math.round(((presentDays + sickDays + permitDays) / totalSchoolDays) * 100)
        : 0;

    return {
      student,
      presentDays,
      onTimeDays,
      lateDays,
      totalLateMinutes,
      sickDays,
      permitDays,
      absentDays,
      recordedDays: totalSchoolDays,
      effectiveRate,
    };
  });
}

export function computeMonthlyDailySeries(
  students: Student[],
  attendance: AttendanceRecord[],
  yearMonth: string,
  classFilter: string = 'all'
): MonthlyDailySeriesPoint[] {
  const targetStudents = students.filter(
    (s) => classFilter === 'all' || (s.className || 'Tanpa Kelas') === classFilter
  );
  const targetIds = new Set(targetStudents.map((s) => s.id));
  const dates = getDaysInYearMonth(yearMonth);

  return dates.map((dateStr, idx) => {
    const dayRecords = attendance.filter((r) => r.date === dateStr && targetIds.has(r.studentId));
    if (dayRecords.length === 0) {
      return {
        date: dateStr,
        day: idx + 1,
        onTime: 0,
        late: 0,
        sick: 0,
        permit: 0,
        absent: 0,
        hasActivity: false,
      };
    }

    let onTime = 0;
    let late = 0;
    let sick = 0;
    let permit = 0;
    let explicitAbsent = 0;

    for (const rec of dayRecords) {
      if (rec.status === AttendanceStatus.Present) {
        if ((rec.minutesLate || 0) > 0) late++;
        else onTime++;
      } else if (rec.status === AttendanceStatus.Sick) {
        sick++;
      } else if (rec.status === AttendanceStatus.Permit) {
        permit++;
      } else {
        explicitAbsent++;
      }
    }

    const accounted = onTime + late + sick + permit + explicitAbsent;
    const implicitAbsent = Math.max(0, targetStudents.length - accounted);

    return {
      date: dateStr,
      day: idx + 1,
      onTime,
      late,
      sick,
      permit,
      absent: explicitAbsent + implicitAbsent,
      hasActivity: true,
    };
  });
}

export function computeYearlyMonthlyBars(
  students: Student[],
  attendance: AttendanceRecord[],
  year: number,
  classFilter: string = 'all'
): YearlyMonthBarPoint[] {
  const targetStudents = students.filter(
    (s) => classFilter === 'all' || (s.className || 'Tanpa Kelas') === classFilter
  );
  const targetIds = new Set(targetStudents.map((s) => s.id));

  return INDONESIAN_MONTHS.map((label, monthIdx) => {
    const monthKey = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    const recs = attendance.filter((r) => r.date.startsWith(monthKey) && targetIds.has(r.studentId));
    const activeDates = new Set(recs.map((r) => r.date));

    let present = 0;
    let late = 0;
    let sick = 0;
    let permit = 0;
    let absent = 0;

    for (const rec of recs) {
      if (rec.status === AttendanceStatus.Present) {
        present++;
        if ((rec.minutesLate || 0) > 0) late++;
      } else if (rec.status === AttendanceStatus.Sick) {
        sick++;
      } else if (rec.status === AttendanceStatus.Permit) {
        permit++;
      } else {
        absent++;
      }
    }

    const expectedTotal = targetStudents.length * activeDates.size;
    const missingAsAbsent = Math.max(0, expectedTotal - recs.length);
    const totalAbsent = absent + missingAsAbsent;
    const attendanceRate =
      expectedTotal > 0 ? Math.round(((present + sick + permit) / expectedTotal) * 100) : 0;

    return {
      monthIndex: monthIdx,
      monthKey,
      monthLabel: label,
      shortLabel: INDONESIAN_MONTHS_SHORT[monthIdx],
      present,
      late,
      sick,
      permit,
      absent: totalAbsent,
      activeDays: activeDates.size,
      attendanceRate,
    };
  });
}

export function countPendingLeaveRequests(
  leaveRequests: LeaveRequest[],
  students: Student[],
  classFilter: string = 'all'
): LeaveRequest[] {
  const allowedIds = new Set(
    students
      .filter((s) => classFilter === 'all' || (s.className || 'Tanpa Kelas') === classFilter)
      .map((s) => s.id)
  );
  return leaveRequests
    .filter((lr) => lr.status === 'Pending' && allowedIds.has(lr.studentId))
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
}
