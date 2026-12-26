import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChildMonthlyCsv,
  countUnreadIncomingMessages,
  describeParentTodayStatus,
  filterMessagesByRole,
  summarizeLeaveRequestsForChild,
  validateChildLinkInput,
} from './parentPortalHelpers';
import { AttendanceStatus, LeaveRequest, Student, TeacherParentMessage } from '../types';

const childA: Student = {
  id: 'std-a',
  name: 'Ahmad Fauzi',
  rollNumber: '1001',
  className: '1A',
};

test('validateChildLinkInput checks required fields and duplicate NIS', () => {
  assert.equal(
    validateChildLinkInput({ name: '', nis: '2001', className: '2A', existingStudents: [childA] }).valid,
    false
  );
  assert.equal(
    validateChildLinkInput({ name: 'Bima', nis: '12', className: '2A', existingStudents: [childA] }).valid,
    false
  );
  assert.equal(
    validateChildLinkInput({ name: 'Bima', nis: '2001', className: '', existingStudents: [childA] }).valid,
    false
  );
  assert.equal(
    validateChildLinkInput({ name: 'Duplikat', nis: '1001', className: '1A', existingStudents: [childA] }).valid,
    false
  );
  assert.equal(
    validateChildLinkInput({ name: 'Nadia Wijaya', nis: '4001', className: '4A', existingStudents: [childA] }).valid,
    true
  );
});

test('filterMessagesByRole and countUnreadIncomingMessages handle multi-role threads accurately', () => {
  const messages: TeacherParentMessage[] = [
    {
      id: 'm1',
      studentId: 'std-a',
      date: '2026-12-20',
      senderRole: 'Teacher',
      senderName: 'Ibu Sri',
      message: 'Sudah hadir.',
      createdAt: '2026-12-20T07:05:00Z',
      read: false,
    },
    {
      id: 'm2',
      studentId: 'std-a',
      date: '2026-12-20',
      senderRole: 'Parent',
      senderName: 'Bapak Hendra',
      message: 'Terima kasih.',
      createdAt: '2026-12-20T07:06:00Z',
      read: false,
    },
    {
      id: 'm3',
      studentId: 'std-b',
      date: '2026-12-20',
      senderRole: 'Operator',
      senderName: 'Admin',
      message: 'Pengumuman libur.',
      createdAt: '2026-12-20T08:00:00Z',
      read: false,
    },
  ];

  const allForA = filterMessagesByRole(messages, 'std-a', 'all');
  assert.equal(allForA.length, 2);
  assert.equal(allForA[0].id, 'm2');

  const onlyTeacher = filterMessagesByRole(messages, 'std-a', 'Teacher');
  assert.equal(onlyTeacher.length, 1);
  assert.equal(onlyTeacher[0].id, 'm1');

  assert.equal(countUnreadIncomingMessages(messages, ['std-a']), 1);
  assert.equal(countUnreadIncomingMessages(messages, ['std-a', 'std-b']), 2);
});

test('summarizeLeaveRequestsForChild counts pending, approved, and rejected requests per child', () => {
  const leaves: LeaveRequest[] = [
    {
      id: 'l1',
      studentId: 'std-a',
      date: '2026-12-10',
      type: 'Sick',
      reason: 'Demam',
      submittedBy: 'Ortu',
      submittedAt: '2026-12-10T06:00:00Z',
      status: 'Approved',
    },
    {
      id: 'l2',
      studentId: 'std-a',
      date: '2026-12-18',
      type: 'Permit',
      reason: 'Acara keluarga',
      submittedBy: 'Ortu',
      submittedAt: '2026-12-18T06:00:00Z',
      status: 'Pending',
    },
    {
      id: 'l3',
      studentId: 'std-b',
      date: '2026-12-18',
      type: 'Sick',
      reason: 'Flu',
      submittedBy: 'Ortu',
      submittedAt: '2026-12-18T06:00:00Z',
      status: 'Rejected',
    },
  ];

  assert.deepEqual(summarizeLeaveRequestsForChild(leaves, 'std-a'), {
    total: 2,
    pending: 1,
    approved: 1,
    rejected: 0,
  });
});

test('describeParentTodayStatus returns clear headline and acknowledgement flag', () => {
  assert.equal(describeParentTodayStatus(undefined).needsAcknowledgement, false);

  const presentUnack = describeParentTodayStatus({
    studentId: 'std-a',
    date: '2026-12-20',
    status: AttendanceStatus.Present,
    method: 'FACE',
    minutesLate: 0,
  });
  assert.equal(presentUnack.tone, 'emerald');
  assert.equal(presentUnack.needsAcknowledgement, true);

  const lateAck = describeParentTodayStatus({
    studentId: 'std-a',
    date: '2026-12-20',
    status: AttendanceStatus.Present,
    method: 'QR',
    minutesLate: 12,
    parentAcknowledgedAt: '2026-12-20T07:30:00Z',
  });
  assert.equal(lateAck.tone, 'amber');
  assert.equal(lateAck.needsAcknowledgement, false);
});

test('buildChildMonthlyCsv escapes commas and formats monthly attendance cleanly', () => {
  const csv = buildChildMonthlyCsv(
    childA,
    [
      {
        studentId: 'std-a',
        date: '2026-12-15',
        status: AttendanceStatus.Present,
        method: 'FACE',
        minutesLate: 0,
        note: 'Hadir tepat, kondisi baik',
        parentAcknowledgedAt: '2026-12-15T07:10:00Z',
      },
      {
        studentId: 'std-a',
        date: '2026-11-15',
        status: AttendanceStatus.Absent,
        method: 'MANUAL',
      },
    ],
    '2026-12'
  );

  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[1], /"Hadir tepat, kondisi baik"/);
  assert.match(lines[1], /,Ya$/);
});
