import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyIncomingEcosystemDelta,
  buildEcosystemEvent,
  buildEcosystemManifest,
  DEFAULT_ECOSYSTEM_CONFIG,
  ECOSYSTEM_SOURCE_APP,
  enqueueSyncEvent,
  markOutboxEventsSynced,
  resolveTargetApps,
} from './ecosystemSync';
import { AttendanceStatus, GeneralSettings, Student } from '../types';

const sampleStudent: Student = {
  id: 'std-seed-1',
  name: 'Ahmad Fauzi',
  rollNumber: '1001',
  className: '1A',
  parentName: 'Bapak Hendra',
  parentContact: '6281234561001',
};

const sampleSettings: GeneralSettings = {
  schoolName: 'SD Negeri 4 Kronggen',
  shortName: 'Presensi',
  tagline: 'Towards Literate School - Go Green-School',
};

test('ECOSYSTEM_SOURCE_APP is parent-app and routes events to Student, Teacher, and Operator apps', () => {
  assert.equal(ECOSYSTEM_SOURCE_APP, 'parent-app');

  const allTargets = resolveTargetApps(DEFAULT_ECOSYSTEM_CONFIG, 'ATTENDANCE_ACKNOWLEDGED');
  assert.deepEqual(allTargets, ['hadirku-student-app', 'teacher-app', 'operator-app']);

  const withoutStudent = resolveTargetApps(
    {
      ...DEFAULT_ECOSYSTEM_CONFIG,
      targets: { studentApp: false, parentApp: false, teacherApp: true, operatorApp: true },
    },
    'ATTENDANCE_ACKNOWLEDGED'
  );
  assert.deepEqual(withoutStudent, ['teacher-app', 'operator-app']);

  const withoutOperator = resolveTargetApps(
    {
      ...DEFAULT_ECOSYSTEM_CONFIG,
      targets: { studentApp: true, parentApp: false, teacherApp: true, operatorApp: false },
    },
    'MESSAGE_SENT'
  );
  assert.deepEqual(withoutOperator, ['hadirku-student-app', 'teacher-app']);
});

test('enqueueSyncEvent coalesces duplicate pending events by idempotencyKey and marks synced cleanly', () => {
  const evt1 = buildEcosystemEvent({
    config: DEFAULT_ECOSYSTEM_CONFIG,
    eventType: 'PARENT_PROFILE_UPDATED',
    student: sampleStudent,
    entityKey: 'profile',
    payload: { parentContact: '6281111111111' },
  });
  const evt2 = buildEcosystemEvent({
    config: DEFAULT_ECOSYSTEM_CONFIG,
    eventType: 'PARENT_PROFILE_UPDATED',
    student: sampleStudent,
    entityKey: 'profile',
    payload: { parentContact: '6281234561001' },
  });

  let outbox = enqueueSyncEvent([], evt1);
  outbox = enqueueSyncEvent(outbox, evt2);

  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].sourceApp, 'parent-app');
  assert.equal(outbox[0].payload.parentContact, '6281234561001');
  assert.equal(outbox[0].status, 'pending');

  const synced = markOutboxEventsSynced(outbox, [outbox[0].id], '2026-12-18T08:00:00Z');
  assert.equal(synced[0].status, 'synced');
  assert.equal(synced[0].attempts, 1);
  assert.equal(synced[0].syncedAt, '2026-12-18T08:00:00Z');
});

test('applyIncomingEcosystemDelta applies attendance check-in and check-out from Student App', () => {
  const initialState = {
    students: [sampleStudent],
    attendance: [],
    leaveRequests: [],
    messages: [],
    generalSettings: sampleSettings,
  };

  const checkin = applyIncomingEcosystemDelta(
    initialState,
    {
      id: 'delta-in',
      sourceApp: 'hadirku-student-app',
      schoolCode: 'SDN4KRO',
      eventType: 'ATTENDANCE_CHECKIN',
      createdAt: '2026-12-18T06:52:00Z',
      payload: {
        studentId: sampleStudent.id,
        nis: sampleStudent.rollNumber,
        date: '2026-12-18',
        status: AttendanceStatus.Present,
        method: 'FACE',
        scanTime: '2026-12-18T06:52:00Z',
        minutesLate: 0,
      },
    },
    'SDN4KRO'
  );
  assert.equal(checkin.applied, true);
  assert.equal(checkin.state.attendance.length, 1);
  assert.equal(checkin.state.attendance[0].status, AttendanceStatus.Present);
  assert.equal(checkin.state.attendance[0].method, 'FACE');

  const checkout = applyIncomingEcosystemDelta(
    checkin.state,
    {
      id: 'delta-out',
      sourceApp: 'hadirku-student-app',
      schoolCode: 'SDN4KRO',
      eventType: 'ATTENDANCE_CHECKOUT',
      createdAt: '2026-12-18T12:10:00Z',
      payload: {
        studentId: sampleStudent.id,
        nis: sampleStudent.rollNumber,
        date: '2026-12-18',
        pulangTime: '2026-12-18T12:10:00Z',
      },
    },
    'SDN4KRO'
  );
  assert.equal(checkout.applied, true);
  assert.equal(checkout.state.attendance[0].pulangTime, '2026-12-18T12:10:00Z');
});

test('applyIncomingEcosystemDelta applies leave submitted from Student App and review from Teacher App', () => {
  const initialState = {
    students: [sampleStudent],
    attendance: [],
    leaveRequests: [],
    messages: [],
    generalSettings: sampleSettings,
  };

  const submitted = applyIncomingEcosystemDelta(
    initialState,
    {
      id: 'delta-lr-sub',
      sourceApp: 'hadirku-student-app',
      schoolCode: 'SDN4KRO',
      eventType: 'LEAVE_SUBMITTED',
      createdAt: '2026-12-18T06:30:00Z',
      payload: {
        requestId: 'lr-10',
        studentId: sampleStudent.id,
        date: '2026-12-18',
        startDate: '2026-12-18',
        endDate: '2026-12-19',
        type: 'Sick',
        reason: 'Demam tinggi (surat dokter)',
        submittedBy: 'Ahmad Fauzi (Siswa)',
        submittedAt: '2026-12-18T06:30:00Z',
        status: 'Pending',
      },
    },
    'SDN4KRO'
  );
  assert.equal(submitted.applied, true);
  assert.equal(submitted.state.leaveRequests.length, 1);

  const reviewed = applyIncomingEcosystemDelta(
    submitted.state,
    {
      id: 'delta-lr-rev',
      sourceApp: 'teacher-app',
      schoolCode: 'SDN4KRO',
      eventType: 'LEAVE_REVIEWED',
      createdAt: '2026-12-18T07:05:00Z',
      payload: {
        requestId: 'lr-10',
        decision: 'Approved',
        reviewedBy: 'Ibu Sri Wahyuni, S.Pd',
        teacherNote: 'Semoga lekas sembuh',
      },
    },
    'SDN4KRO'
  );
  assert.equal(reviewed.applied, true);
  assert.equal(reviewed.state.leaveRequests[0].status, 'Approved');
  assert.equal(reviewed.state.leaveRequests[0].teacherNote, 'Semoga lekas sembuh');
  assert.equal(reviewed.state.attendance.length, 2);
  assert.equal(reviewed.state.attendance[0].status, AttendanceStatus.Sick);
});

test('applyIncomingEcosystemDelta applies student master update, school settings, and rejects mismatched schoolCode', () => {
  const initialState = {
    students: [sampleStudent],
    attendance: [],
    leaveRequests: [],
    messages: [],
    generalSettings: sampleSettings,
  };

  const wrongSchool = applyIncomingEcosystemDelta(
    initialState,
    {
      id: 'delta-wrong',
      sourceApp: 'teacher-app',
      schoolCode: 'OTHER99',
      eventType: 'TEACHER_PARENT_MESSAGE',
      createdAt: '2026-12-18T07:10:00Z',
      payload: {
        studentId: sampleStudent.id,
        senderRole: 'Teacher',
        senderName: 'Bu Sri',
        message: 'Halo',
      },
    },
    'SDN4KRO'
  );
  assert.equal(wrongSchool.applied, false);

  const masterUpdated = applyIncomingEcosystemDelta(
    initialState,
    {
      id: 'delta-master',
      sourceApp: 'operator-app',
      schoolCode: 'SDN4KRO',
      eventType: 'STUDENT_MASTER_UPDATED',
      createdAt: '2026-12-18T07:12:00Z',
      payload: {
        studentId: sampleStudent.id,
        nis: sampleStudent.rollNumber,
        updates: {
          address: 'Jl. Diponegoro No. 12',
        },
      },
    },
    'SDN4KRO'
  );
  assert.equal(masterUpdated.applied, true);
  assert.equal(masterUpdated.state.students[0].address, 'Jl. Diponegoro No. 12');

  const settingsUpdated = applyIncomingEcosystemDelta(
    masterUpdated.state,
    {
      id: 'delta-settings',
      sourceApp: 'operator-app',
      schoolCode: 'SDN4KRO',
      eventType: 'SCHOOL_SETTINGS_UPDATED',
      createdAt: '2026-12-18T07:15:00Z',
      payload: {
        generalSettings: {
          ...sampleSettings,
          timeSettings: {
            startAttendance: '06:00',
            onTimeEnd: '07:15',
            lateEndLimit: '08:30',
            returnEarlyStart: '11:30',
            returnLimit: '14:30',
            onTimePulangStart: '12:30',
            onTimePulangStartClass12: '11:30',
          },
        },
      },
    },
    'SDN4KRO'
  );
  assert.equal(settingsUpdated.applied, true);
  assert.equal(settingsUpdated.state.generalSettings.timeSettings?.onTimeEnd, '07:15');
});

test('buildEcosystemManifest identifies parent-app source and includes contract endpoints', () => {
  const manifest = buildEcosystemManifest({
    config: DEFAULT_ECOSYSTEM_CONFIG,
    activeStudent: sampleStudent,
    students: [sampleStudent, { id: 'std-other', name: 'Lainnya', rollNumber: '9999' }],
    attendance: [
      { studentId: sampleStudent.id, date: '2026-12-18', status: AttendanceStatus.Present, method: 'FACE' },
      { studentId: 'std-other', date: '2026-12-18', status: AttendanceStatus.Present, method: 'FACE' },
    ],
    leaveRequests: [],
    messages: [],
    outbox: [],
    generalSettings: sampleSettings,
  });

  assert.equal(manifest.schemaVersion, '2.0');
  assert.equal(manifest.sourceApp, 'parent-app');
  assert.equal(manifest.students.length, 1);
  assert.equal(manifest.attendance.length, 1);
  assert.equal(manifest.integrationContract.broadcastChannel, 'hadirku_ecosystem_v2');
  assert.deepEqual(manifest.integrationContract.supportedApps, [
    'parent-app',
    'hadirku-student-app',
    'teacher-app',
    'operator-app',
  ]);
});
