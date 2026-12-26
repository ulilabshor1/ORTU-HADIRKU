import {
  AttendanceRecord,
  LeaveRequest,
  Student,
  TeacherParentMessage,
} from '../types';

export const FIREBASE_LIMITS = {
  id: 128,
  displayName: 100,
  phone: 30,
  schoolCode: 24,
  email: 160,
  studentName: 120,
  rollNumber: 40,
  nisn: 32,
  className: 24,
  note: 500,
  reason: 1000,
  message: 1500,
  clockIso: 40,
  date: 10,
} as const;

export function sanitizeFirestoreId(raw: string, fallbackPrefix = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').replace(/-+/g, '-').slice(0, FIREBASE_LIMITS.id);
  if (cleaned.length >= 1) return cleaned;
  return `${fallbackPrefix}-${Date.now()}`;
}

export function clampString(value: string | undefined | null, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

export function normalizeDateKey(value: string | undefined): string {
  const clean = (value ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  return new Date().toISOString().slice(0, 10);
}

export function sanitizeParentUserPayload(params: {
  uid: string;
  displayName: string;
  phone?: string;
  relation?: 'Ayah' | 'Ibu' | 'Wali';
  schoolCode?: string;
  email?: string | null;
}) {
  const schoolCode =
    (params.schoolCode || 'SDN4KRO')
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, FIREBASE_LIMITS.schoolCode) || 'SDN4KRO';

  const payload: Record<string, unknown> = {
    ownerId: sanitizeFirestoreId(params.uid, 'user'),
    displayName: clampString(params.displayName, FIREBASE_LIMITS.displayName) || 'Orang Tua',
    relation: params.relation === 'Ibu' || params.relation === 'Wali' ? params.relation : 'Ayah',
    schoolCode,
  };
  if (params.phone) payload.phone = clampString(params.phone, FIREBASE_LIMITS.phone);
  if (params.email) payload.email = clampString(params.email, FIREBASE_LIMITS.email);
  return payload;
}

export function sanitizeStudentPayload(uid: string, student: Student) {
  const payload: Record<string, unknown> = {
    ownerId: sanitizeFirestoreId(uid, 'user'),
    name: clampString(student.name, FIREBASE_LIMITS.studentName) || 'Siswa',
    rollNumber: clampString(student.rollNumber, FIREBASE_LIMITS.rollNumber) || '0000',
    className: clampString(student.className || '1A', FIREBASE_LIMITS.className) || '1A',
  };
  if (student.nisn) payload.nisn = clampString(student.nisn, FIREBASE_LIMITS.nisn);
  if (student.gender === 'L' || student.gender === 'P') payload.gender = student.gender;
  if (student.parentName) payload.parentName = clampString(student.parentName, FIREBASE_LIMITS.displayName);
  if (student.parentContact) payload.parentContact = clampString(student.parentContact, FIREBASE_LIMITS.phone);
  return payload;
}

export function buildAttendanceDocId(studentId: string, date: string): string {
  return sanitizeFirestoreId(`${sanitizeFirestoreId(studentId, 'stu')}_${normalizeDateKey(date)}`, 'att');
}

export function sanitizeAttendancePayload(uid: string, record: AttendanceRecord) {
  const minutesLate =
    typeof record.minutesLate === 'number' && Number.isFinite(record.minutesLate)
      ? Math.max(0, Math.min(1440, Math.round(record.minutesLate)))
      : undefined;

  const payload: Record<string, unknown> = {
    ownerId: sanitizeFirestoreId(uid, 'user'),
    studentId: sanitizeFirestoreId(record.studentId, 'stu'),
    date: normalizeDateKey(record.date),
    status: record.status,
    method: record.method,
  };
  if (record.scanTime) payload.scanTime = clampString(record.scanTime, FIREBASE_LIMITS.clockIso);
  if (record.pulangTime) payload.pulangTime = clampString(record.pulangTime, FIREBASE_LIMITS.clockIso);
  if (minutesLate !== undefined) payload.minutesLate = minutesLate;
  if (record.note) payload.note = clampString(record.note, FIREBASE_LIMITS.note);
  if (record.recordedBy) payload.recordedBy = clampString(record.recordedBy, FIREBASE_LIMITS.displayName);
  if (record.parentAcknowledgedAt) {
    payload.parentAcknowledgedAt = clampString(record.parentAcknowledgedAt, FIREBASE_LIMITS.clockIso);
  }
  if (record.parentAcknowledgedBy) {
    payload.parentAcknowledgedBy = clampString(record.parentAcknowledgedBy, FIREBASE_LIMITS.displayName);
  }
  return payload;
}

export function sanitizeLeavePayload(uid: string, leave: LeaveRequest) {
  const payload: Record<string, unknown> = {
    ownerId: sanitizeFirestoreId(uid, 'user'),
    studentId: sanitizeFirestoreId(leave.studentId, 'stu'),
    date: normalizeDateKey(leave.date),
    type: leave.type === 'Sick' ? 'Sick' : 'Permit',
    reason: clampString(leave.reason, FIREBASE_LIMITS.reason) || '-',
    submittedBy: clampString(leave.submittedBy, FIREBASE_LIMITS.displayName) || 'Orang Tua',
    status: leave.status === 'Approved' || leave.status === 'Rejected' ? leave.status : 'Pending',
  };
  if (leave.startDate) payload.startDate = normalizeDateKey(leave.startDate);
  if (leave.endDate) payload.endDate = normalizeDateKey(leave.endDate);
  if (leave.teacherNote) payload.teacherNote = clampString(leave.teacherNote, FIREBASE_LIMITS.note);
  if (leave.reviewedBy) payload.reviewedBy = clampString(leave.reviewedBy, FIREBASE_LIMITS.displayName);
  return payload;
}

export function sanitizeMessagePayload(uid: string, msg: TeacherParentMessage) {
  const payload: Record<string, unknown> = {
    ownerId: sanitizeFirestoreId(uid, 'user'),
    studentId: sanitizeFirestoreId(msg.studentId, 'stu'),
    date: normalizeDateKey(msg.date),
    senderRole: msg.senderRole,
    senderName: clampString(msg.senderName, FIREBASE_LIMITS.displayName) || 'Orang Tua',
    message: clampString(msg.message, FIREBASE_LIMITS.message) || '-',
    read: Boolean(msg.read),
  };
  if (msg.recipient === 'teacher' || msg.recipient === 'student' || msg.recipient === 'all') {
    payload.recipient = msg.recipient;
  }
  return payload;
}
