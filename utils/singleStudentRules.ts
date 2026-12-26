import { AttendanceRecord, LeaveRequest, RegisteredAccount, Student, TeacherParentMessage } from '../types';

export const SINGLE_STUDENT_MIGRATION_KEY = 'hadirku_single_student_v7';

export function isSeedStudentId(id?: string): boolean {
  return typeof id === 'string' && id.startsWith('std-seed-');
}

export function isSeedLeaveRequestId(id?: string): boolean {
  return typeof id === 'string' && id.startsWith('lr-seed-');
}

export function isSeedMessageId(id?: string): boolean {
  return typeof id === 'string' && id.startsWith('msg-seed-');
}

export function canRegisterSingleStudent(students: Student[]): {
  allowed: boolean;
  existingStudent?: Student;
  message?: string;
} {
  if (students.length === 0) {
    return { allowed: true };
  }
  const existingStudent = students[0];
  return {
    allowed: false,
    existingStudent,
    message: `Aplikasi ini hanya berlaku untuk 1 pengguna siswa (${existingStudent.name} · NIS ${existingStudent.rollNumber}). Hapus data siswa terlebih dahulu jika ingin mengganti ke siswa baru.`,
  };
}

export interface SingleStudentSanitizeInput {
  students: Student[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  messages: TeacherParentMessage[];
  activeStudentId?: string;
  activeNis?: string;
}

export interface SingleStudentSanitizeResult {
  students: Student[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  messages: TeacherParentMessage[];
  keptStudent?: Student;
  changed: boolean;
}

export function sanitizeToSingleStudentState(
  input: SingleStudentSanitizeInput
): SingleStudentSanitizeResult {
  const realStudents = input.students.filter((s) => !isSeedStudentId(s.id));

  let keptStudent: Student | undefined;
  if (realStudents.length === 1) {
    keptStudent = realStudents[0];
  } else if (realStudents.length > 1) {
    if (input.activeStudentId && !isSeedStudentId(input.activeStudentId)) {
      keptStudent = realStudents.find((s) => s.id === input.activeStudentId);
    }
    if (!keptStudent && input.activeNis) {
      const targetNis = input.activeNis.toLowerCase();
      keptStudent = realStudents.find((s) => s.rollNumber.toLowerCase() === targetNis);
    }
    if (!keptStudent) {
      keptStudent = realStudents[0];
    }
  }

  const nextStudents = keptStudent ? [keptStudent] : [];
  const keptId = keptStudent?.id;

  const nextAttendance = keptId
    ? input.attendance.filter((a) => !isSeedStudentId(a.studentId) && a.studentId === keptId)
    : [];
  const nextLeaveRequests = keptId
    ? input.leaveRequests.filter(
        (lr) => !isSeedLeaveRequestId(lr.id) && !isSeedStudentId(lr.studentId) && lr.studentId === keptId
      )
    : [];
  const nextMessages = keptId
    ? input.messages.filter(
        (m) => !isSeedMessageId(m.id) && !isSeedStudentId(m.studentId) && m.studentId === keptId
      )
    : [];

  const changed =
    nextStudents.length !== input.students.length ||
    nextAttendance.length !== input.attendance.length ||
    nextLeaveRequests.length !== input.leaveRequests.length ||
    nextMessages.length !== input.messages.length;

  return {
    students: nextStudents,
    attendance: nextAttendance,
    leaveRequests: nextLeaveRequests,
    messages: nextMessages,
    keptStudent,
    changed,
  };
}

export function filterSeedRegisteredUsers(
  users: RegisteredAccount[],
  keptStudentId?: string
): RegisteredAccount[] {
  const nonSeedStudents = users.filter(
    (u) => u.role === 'student' && !isSeedStudentId(u.studentId)
  );
  if (nonSeedStudents.length === 0) return [];
  if (keptStudentId) {
    const matched = nonSeedStudents.find((u) => u.studentId === keptStudentId);
    return matched ? [matched] : [];
  }
  return [nonSeedStudents[0]];
}

export function runSingleStudentLocalStorageMigration(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const ls = window.localStorage;
  if (ls.getItem(SINGLE_STUDENT_MIGRATION_KEY) === 'true') return;

  const readArray = <T,>(key: string): T[] => {
    try {
      const raw = ls.getItem(key);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  let activeStudentId: string | undefined;
  let activeNis: string | undefined;
  try {
    const rawProfile = ls.getItem('hadirku_student_profile_v6');
    if (rawProfile) {
      const parsed = JSON.parse(rawProfile) as { studentId?: string; nis?: string };
      activeStudentId = parsed.studentId;
      activeNis = parsed.nis;
    }
  } catch {
    activeStudentId = undefined;
    activeNis = undefined;
  }

  const students = readArray<Student>('hadirku_students_v3');
  const attendance = readArray<AttendanceRecord>('hadirku_attendance_v3');
  const leaveRequests = readArray<LeaveRequest>('hadirku_leave_requests_v4');
  const messages = readArray<TeacherParentMessage>('hadirku_teacher_parent_msgs_v4');
  const users = readArray<RegisteredAccount>('hadirku_users_v5');

  const cleaned = sanitizeToSingleStudentState({
    students,
    attendance,
    leaveRequests,
    messages,
    activeStudentId,
    activeNis,
  });

  const cleanedUsers = filterSeedRegisteredUsers(users, cleaned.keptStudent?.id);

  ls.setItem('hadirku_students_v3', JSON.stringify(cleaned.students));
  ls.setItem('hadirku_deleted_students_v3', JSON.stringify([]));
  ls.setItem('hadirku_attendance_v3', JSON.stringify(cleaned.attendance));
  ls.setItem('hadirku_leave_requests_v4', JSON.stringify(cleaned.leaveRequests));
  ls.setItem('hadirku_teacher_parent_msgs_v4', JSON.stringify(cleaned.messages));
  ls.setItem('hadirku_users_v5', JSON.stringify(cleanedUsers));

  if (!cleaned.keptStudent || (activeStudentId && activeStudentId !== cleaned.keptStudent.id)) {
    ls.removeItem('hadirku_student_auth_v6');
    ls.removeItem('hadirku_student_profile_v6');
  }

  ls.removeItem('hadirku_seeded_v4');
  ls.setItem(SINGLE_STUDENT_MIGRATION_KEY, 'true');
}
