import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AttendanceRecord,
  AttendanceStatus,
  LeaveRequest,
  RegisteredAccount,
  Student,
  TeacherParentMessage,
} from '../types';
import {
  canRegisterSingleStudent,
  filterSeedRegisteredUsers,
  sanitizeToSingleStudentState,
} from './singleStudentRules';

const seedStudent: Student = {
  id: 'std-seed-1',
  name: 'Ahmad Fauzi',
  rollNumber: '1001',
  className: '1A',
  gender: 'L',
};

const realStudentA: Student = {
  id: 'std-real-1',
  name: 'Bintang Pratama',
  rollNumber: '4010',
  className: '4A',
  gender: 'L',
};

const realStudentB: Student = {
  id: 'std-real-2',
  name: 'Salsa Aulia',
  rollNumber: '4020',
  className: '4A',
  gender: 'P',
};

test('canRegisterSingleStudent allows first student and blocks a second student', () => {
  const emptyCheck = canRegisterSingleStudent([]);
  assert.equal(emptyCheck.allowed, true);
  assert.equal(emptyCheck.existingStudent, undefined);

  const filledCheck = canRegisterSingleStudent([realStudentA]);
  assert.equal(filledCheck.allowed, false);
  assert.equal(filledCheck.existingStudent?.id, 'std-real-1');
  assert.match(filledCheck.message || '', /1 pengguna siswa/i);
});

test('sanitizeToSingleStudentState purges all legacy seeded sample records when no real student exists', () => {
  const attendance: AttendanceRecord[] = [
    {
      studentId: 'std-seed-1',
      date: '2026-12-21',
      status: AttendanceStatus.Present,
      method: 'FACE',
      synced: true,
    },
  ];
  const leaveRequests: LeaveRequest[] = [
    {
      id: 'lr-seed-1',
      studentId: 'std-seed-1',
      date: '2026-12-21',
      type: 'Permit',
      reason: 'Contoh',
      submittedBy: 'Ortu',
      submittedAt: '2026-12-21T06:00:00Z',
      status: 'Pending',
    },
  ];
  const messages: TeacherParentMessage[] = [
    {
      id: 'msg-seed-1',
      studentId: 'std-seed-1',
      date: '2026-12-21',
      senderRole: 'Teacher',
      senderName: 'Guru',
      message: 'Halo',
      createdAt: '2026-12-21T07:00:00Z',
      read: false,
    },
  ];

  const result = sanitizeToSingleStudentState({
    students: [seedStudent],
    attendance,
    leaveRequests,
    messages,
    activeStudentId: 'std-seed-1',
  });

  assert.equal(result.changed, true);
  assert.deepEqual(result.students, []);
  assert.deepEqual(result.attendance, []);
  assert.deepEqual(result.leaveRequests, []);
  assert.deepEqual(result.messages, []);
  assert.equal(result.keptStudent, undefined);
});

test('sanitizeToSingleStudentState preserves active real student and scopes all child records to it', () => {
  const attendance: AttendanceRecord[] = [
    { studentId: 'std-seed-1', date: '2026-12-20', status: AttendanceStatus.Present, method: 'FACE', synced: true },
    { studentId: 'std-real-1', date: '2026-12-20', status: AttendanceStatus.Present, method: 'FACE', synced: false },
    { studentId: 'std-real-2', date: '2026-12-21', status: AttendanceStatus.Present, method: 'FACE', synced: false },
  ];
  const leaveRequests: LeaveRequest[] = [
    {
      id: 'lr-real-1',
      studentId: 'std-real-1',
      date: '2026-12-21',
      type: 'Sick',
      reason: 'Demam',
      submittedBy: 'Bintang',
      submittedAt: '2026-12-21T06:00:00Z',
      status: 'Pending',
    },
    {
      id: 'lr-real-2',
      studentId: 'std-real-2',
      date: '2026-12-21',
      type: 'Permit',
      reason: 'Acara',
      submittedBy: 'Salsa',
      submittedAt: '2026-12-21T06:00:00Z',
      status: 'Pending',
    },
  ];
  const messages: TeacherParentMessage[] = [
    {
      id: 'msg-real-2',
      studentId: 'std-real-2',
      date: '2026-12-21',
      senderRole: 'Parent',
      senderName: 'Salsa',
      message: 'Permisi Bu',
      createdAt: '2026-12-21T07:00:00Z',
      read: false,
    },
  ];

  const result = sanitizeToSingleStudentState({
    students: [seedStudent, realStudentA, realStudentB],
    attendance,
    leaveRequests,
    messages,
    activeStudentId: 'std-real-2',
  });

  assert.equal(result.changed, true);
  assert.equal(result.students.length, 1);
  assert.equal(result.students[0].id, 'std-real-2');
  assert.equal(result.attendance.length, 1);
  assert.equal(result.attendance[0].studentId, 'std-real-2');
  assert.equal(result.leaveRequests.length, 1);
  assert.equal(result.leaveRequests[0].id, 'lr-real-2');
  assert.equal(result.messages.length, 1);
  assert.equal(result.messages[0].id, 'msg-real-2');
});

test('filterSeedRegisteredUsers removes seed users and enforces max 1 student account', () => {
  const users: RegisteredAccount[] = [
    {
      id: 'u-seed',
      username: '1001',
      fullName: 'Ahmad',
      role: 'student',
      assignedClass: '1A',
      studentId: 'std-seed-1',
      nis: '1001',
      password: 'abc',
      securityQuestion: 'Q',
      securityAnswer: 'A',
      createdAt: '2026-12-20T00:00:00Z',
    },
    {
      id: 'u-real-1',
      username: '4010',
      fullName: 'Bintang',
      role: 'student',
      assignedClass: '4A',
      studentId: 'std-real-1',
      nis: '4010',
      password: 'abc',
      securityQuestion: 'Q',
      securityAnswer: 'A',
      createdAt: '2026-12-20T00:00:00Z',
    },
    {
      id: 'u-real-2',
      username: '4020',
      fullName: 'Salsa',
      role: 'student',
      assignedClass: '4A',
      studentId: 'std-real-2',
      nis: '4020',
      password: 'abc',
      securityQuestion: 'Q',
      securityAnswer: 'A',
      createdAt: '2026-12-21T00:00:00Z',
    },
  ];

  assert.equal(filterSeedRegisteredUsers(users, 'std-real-2').length, 1);
  assert.equal(filterSeedRegisteredUsers(users, 'std-real-2')[0].id, 'u-real-2');
  assert.equal(filterSeedRegisteredUsers([users[0]]).length, 0);
});
