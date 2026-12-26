import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeClassBreakdown,
  computeDailyClassSummary,
  computeMonthlyDailySeries,
  computeMonthlyStudentMatrix,
  computeYearlyMonthlyBars,
  countPendingLeaveRequests,
  expandDateRange,
  formatLateDuration,
  resolveClassTeacherName,
} from './reportAnalytics';
import { AttendanceRecord, AttendanceStatus, GeneralSettings, LeaveRequest, Student } from '../types';

const mockStudents: Student[] = [
  { id: 's1', name: 'Andi Pratama', rollNumber: '1001', className: '1A' },
  { id: 's2', name: 'Bunga Lestari', rollNumber: '1002', className: '1A' },
  { id: 's3', name: 'Cahyo Nugroho', rollNumber: '1003', className: '4A' },
  { id: 's4', name: 'Dewi Kartika', rollNumber: '1004', className: '4A' },
];

const mockSettings: GeneralSettings = {
  schoolName: 'SD Negeri 4 Kronggen',
  shortName: 'Digital',
  tagline: 'Towards Literate School - Go Green-School',
  teacher1: { name: 'Ibu Sri Wahyuni, S.Pd', nip: '19840101', className: '1A' },
  teacher4: { name: 'Bapak Ahmad Hidayat, S.Pd', nip: '19820512', className: '4A' },
};

test('formatLateDuration formats on-time, minutes, and hours clearly', () => {
  assert.equal(formatLateDuration(0), 'Tepat Waktu');
  assert.equal(formatLateDuration(undefined), 'Tepat Waktu');
  assert.equal(formatLateDuration(12), 'Terlambat 12 menit');
  assert.equal(formatLateDuration(75), 'Terlambat 1 jam 15 menit');
  assert.equal(formatLateDuration(60), 'Terlambat 1 jam');
});

test('expandDateRange generates inclusive YYYY-MM-DD days for multi-day leave', () => {
  assert.deepEqual(expandDateRange('2026-05-10', '2026-05-12'), [
    '2026-05-10',
    '2026-05-11',
    '2026-05-12',
  ]);
  assert.deepEqual(expandDateRange('2026-05-10'), ['2026-05-10']);
});

test('computeDailyClassSummary aggregates status and effective rates accurately', () => {
  const rows = [
    { student: mockStudents[0], status: AttendanceStatus.Present, minutesLate: 0, pulangTime: '2026-12-18T11:00:00Z' },
    { student: mockStudents[1], status: AttendanceStatus.Present, minutesLate: 15 },
    { student: mockStudents[2], status: AttendanceStatus.Sick },
    { student: mockStudents[3], status: AttendanceStatus.Absent },
  ];

  const summary = computeDailyClassSummary(rows, mockSettings);
  assert.equal(summary.total, 4);
  assert.equal(summary.present, 2);
  assert.equal(summary.onTime, 1);
  assert.equal(summary.late, 1);
  assert.equal(summary.sick, 1);
  assert.equal(summary.permit, 0);
  assert.equal(summary.absent, 1);
  assert.equal(summary.checkedOut, 1);
  assert.equal(summary.attendanceRate, 50);
  assert.equal(summary.effectiveRate, 75);
});

test('resolveClassTeacherName matches configured class teacher first then grade fallback', () => {
  assert.equal(resolveClassTeacherName('1A', mockSettings), 'Ibu Sri Wahyuni, S.Pd');
  assert.equal(resolveClassTeacherName('4A', mockSettings), 'Bapak Ahmad Hidayat, S.Pd');
  assert.equal(resolveClassTeacherName('4B', mockSettings), 'Bapak Ahmad Hidayat, S.Pd');
});

test('computeClassBreakdown groups students by class with teacher names', () => {
  const attendance: AttendanceRecord[] = [
    { studentId: 's1', date: '2026-12-18', status: AttendanceStatus.Present, method: 'QR', minutesLate: 0 },
    { studentId: 's2', date: '2026-12-18', status: AttendanceStatus.Permit, method: 'MANUAL' },
    { studentId: 's3', date: '2026-12-18', status: AttendanceStatus.Present, method: 'FACE', minutesLate: 12 },
  ];

  const breakdown = computeClassBreakdown(mockStudents, attendance, '2026-12-18', mockSettings);
  assert.equal(breakdown.length, 2);
  assert.equal(breakdown[0].className, '1A');
  assert.equal(breakdown[0].present, 1);
  assert.equal(breakdown[0].excused, 1);
  assert.equal(breakdown[0].rate, 100);
  assert.equal(breakdown[1].className, '4A');
  assert.equal(breakdown[1].late, 1);
  assert.equal(breakdown[1].absent, 1);
  assert.equal(breakdown[1].rate, 50);
});

test('computeMonthlyStudentMatrix computes monthly counts across active school days', () => {
  const attendance: AttendanceRecord[] = [
    { studentId: 's1', date: '2026-12-16', status: AttendanceStatus.Present, method: 'QR', minutesLate: 0 },
    { studentId: 's1', date: '2026-12-17', status: AttendanceStatus.Present, method: 'QR', minutesLate: 10 },
    { studentId: 's2', date: '2026-12-16', status: AttendanceStatus.Sick, method: 'MANUAL' },
  ];

  const matrix = computeMonthlyStudentMatrix(mockStudents, attendance, '2026-12', '1A');
  assert.equal(matrix.length, 2);
  const andi = matrix.find((m) => m.student.id === 's1')!;
  assert.equal(andi.presentDays, 2);
  assert.equal(andi.onTimeDays, 1);
  assert.equal(andi.lateDays, 1);
  assert.equal(andi.totalLateMinutes, 10);
  assert.equal(andi.effectiveRate, 100);

  const bunga = matrix.find((m) => m.student.id === 's2')!;
  assert.equal(bunga.sickDays, 1);
  assert.equal(bunga.absentDays, 1);
  assert.equal(bunga.effectiveRate, 50);
});

test('computeMonthlyDailySeries and computeYearlyMonthlyBars build Jan-Dec analytics accurately', () => {
  const attendance: AttendanceRecord[] = [
    { studentId: 's1', date: '2026-03-05', status: AttendanceStatus.Present, method: 'FACE', minutesLate: 0 },
    { studentId: 's2', date: '2026-03-05', status: AttendanceStatus.Present, method: 'FACE', minutesLate: 10 },
    { studentId: 's3', date: '2026-03-05', status: AttendanceStatus.Permit, method: 'MANUAL' },
  ];

  const daily = computeMonthlyDailySeries(mockStudents, attendance, '2026-03', 'all');
  assert.equal(daily.length, 31);
  const march5 = daily[4];
  assert.equal(march5.day, 5);
  assert.equal(march5.onTime, 1);
  assert.equal(march5.late, 1);
  assert.equal(march5.permit, 1);
  assert.equal(march5.absent, 1);

  const yearly = computeYearlyMonthlyBars(mockStudents, attendance, 2026, 'all');
  assert.equal(yearly.length, 12);
  assert.equal(yearly[2].monthLabel, 'Maret');
  assert.equal(yearly[2].present, 2);
  assert.equal(yearly[2].late, 1);
  assert.equal(yearly[2].permit, 1);
  assert.equal(yearly[2].attendanceRate, 75);
});

test('countPendingLeaveRequests filters by status and class', () => {
  const requests: LeaveRequest[] = [
    {
      id: 'lr-1',
      studentId: 's1',
      date: '2026-12-18',
      type: 'Sick',
      reason: 'Demam',
      submittedBy: 'Ibu Andi',
      submittedAt: '2026-12-18T06:15:00Z',
      status: 'Pending',
    },
    {
      id: 'lr-2',
      studentId: 's3',
      date: '2026-12-18',
      type: 'Permit',
      reason: 'Acara keluarga',
      submittedBy: 'Ayah Cahyo',
      submittedAt: '2026-12-18T06:20:00Z',
      status: 'Pending',
    },
    {
      id: 'lr-3',
      studentId: 's2',
      date: '2026-12-17',
      type: 'Sick',
      reason: 'Flu',
      submittedBy: 'Ibu Bunga',
      submittedAt: '2026-12-17T06:00:00Z',
      status: 'Approved',
    },
  ];

  assert.equal(countPendingLeaveRequests(requests, mockStudents, 'all').length, 2);
  assert.equal(countPendingLeaveRequests(requests, mockStudents, '1A').length, 1);
  assert.equal(countPendingLeaveRequests(requests, mockStudents, '4A')[0].id, 'lr-2');
});
