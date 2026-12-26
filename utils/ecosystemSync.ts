import {
  AttendanceRecord,
  AttendanceStatus,
  EcosystemEventType,
  EcosystemIntegrationConfig,
  EcosystemSyncEvent,
  EcosystemTargetApp,
  GeneralSettings,
  IncomingEcosystemDelta,
  LeaveRequest,
  Student,
  TeacherParentMessage,
} from '../types';
import { expandDateRange } from './reportAnalytics';

export const ECOSYSTEM_CHANNEL_NAME = 'hadirku_ecosystem_v2';
export const ECOSYSTEM_SOURCE_APP = 'parent-app' as const;
export const ECOSYSTEM_OUTBOX_MAX = 250;

export const DEFAULT_ECOSYSTEM_CONFIG: EcosystemIntegrationConfig = {
  schemaVersion: '2.0',
  schoolCode: 'SDN4KRO',
  schoolName: 'SD Negeri 4 Kronggen',
  hubUrl: 'https://hub.hadirku-digital.com',
  hubToken: '',
  autoSyncEnabled: true,
  broadcastBridgeEnabled: true,
  targets: {
    studentApp: true,
    parentApp: false,
    teacherApp: true,
    operatorApp: true,
  },
};

export function resolveTargetApps(
  config: EcosystemIntegrationConfig,
  eventType: EcosystemEventType
): EcosystemTargetApp[] {
  const targets: EcosystemTargetApp[] = [];

  if (config.targets.studentApp) {
    if (
      eventType === 'ATTENDANCE_ACKNOWLEDGED' ||
      eventType === 'LEAVE_SUBMITTED' ||
      eventType === 'ALPHA_CLARIFIED' ||
      eventType === 'MESSAGE_SENT' ||
      eventType === 'BIODATA_UPDATED' ||
      eventType === 'STUDENT_REGISTERED' ||
      eventType === 'PARENT_PROFILE_UPDATED'
    ) {
      targets.push('hadirku-student-app');
    }
  }

  if (config.targets.teacherApp) {
    if (
      eventType === 'ATTENDANCE_ACKNOWLEDGED' ||
      eventType === 'LEAVE_SUBMITTED' ||
      eventType === 'ALPHA_CLARIFIED' ||
      eventType === 'MESSAGE_SENT' ||
      eventType === 'BIODATA_UPDATED' ||
      eventType === 'STUDENT_REGISTERED' ||
      eventType === 'PARENT_PROFILE_UPDATED'
    ) {
      targets.push('teacher-app');
    }
  }

  if (config.targets.operatorApp) {
    targets.push('operator-app');
  }

  return targets;
}

export function buildEcosystemEvent(params: {
  config: EcosystemIntegrationConfig;
  eventType: EcosystemEventType;
  student: Student;
  entityKey: string;
  payload: Record<string, unknown>;
  now?: Date;
}): EcosystemSyncEvent | null {
  const targetApps = resolveTargetApps(params.config, params.eventType);
  if (targetApps.length === 0) return null;

  const timestamp = (params.now || new Date()).toISOString();
  const schoolCode = params.config.schoolCode.trim().toUpperCase() || 'SDN4KRO';
  const idempotencyKey = `${schoolCode}:${params.student.id}:${params.eventType}:${params.entityKey}`;

  return {
    id: `eco-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    schemaVersion: '2.0',
    sourceApp: ECOSYSTEM_SOURCE_APP,
    schoolCode,
    eventType: params.eventType,
    targetApps,
    studentId: params.student.id,
    nis: params.student.rollNumber,
    className: params.student.className || '',
    idempotencyKey,
    createdAt: timestamp,
    payload: params.payload,
    status: 'pending',
    attempts: 0,
  };
}

export function enqueueSyncEvent(
  outbox: EcosystemSyncEvent[],
  nextEvent: EcosystemSyncEvent | null
): EcosystemSyncEvent[] {
  if (!nextEvent) return outbox;

  const filtered = outbox.filter(
    (evt) => !(evt.status === 'pending' && evt.idempotencyKey === nextEvent.idempotencyKey)
  );

  const combined = [nextEvent, ...filtered];
  if (combined.length <= ECOSYSTEM_OUTBOX_MAX) {
    return combined;
  }

  const pending = combined.filter((e) => e.status === 'pending');
  const synced = combined.filter((e) => e.status === 'synced');
  const allowedSynced = Math.max(0, ECOSYSTEM_OUTBOX_MAX - pending.length);
  return [...pending.slice(0, ECOSYSTEM_OUTBOX_MAX), ...synced.slice(0, allowedSynced)];
}

export function markOutboxEventsSynced(
  outbox: EcosystemSyncEvent[],
  syncedIds: string[],
  syncedAt: string = new Date().toISOString()
): EcosystemSyncEvent[] {
  const idSet = new Set(syncedIds);
  return outbox.map((evt) =>
    idSet.has(evt.id)
      ? {
          ...evt,
          status: 'synced',
          syncedAt,
          attempts: evt.attempts + 1,
        }
      : evt
  );
}

export function markOutboxEventsAttempted(
  outbox: EcosystemSyncEvent[],
  attemptedIds: string[]
): EcosystemSyncEvent[] {
  const idSet = new Set(attemptedIds);
  return outbox.map((evt) =>
    idSet.has(evt.id)
      ? {
          ...evt,
          attempts: evt.attempts + 1,
        }
      : evt
  );
}

export interface EcosystemStateSnapshot {
  students: Student[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  messages: TeacherParentMessage[];
  generalSettings: GeneralSettings;
}

function findMatchingStudent(
  students: Student[],
  studentId?: string,
  nis?: string
): Student | undefined {
  if (studentId) {
    const byId = students.find((s) => s.id === studentId);
    if (byId) return byId;
  }
  if (nis) {
    const cleanNis = nis.trim().toLowerCase();
    return students.find((s) => s.rollNumber.trim().toLowerCase() === cleanNis);
  }
  return undefined;
}

export function applyIncomingEcosystemDelta(
  state: EcosystemStateSnapshot,
  delta: IncomingEcosystemDelta,
  expectedSchoolCode: string
): { state: EcosystemStateSnapshot; applied: boolean } {
  const normalizedExpected = (expectedSchoolCode || 'SDN4KRO').trim().toUpperCase();
  const normalizedIncoming = (delta.schoolCode || '').trim().toUpperCase();
  if (normalizedIncoming && normalizedIncoming !== normalizedExpected) {
    return { state, applied: false };
  }

  // Student check-in received from Student App, Teacher App, or Operator Gate Scanner
  if (delta.eventType === 'ATTENDANCE_CHECKIN') {
    const student = findMatchingStudent(
      state.students,
      String(delta.studentId || delta.payload.studentId || ''),
      String(delta.nis || delta.payload.nis || '')
    );
    const date = String(delta.payload.date || delta.createdAt.slice(0, 10));
    if (!student || !date) {
      return { state, applied: false };
    }

    const methodRaw = String(delta.payload.method || 'FACE');
    const method: AttendanceRecord['method'] =
      methodRaw === 'QR' || methodRaw === 'RFID' || methodRaw === 'MANUAL' ? methodRaw : 'FACE';
    const scanTime = String(delta.payload.scanTime || delta.createdAt || new Date().toISOString());
    const minutesLate = Number(delta.payload.minutesLate || 0);
    const statusRaw = String(delta.payload.status || 'Present');
    const status =
      statusRaw === AttendanceStatus.Sick
        ? AttendanceStatus.Sick
        : statusRaw === AttendanceStatus.Permit
        ? AttendanceStatus.Permit
        : statusRaw === AttendanceStatus.Absent
        ? AttendanceStatus.Absent
        : AttendanceStatus.Present;

    const existingIdx = state.attendance.findIndex(
      (a) => a.studentId === student.id && a.date === date
    );
    const nextAttendance = [...state.attendance];
    const nextRecord: AttendanceRecord = {
      studentId: student.id,
      date,
      status,
      method,
      scanTime,
      minutesLate: Number.isFinite(minutesLate) ? minutesLate : 0,
      recordedBy:
        delta.sourceApp === 'hadirku-student-app'
          ? 'Aplikasi Siswa'
          : delta.sourceApp === 'teacher-app'
          ? 'Aplikasi Guru Kelas'
          : 'Aplikasi Operator',
      synced: true,
    };

    if (existingIdx >= 0) {
      nextAttendance[existingIdx] = { ...nextAttendance[existingIdx], ...nextRecord };
    } else {
      nextAttendance.push(nextRecord);
    }

    return {
      state: { ...state, attendance: nextAttendance },
      applied: true,
    };
  }

  // Student check-out received from Student App, Teacher App, or Operator Gate Scanner
  if (delta.eventType === 'ATTENDANCE_CHECKOUT') {
    const student = findMatchingStudent(
      state.students,
      String(delta.studentId || delta.payload.studentId || ''),
      String(delta.nis || delta.payload.nis || '')
    );
    const date = String(delta.payload.date || delta.createdAt.slice(0, 10));
    if (!student || !date) {
      return { state, applied: false };
    }

    const pulangTime = String(delta.payload.pulangTime || delta.createdAt || new Date().toISOString());
    const scanTime =
      typeof delta.payload.scanTime === 'string' ? delta.payload.scanTime : undefined;
    const existingIdx = state.attendance.findIndex(
      (a) => a.studentId === student.id && a.date === date
    );
    const nextAttendance = [...state.attendance];

    if (existingIdx >= 0) {
      nextAttendance[existingIdx] = {
        ...nextAttendance[existingIdx],
        pulangTime,
        scanTime: nextAttendance[existingIdx].scanTime || scanTime,
        synced: true,
      };
    } else {
      nextAttendance.push({
        studentId: student.id,
        date,
        status: AttendanceStatus.Present,
        method: 'FACE',
        scanTime,
        pulangTime,
        minutesLate: Number(delta.payload.minutesLate || 0),
        recordedBy:
          delta.sourceApp === 'hadirku-student-app' ? 'Aplikasi Siswa' : 'Aplikasi Operator',
        synced: true,
      });
    }

    return {
      state: { ...state, attendance: nextAttendance },
      applied: true,
    };
  }

  // Leave submitted from Student App
  if (delta.eventType === 'LEAVE_SUBMITTED') {
    const student = findMatchingStudent(
      state.students,
      String(delta.studentId || delta.payload.studentId || ''),
      String(delta.nis || delta.payload.nis || '')
    );
    const requestId = String(delta.payload.requestId || delta.id);
    if (!student || !requestId) return { state, applied: false };
    if (state.leaveRequests.some((r) => r.id === requestId)) {
      return { state, applied: false };
    }

    const startDate = String(delta.payload.startDate || delta.createdAt.slice(0, 10));
    const endDate = String(delta.payload.endDate || startDate);
    const req: LeaveRequest = {
      id: requestId,
      studentId: student.id,
      date: startDate,
      startDate,
      endDate,
      type: delta.payload.type === 'Sick' ? 'Sick' : 'Permit',
      reason: String(delta.payload.reason || 'Pengajuan dari Aplikasi Siswa'),
      attachmentName:
        typeof delta.payload.attachmentName === 'string' && delta.payload.attachmentName
          ? delta.payload.attachmentName
          : undefined,
      submittedBy: `${student.name} (Siswa)`,
      submittedAt: delta.createdAt || new Date().toISOString(),
      status: 'Pending',
    };

    return {
      state: {
        ...state,
        leaveRequests: [req, ...state.leaveRequests],
      },
      applied: true,
    };
  }

  // Leave reviewed by Teacher App
  if (delta.eventType === 'LEAVE_REVIEWED') {
    const requestId = String(delta.payload.requestId || '');
    const decision = delta.payload.decision as 'Approved' | 'Rejected' | undefined;
    const reviewedBy = String(delta.payload.reviewedBy || 'Guru Kelas');
    const teacherNote =
      typeof delta.payload.teacherNote === 'string' ? delta.payload.teacherNote : undefined;

    if (!requestId || (decision !== 'Approved' && decision !== 'Rejected')) {
      return { state, applied: false };
    }

    const target = state.leaveRequests.find((r) => r.id === requestId);
    if (!target) {
      return { state, applied: false };
    }

    const updatedRequests = state.leaveRequests.map((r) =>
      r.id === requestId
        ? {
            ...r,
            status: decision,
            reviewedBy,
            reviewedAt: delta.createdAt || new Date().toISOString(),
            teacherNote,
          }
        : r
    );

    let updatedAttendance = state.attendance;
    if (decision === 'Approved') {
      const dates = expandDateRange(target.startDate || target.date, target.endDate || target.date);
      const nextStatus =
        target.type === 'Sick' ? AttendanceStatus.Sick : AttendanceStatus.Permit;
      const nextAttendance = [...state.attendance];

      for (const dateStr of dates) {
        const idx = nextAttendance.findIndex(
          (a) => a.studentId === target.studentId && a.date === dateStr
        );
        const rec: AttendanceRecord = {
          studentId: target.studentId,
          date: dateStr,
          status: nextStatus,
          method: 'MANUAL',
          scanTime: delta.createdAt || new Date().toISOString(),
          note: target.reason,
          attachmentDataUrl: target.attachmentDataUrl,
          attachmentName: target.attachmentName,
          recordedBy: reviewedBy,
          synced: true,
        };
        if (idx >= 0) {
          nextAttendance[idx] = { ...nextAttendance[idx], ...rec };
        } else {
          nextAttendance.push(rec);
        }
      }
      updatedAttendance = nextAttendance;
    }

    return {
      state: {
        ...state,
        leaveRequests: updatedRequests,
        attendance: updatedAttendance,
      },
      applied: true,
    };
  }

  // Incoming message from Teacher, Student, or Operator
  if (
    delta.eventType === 'TEACHER_PARENT_MESSAGE' ||
    delta.eventType === 'MESSAGE_SENT' ||
    delta.eventType === 'ALPHA_CLARIFIED'
  ) {
    const msgId = String(delta.payload.id || delta.payload.messageId || delta.id);
    const rawStudentId = String(delta.payload.studentId || delta.studentId || '');
    const student = findMatchingStudent(state.students, rawStudentId, delta.nis);
    const studentId = student?.id || rawStudentId;
    const text = String(delta.payload.message || '').trim();

    const inferredRole: TeacherParentMessage['senderRole'] =
      delta.payload.senderRole === 'Teacher' || delta.sourceApp === 'teacher-app'
        ? 'Teacher'
        : delta.payload.senderRole === 'Operator' || delta.sourceApp === 'operator-app'
        ? 'Operator'
        : delta.payload.senderRole === 'Student' || delta.sourceApp === 'hadirku-student-app'
        ? 'Student'
        : 'Parent';

    const senderName = String(
      delta.payload.senderName ||
        (inferredRole === 'Teacher'
          ? 'Guru Kelas'
          : inferredRole === 'Operator'
          ? 'Operator Sekolah'
          : inferredRole === 'Student'
          ? student?.name || 'Siswa'
          : 'Orang Tua')
    );
    const date = String(delta.payload.date || delta.createdAt.slice(0, 10));

    if (!studentId || !text) {
      return { state, applied: false };
    }
    if (state.messages.some((m) => m.id === msgId)) {
      return { state, applied: false };
    }

    const incomingMsg: TeacherParentMessage = {
      id: msgId,
      studentId,
      date,
      senderRole: inferredRole,
      senderName,
      message: text,
      createdAt: delta.createdAt || new Date().toISOString(),
      read: false,
    };

    return {
      state: {
        ...state,
        messages: [incomingMsg, ...state.messages],
      },
      applied: true,
    };
  }

  // Master biodata updates from Operator App or Student App
  if (
    delta.eventType === 'STUDENT_MASTER_UPDATED' ||
    delta.eventType === 'BIODATA_UPDATED' ||
    delta.eventType === 'FACE_ENROLLED'
  ) {
    const studentId = String(delta.payload.studentId || delta.studentId || '');
    const nis = String(delta.payload.nis || delta.nis || '');
    const updates =
      (delta.payload.updates as Partial<Student> | undefined) ||
      (delta.eventType !== 'STUDENT_MASTER_UPDATED'
        ? ({
            name: typeof delta.payload.name === 'string' ? delta.payload.name : undefined,
            nisn: typeof delta.payload.nisn === 'string' ? delta.payload.nisn : undefined,
            className:
              typeof delta.payload.className === 'string' ? delta.payload.className : undefined,
            parentName:
              typeof delta.payload.parentName === 'string' ? delta.payload.parentName : undefined,
            parentContact:
              typeof delta.payload.parentContact === 'string'
                ? delta.payload.parentContact
                : undefined,
            address: typeof delta.payload.address === 'string' ? delta.payload.address : undefined,
            rfidTag: typeof delta.payload.rfidTag === 'string' ? delta.payload.rfidTag : undefined,
          } as Partial<Student>)
        : undefined);

    if (!updates || (!studentId && !nis)) {
      return { state, applied: false };
    }

    const cleanUpdates = Object.fromEntries(
      Object.entries(updates).filter(([, value]) => value !== undefined && value !== '')
    ) as Partial<Student>;

    if (Object.keys(cleanUpdates).length === 0) {
      return { state, applied: false };
    }

    let matched = false;
    const updatedStudents = state.students.map((s) => {
      if ((studentId && s.id === studentId) || (nis && s.rollNumber === nis)) {
        matched = true;
        return { ...s, ...cleanUpdates, id: s.id };
      }
      return s;
    });

    return {
      state: {
        ...state,
        students: updatedStudents,
      },
      applied: matched,
    };
  }

  // School settings update from Operator App
  if (delta.eventType === 'SCHOOL_SETTINGS_UPDATED') {
    const updates = delta.payload.generalSettings as Partial<GeneralSettings> | undefined;
    if (!updates) {
      return { state, applied: false };
    }
    return {
      state: {
        ...state,
        generalSettings: {
          ...state.generalSettings,
          ...updates,
          timeSettings: updates.timeSettings
            ? { ...state.generalSettings.timeSettings, ...updates.timeSettings }
            : state.generalSettings.timeSettings,
        },
      },
      applied: true,
    };
  }

  return { state, applied: false };
}

export function buildEcosystemManifest(params: {
  config: EcosystemIntegrationConfig;
  activeStudent?: Student;
  students: Student[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  messages: TeacherParentMessage[];
  outbox: EcosystemSyncEvent[];
  generalSettings: GeneralSettings;
}) {
  const { config, activeStudent } = params;
  const scopedStudents = activeStudent ? [activeStudent] : params.students;
  const scopedIds = new Set(scopedStudents.map((s) => s.id));

  return {
    schemaVersion: '2.0',
    sourceApp: ECOSYSTEM_SOURCE_APP,
    exportedAt: new Date().toISOString(),
    schoolCode: config.schoolCode,
    schoolName: config.schoolName || params.generalSettings.schoolName,
    integrationContract: {
      hubUrl: config.hubUrl,
      pushEndpoint: `${config.hubUrl.replace(/\/$/, '')}/api/v2/ecosystem/push`,
      pullEndpoint: `${config.hubUrl.replace(/\/$/, '')}/api/v2/ecosystem/pull`,
      broadcastChannel: ECOSYSTEM_CHANNEL_NAME,
      supportedApps: ['parent-app', 'hadirku-student-app', 'teacher-app', 'operator-app'],
      targetsEnabled: config.targets,
    },
    timeSettings: params.generalSettings.timeSettings,
    students: scopedStudents,
    attendance: params.attendance.filter((a) => scopedIds.has(a.studentId)),
    leaveRequests: params.leaveRequests.filter((l) => scopedIds.has(l.studentId)),
    messages: params.messages.filter((m) => scopedIds.has(m.studentId)),
    pendingOutbox: params.outbox.filter((e) => e.status === 'pending'),
  };
}

export function publishEcosystemBroadcast(
  event: EcosystemSyncEvent | IncomingEcosystemDelta
): boolean {
  if (typeof BroadcastChannel === 'undefined') return false;
  try {
    const channel = new BroadcastChannel(ECOSYSTEM_CHANNEL_NAME);
    channel.postMessage(event);
    channel.close();
    return true;
  } catch {
    return false;
  }
}

export function subscribeEcosystemBroadcast(
  onDelta: (delta: IncomingEcosystemDelta) => void
): () => void {
  if (typeof BroadcastChannel === 'undefined') return () => {};
  try {
    const channel = new BroadcastChannel(ECOSYSTEM_CHANNEL_NAME);
    channel.onmessage = (event) => {
      const data = event.data as IncomingEcosystemDelta | EcosystemSyncEvent | undefined;
      if (!data || !('sourceApp' in data)) return;
      // Parent app listens to Student App, Teacher App, and Operator App
      if (
        data.sourceApp === 'hadirku-student-app' ||
        data.sourceApp === 'teacher-app' ||
        data.sourceApp === 'operator-app'
      ) {
        onDelta(data as IncomingEcosystemDelta);
      }
    };
    return () => {
      channel.close();
    };
  } catch {
    return () => {};
  }
}
