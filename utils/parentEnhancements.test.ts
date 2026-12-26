import test from 'node:test';
import assert from 'node:assert/strict';
import { AttendanceStatus } from '../types';
import { hashPassword, isHashedPassword, verifyPassword } from './passwordHash';
import {
  buildTeacherWhatsappSummaryText,
  buildTeacherWhatsappSummaryUrl,
  computeAttendanceStreakAndRisk,
} from './parentPortalHelpers';
import {
  FIREBASE_LIMITS,
  buildAttendanceDocId,
  sanitizeAttendancePayload,
  sanitizeFirestoreId,
  sanitizeLeavePayload,
  sanitizeMessagePayload,
  sanitizeParentUserPayload,
  sanitizeStudentPayload,
} from './firebaseSync';

test('hashPassword produces salted PBKDF2 hashes and verifyPassword checks them accurately', async () => {
  const hashA = await hashPassword('Rahasia123');
  const hashB = await hashPassword('Rahasia123');

  assert.equal(isHashedPassword(hashA), true);
  assert.notEqual(hashA, hashB, 'Different salts must yield distinct hashes');

  const ok = await verifyPassword('Rahasia123', hashA);
  assert.deepEqual(ok, { valid: true, needsRehash: false });

  const bad = await verifyPassword('Salah123', hashA);
  assert.deepEqual(bad, { valid: false, needsRehash: false });

  const legacy = await verifyPassword('oldpass', 'oldpass');
  assert.deepEqual(legacy, { valid: true, needsRehash: true });
});

test('computeAttendanceStreakAndRisk computes streaks and risk tiers cleanly', () => {
  const empty = computeAttendanceStreakAndRisk('s1', [], '2026-12', 90);
  assert.equal(empty.riskLevel, 'aman');
  assert.equal(empty.badgeLabel, 'Belum Tercatat');

  const amanRecords = [
    { studentId: 's1', date: '2026-12-01', status: AttendanceStatus.Present, method: 'FACE' as const, minutesLate: 0 },
    { studentId: 's1', date: '2026-12-02', status: AttendanceStatus.Present, method: 'FACE' as const, minutesLate: 0 },
    { studentId: 's1', date: '2026-12-03', status: AttendanceStatus.Present, method: 'QR' as const, minutesLate: 5 },
  ];
  const aman = computeAttendanceStreakAndRisk('s1', amanRecords, '2026-12', 90);
  assert.equal(aman.riskLevel, 'aman');
  assert.equal(aman.presentStreak, 3);
  assert.equal(aman.onTimeStreak, 0);
  assert.equal(aman.monthlyRate, 100);

  const risikoRecords = [
    { studentId: 's1', date: '2026-12-01', status: AttendanceStatus.Absent, method: 'MANUAL' as const },
    { studentId: 's1', date: '2026-12-02', status: AttendanceStatus.Absent, method: 'MANUAL' as const },
    { studentId: 's1', date: '2026-12-03', status: AttendanceStatus.Absent, method: 'MANUAL' as const },
    { studentId: 's1', date: '2026-12-04', status: AttendanceStatus.Present, method: 'QR' as const, minutesLate: 0 },
  ];
  const risiko = computeAttendanceStreakAndRisk('s1', risikoRecords, '2026-12', 90);
  assert.equal(risiko.riskLevel, 'risiko');
  assert.equal(risiko.badgeLabel, 'Peringatan Dini');
  assert.equal(risiko.alphaCount, 3);
  assert.equal(risiko.presentStreak, 1);
});

test('buildTeacherWhatsappSummaryText and Url format Indonesian WhatsApp links safely', () => {
  const text = buildTeacherWhatsappSummaryText({
    schoolName: 'SD Negeri 4 Kronggen',
    parentName: 'Ibu Sulastri',
    student: { id: 's1', name: 'Bintang Pratama', rollNumber: '1001', className: '4A' },
    monthLabel: 'Desember',
    year: 2026,
    presentDays: 18,
    onTimeDays: 16,
    lateDays: 2,
    sickDays: 1,
    permitDays: 0,
    absentDays: 0,
    effectiveRate: 95,
    presentStreak: 6,
    homeroomTeacher: 'Ahmad Hidayat, S.Pd',
  });
  assert.match(text, /Bintang Pratama/);
  assert.match(text, /95%/);

  const url = buildTeacherWhatsappSummaryUrl('0812-3456-0004', text);
  assert.ok(url);
  assert.ok(url.startsWith('https://wa.me/6281234560004?text='));
  assert.equal(buildTeacherWhatsappSummaryUrl('', text), null);
});

test('firestore payload sanitizers enforce blueprint length caps and safe IDs', () => {
  const longId = sanitizeFirestoreId('abc/../../def?ghi ' + 'x'.repeat(200));
  assert.ok(longId.length <= FIREBASE_LIMITS.id);
  assert.match(longId, /^[a-zA-Z0-9_-]+$/);

  const parentPayload = sanitizeParentUserPayload({
    uid: 'user-1',
    displayName: 'A'.repeat(200),
    schoolCode: 'sdn4kro!!',
    relation: 'Ibu',
  });
  assert.equal((parentPayload.displayName as string).length, FIREBASE_LIMITS.displayName);
  assert.equal(parentPayload.schoolCode, 'SDN4KRO');
  assert.equal(parentPayload.relation, 'Ibu');

  const studentPayload = sanitizeStudentPayload('user-1', {
    id: 'std-1',
    name: 'B'.repeat(200),
    rollNumber: '1001',
    className: '1A',
    profilePicture: 'data:image/png;base64,AAA',
  });
  assert.equal((studentPayload.name as string).length, FIREBASE_LIMITS.studentName);
  assert.equal('profilePicture' in studentPayload, false);

  const attPayload = sanitizeAttendancePayload('user-1', {
    studentId: 'std-1',
    date: '2026-12-21',
    status: AttendanceStatus.Present,
    method: 'FACE',
    minutesLate: 9999,
    attachmentDataUrl: 'data:image/png;base64,AAA',
  });
  assert.equal(attPayload.minutesLate, 1440);
  assert.equal('attachmentDataUrl' in attPayload, false);
  assert.equal(buildAttendanceDocId('std-1', '2026-12-21'), 'std-1_2026-12-21');

  const leavePayload = sanitizeLeavePayload('user-1', {
    id: 'lr-1',
    studentId: 'std-1',
    date: '2026-12-21',
    type: 'Sick',
    reason: 'R'.repeat(2000),
    submittedBy: 'Ibu',
    submittedAt: new Date().toISOString(),
    status: 'Pending',
  });
  assert.equal((leavePayload.reason as string).length, FIREBASE_LIMITS.reason);

  const msgPayload = sanitizeMessagePayload('user-1', {
    id: 'msg-1',
    studentId: 'std-1',
    date: '2026-12-21',
    senderRole: 'Parent',
    senderName: 'Ibu',
    message: 'M'.repeat(2500),
    recipient: 'teacher',
    createdAt: new Date().toISOString(),
    read: true,
  });
  assert.equal((msgPayload.message as string).length, FIREBASE_LIMITS.message);
});
