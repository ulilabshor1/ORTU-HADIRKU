import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateScanAttendance,
  formatWhatsappPhoneNumber,
  isEarlyDepartureTime,
  parseTimeToMinutes,
} from './attendanceRules';
import { AttendanceStatus, Student } from '../types';

const sampleStudentClass4: Student = {
  id: 'std-1',
  name: 'Budi Santoso',
  rollNumber: '1001',
  className: '4A',
};

const sampleStudentClass1: Student = {
  id: 'std-2',
  name: 'Siti Aminah',
  rollNumber: '1002',
  className: '1B',
};

test('parseTimeToMinutes parses valid HH:mm and falls back safely', () => {
  assert.equal(parseTimeToMinutes('07:15', 400), 435);
  assert.equal(parseTimeToMinutes('00:00', 400), 0);
  assert.equal(parseTimeToMinutes('25:99', 400), 400);
  assert.equal(parseTimeToMinutes(undefined, 400), 400);
});

test('formatWhatsappPhoneNumber normalizes Indonesian phone numbers', () => {
  assert.equal(formatWhatsappPhoneNumber('0812-3456-7890'), '6281234567890');
  assert.equal(formatWhatsappPhoneNumber('+62 812 3456 7890'), '6281234567890');
  assert.equal(formatWhatsappPhoneNumber('81234567890'), '6281234567890');
});

test('evaluateScanAttendance records on-time check-in and late check-in accurately', () => {
  const onTimeNow = new Date('2026-12-17T07:05:00');
  const resOnTime = evaluateScanAttendance({
    student: sampleStudentClass4,
    date: '2026-12-17',
    method: 'QR',
    now: onTimeNow,
  });
  assert.equal(resOnTime.kind, 'checkin');
  if (resOnTime.kind === 'checkin') {
    assert.equal(resOnTime.minutesLate, 0);
    assert.equal(resOnTime.record.status, AttendanceStatus.Present);
    assert.equal(resOnTime.record.method, 'QR');
  }

  const lateNow = new Date('2026-12-17T07:35:00');
  const resLate = evaluateScanAttendance({
    student: sampleStudentClass4,
    date: '2026-12-17',
    method: 'FACE',
    now: lateNow,
  });
  assert.equal(resLate.kind, 'checkin');
  if (resLate.kind === 'checkin') {
    assert.equal(resLate.minutesLate, 20);
  }
});

test('evaluateScanAttendance rejects check-in before opening or after cutoff', () => {
  const tooEarly = evaluateScanAttendance({
    student: sampleStudentClass4,
    date: '2026-12-17',
    method: 'QR',
    now: new Date('2026-12-17T05:50:00'),
  });
  assert.equal(tooEarly.kind, 'error');

  const tooLate = evaluateScanAttendance({
    student: sampleStudentClass4,
    date: '2026-12-17',
    method: 'QR',
    now: new Date('2026-12-17T09:30:00'),
  });
  assert.equal(tooLate.kind, 'error');
});

test('evaluateScanAttendance handles check-out and class 1-2 vs 3-6 early departure rules', () => {
  const existingRecord = {
    studentId: sampleStudentClass1.id,
    date: '2026-12-17',
    status: AttendanceStatus.Present,
    method: 'QR' as const,
    scanTime: new Date('2026-12-17T07:00:00').toISOString(),
    minutesLate: 0,
  };

  // Class 1 at 11:00 -> on-time departure (>= 10:45)
  const class1Normal = evaluateScanAttendance({
    student: sampleStudentClass1,
    existingRecord,
    date: '2026-12-17',
    method: 'QR',
    now: new Date('2026-12-17T11:00:00'),
  });
  assert.equal(class1Normal.kind, 'checkout');
  if (class1Normal.kind === 'checkout') {
    assert.equal(class1Normal.isEarly, false);
  }

  // Class 4 at 11:00 -> early departure (< 12:10)
  const class4Early = evaluateScanAttendance({
    student: sampleStudentClass4,
    existingRecord: { ...existingRecord, studentId: sampleStudentClass4.id },
    date: '2026-12-17',
    method: 'QR',
    now: new Date('2026-12-17T11:00:00'),
  });
  assert.equal(class4Early.kind, 'checkout');
  if (class4Early.kind === 'checkout') {
    assert.equal(class4Early.isEarly, true);
  }

  assert.equal(isEarlyDepartureTime('4A', new Date('2026-12-17T12:15:00').toISOString()), false);
});
