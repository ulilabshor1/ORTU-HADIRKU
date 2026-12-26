import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudentMonthlyJournal,
  computeStudentBiodataCompleteness,
  computeStudentMonthlyStats,
} from './studentPortalHelpers';
import { AttendanceRecord, AttendanceStatus, Student } from '../types';

const sampleStudent: Student = {
  id: 'std-1',
  name: 'Ahmad Fauzi',
  rollNumber: '1001',
  nisn: '0184521001',
  className: '1A',
  birthPlace: 'Grobogan',
  birthDate: '2019-04-12',
  address: 'Desa Kronggen RT 02',
  parentName: 'Bapak Hendra',
  parentContact: '6281234561001',
};

test('computeStudentBiodataCompleteness calculates filled fields and missing labels', () => {
  const partial = computeStudentBiodataCompleteness(sampleStudent);
  assert.equal(partial.filledCount, 9);
  assert.equal(partial.totalFields, 10);
  assert.equal(partial.percentage, 90);
  assert.deepEqual(partial.missingLabels, ['Foto / Biometrik Wajah']);

  const full = computeStudentBiodataCompleteness({
    ...sampleStudent,
    profilePicture: 'data:image/png;base64,abc',
  });
  assert.equal(full.percentage, 100);
  assert.equal(full.missingLabels.length, 0);
});

test('computeStudentMonthlyStats accurately tallies onTime, late minutes, sick, permit, and alpha', () => {
  const records: AttendanceRecord[] = [
    { studentId: 'std-1', date: '2026-12-01', status: AttendanceStatus.Present, method: 'FACE', minutesLate: 0 },
    { studentId: 'std-1', date: '2026-12-02', status: AttendanceStatus.Present, method: 'FACE', minutesLate: 15 },
    { studentId: 'std-1', date: '2026-12-03', status: AttendanceStatus.Sick, method: 'MANUAL' },
    { studentId: 'std-1', date: '2026-12-04', status: AttendanceStatus.Permit, method: 'MANUAL' },
    { studentId: 'std-1', date: '2026-12-05', status: AttendanceStatus.Absent, method: 'MANUAL' },
    { studentId: 'std-2', date: '2026-12-01', status: AttendanceStatus.Present, method: 'FACE', minutesLate: 0 },
  ];

  const stats = computeStudentMonthlyStats('std-1', records, '2026-12');
  assert.equal(stats.totalRecordedDays, 5);
  assert.equal(stats.presentDays, 2);
  assert.equal(stats.onTimeDays, 1);
  assert.equal(stats.lateDays, 1);
  assert.equal(stats.totalLateMinutes, 15);
  assert.equal(stats.sickDays, 1);
  assert.equal(stats.permitDays, 1);
  assert.equal(stats.absentDays, 1);
  assert.equal(stats.effectiveRate, 80);
});

test('buildStudentMonthlyJournal builds complete day entries for selected month in year', () => {
  const records: AttendanceRecord[] = [
    {
      studentId: 'std-1',
      date: '2026-02-10',
      status: AttendanceStatus.Present,
      method: 'FACE',
      scanTime: '2026-02-10T06:55:00',
      pulangTime: '2026-02-10T10:50:00',
      minutesLate: 0,
    },
    {
      studentId: 'std-1',
      date: '2026-02-11',
      status: AttendanceStatus.Sick,
      method: 'MANUAL',
      note: 'Surat Dokter Demam',
      attachmentName: 'surat_dokter.jpg',
    },
  ];

  const journal = buildStudentMonthlyJournal('std-1', records, '2026-02');
  assert.equal(journal.length, 28);
  assert.equal(journal[9].status, AttendanceStatus.Present);
  assert.equal(journal[9].pulangTime, '2026-02-10T10:50:00');
  assert.equal(journal[10].status, AttendanceStatus.Sick);
  assert.equal(journal[10].attachmentName, 'surat_dokter.jpg');
  assert.equal(journal[0].status, 'Unrecorded');
});
