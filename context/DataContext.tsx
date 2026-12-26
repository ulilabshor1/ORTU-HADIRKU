import React, { createContext, useContext, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useLocalStorage from '../hooks/useLocalStorage';
import {
  Student,
  AttendanceRecord,
  AttendanceStatus,
  ApiConfig,
  BackupData,
  GeneralSettings,
  LeaveRequest,
  TeacherParentMessage,
  EcosystemIntegrationConfig,
  EcosystemSyncEvent,
  EcosystemEventType,
  IncomingEcosystemDelta,
} from '../types';
import { evaluateScanAttendance, formatWhatsappPhoneNumber } from '../utils/attendanceRules';
import { saveAndShareFile } from '../utils/androidBridge';
import { DailyAttendanceRow, expandDateRange } from '../utils/reportAnalytics';
import { createParentDemoDataset, ParentDemoDataset } from '../utils/seedData';
import { collection, limit, onSnapshot, query, Timestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../src/firebase';
import { useAuth } from './AuthContext';
import { sendBrowserAlert } from '../utils/browserAlerts';
import {
  acknowledgeCloudAttendance,
  createCloudLeave,
  createCloudMessage,
  deleteCloudStudent,
  ensureParentProfileDoc,
  markCloudMessageRead,
  pushLocalDataToCloud,
  upsertCloudStudent,
} from '../utils/firestoreClientOps';
import {
  DEFAULT_ECOSYSTEM_CONFIG,
  ECOSYSTEM_SOURCE_APP,
  applyIncomingEcosystemDelta,
  buildEcosystemEvent,
  buildEcosystemManifest,
  enqueueSyncEvent,
  markOutboxEventsAttempted,
  markOutboxEventsSynced,
  publishEcosystemBroadcast,
  subscribeEcosystemBroadcast,
} from '../utils/ecosystemSync';

export const SCHOOL_LOGO_DEFAULT = '/assets/aistudio/logo_SDN4KRO_5d49e102.png';
export const APP_MASCOT_LOGO_DEFAULT = '/assets/aistudio/Futuristic_Biometric_Attendance_Mascot_0f8d157f.png';
export const SCHOOL_MOTTO_DEFAULT = 'Towards Literate School - Go Green-School';

interface DataContextType {
  students: Student[];
  setStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  deletedStudents: Student[];
  setDeletedStudents: React.Dispatch<React.SetStateAction<Student[]>>;
  attendance: AttendanceRecord[];
  setAttendance: React.Dispatch<React.SetStateAction<AttendanceRecord[]>>;
  leaveRequests: LeaveRequest[];
  messages: TeacherParentMessage[];
  apiConfig: ApiConfig;
  setApiConfig: (config: ApiConfig) => void;
  generalSettings: GeneralSettings;
  setGeneralSettings: (settings: GeneralSettings) => void;
  lastSavedAt: string;
  addStudent: (student: Omit<Student, 'id'>) => Student;
  updateStudent: (id: string, updates: Partial<Student>) => void;
  deleteStudent: (id: string) => void;
  acknowledgeAttendance: (studentId: string, date: string, parentName: string) => void;
  markAttendance: (
    studentId: string,
    date: string,
    method: 'QR' | 'RFID' | 'FACE',
    options?: { ignoreScheduleWindow?: boolean }
  ) => Promise<{
    student: Student;
    late?: number;
    record?: AttendanceRecord;
    type?: 'Hadir' | 'Pulang';
    isEarly?: boolean;
    alreadyRecorded?: boolean;
    message?: string;
  } | null | string>;
  setManualStatus: (
    studentId: string,
    date: string,
    status: AttendanceStatus,
    note?: string,
    recordedBy?: string,
    attachmentDataUrl?: string,
    attachmentName?: string
  ) => void;
  getAttendanceForDate: (date: string) => DailyAttendanceRow[];
  submitLeaveRequest: (input: {
    studentId: string;
    date: string;
    startDate?: string;
    endDate?: string;
    type: 'Sick' | 'Permit';
    reason: string;
    attachmentDataUrl?: string;
    attachmentName?: string;
    submittedBy: string;
  }) => LeaveRequest;
  sendTeacherParentMessage: (input: {
    studentId: string;
    date: string;
    senderRole: TeacherParentMessage['senderRole'];
    senderName: string;
    message: string;
    recipient?: TeacherParentMessage['recipient'];
  }) => TeacherParentMessage;
  markMessagesRead: (studentId: string) => void;
  notifyParentProfileUpdated: (params: {
    student: Student;
    parentName: string;
    parentContact: string;
    relation: string;
  }) => void;
  clearStudentDatabase: () => void;
  loadParentDemoData: () => ParentDemoDataset;
  exportDatabase: () => Promise<boolean>;
  importEcosystemManifest: (jsonData: string) => { success: boolean; message: string };
  isSyncing: boolean;
  ecosystemConfig: EcosystemIntegrationConfig;
  setEcosystemConfig: React.Dispatch<React.SetStateAction<EcosystemIntegrationConfig>>;
  ecosystemOutbox: EcosystemSyncEvent[];
  pendingOutboxCount: number;
  lastIncomingNotice: string | null;
  clearIncomingNotice: () => void;
  syncEcosystemNow: () => Promise<{ success: boolean; syncedCount: number; message: string }>;
  pullEcosystemUpdates: () => Promise<{ success: boolean; appliedCount: number; message: string }>;
  exportEcosystemManifest: (activeStudent?: Student) => Promise<boolean>;
  clearSyncedOutbox: () => void;
  cloudSyncStatus: 'local' | 'connected' | 'syncing';
  lastCloudSyncedAt: string | null;
  pushAllToCloud: () => Promise<{ success: boolean; count: number; message: string }>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [students, setStudents] = useLocalStorage<Student[]>('hadirku_parent_students_v1', []);
  const [deletedStudents, setDeletedStudents] = useLocalStorage<Student[]>('hadirku_parent_deleted_v1', []);
  const [attendance, setAttendance] = useLocalStorage<AttendanceRecord[]>('hadirku_parent_attendance_v1', []);
  const [leaveRequests, setLeaveRequests] = useLocalStorage<LeaveRequest[]>('hadirku_parent_leaves_v1', []);
  const [messages, setMessages] = useLocalStorage<TeacherParentMessage[]>('hadirku_parent_messages_v1', []);
  const [apiConfig, setApiConfig] = useLocalStorage<ApiConfig>('hadirku_parent_api_v1', {
    baseUrl: 'https://ulil-abshor-apk.vercel.app',
    enabled: false,
    hubUrl: 'https://hub.hadirku-digital.com',
    autoHubSync: false,
  });
  const [ecosystemConfig, setEcosystemConfig] = useLocalStorage<EcosystemIntegrationConfig>(
    'hadirku_parent_ecosystem_config_v1',
    DEFAULT_ECOSYSTEM_CONFIG
  );
  const [ecosystemOutbox, setEcosystemOutbox] = useLocalStorage<EcosystemSyncEvent[]>(
    'hadirku_parent_ecosystem_outbox_v1',
    []
  );
  const { firebaseUser, authReady, staffProfile } = useAuth();
  const [isSyncing, setIsSyncing] = useState(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'local' | 'connected' | 'syncing'>('local');
  const [lastCloudSyncedAt, setLastCloudSyncedAt] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string>(() => new Date().toISOString());
  const [lastIncomingNotice, setLastIncomingNotice] = useState<string | null>(null);
  const cloudInitializedRef = useRef<{ att: boolean; msg: boolean }>({ att: false, msg: false });

  const [generalSettings, setGeneralSettings] = useLocalStorage<GeneralSettings>('hadirku_parent_brand_v1', {
    schoolName: 'SD Negeri 4 Kronggen',
    shortName: 'Hadirku Ortu',
    tagline: SCHOOL_MOTTO_DEFAULT,
    schoolLogoUrl: SCHOOL_LOGO_DEFAULT,
    appLogoUrl: APP_MASCOT_LOGO_DEFAULT,
    principalName: 'Drs. Sutrisno, M.Pd',
    principalNip: '196904121993031005',
    teacher1: { name: 'Sri Wahyuni, S.Pd', nip: '198503142010012018', className: '1A', phone: '6281234560001' },
    teacher2: { name: 'Rina Kusuma, S.Pd', nip: '198706222011012009', className: '2A', phone: '6281234560002' },
    teacher3: { name: 'Budi Santoso, S.Pd', nip: '198409102009021004', className: '3A', phone: '6281234560003' },
    teacher4: { name: 'Ahmad Hidayat, S.Pd', nip: '198205122008011007', className: '4A', phone: '6281234560004' },
    teacher5: { name: 'Eko Prasetyo, S.Pd', nip: '198911032014021002', className: '5A', phone: '6281234560005' },
    teacher6: { name: 'Siti Aminah, S.Pd.SD', nip: '198108172006042015', className: '6A', phone: '6281234560006' },
    notifications: {
      autoNotify: true,
      method: 'WhatsApp',
      arrivalAlert: true,
      departureAlert: true,
      lateAlert: true,
      leaveAlert: true,
    },
    timeSettings: {
      startAttendance: '06:30',
      onTimeEnd: '07:15',
      lateEndLimit: '09:00',
      returnEarlyStart: '09:00',
      returnLimit: '17:00',
      onTimePulangStart: '12:10',
      onTimePulangStartClass12: '10:45',
    },
  });

  useEffect(() => {
    setLastSavedAt(new Date().toISOString());
  }, [students, attendance, leaveRequests, messages, generalSettings, ecosystemConfig, ecosystemOutbox]);

  const pendingOutboxCount = useMemo(
    () => ecosystemOutbox.filter((e) => e.status === 'pending').length,
    [ecosystemOutbox]
  );

  const studentsRef = useRef(students);
  studentsRef.current = students;
  const attendanceRef = useRef(attendance);
  attendanceRef.current = attendance;
  const leaveRequestsRef = useRef(leaveRequests);
  leaveRequestsRef.current = leaveRequests;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  const generalSettingsRef = useRef(generalSettings);
  generalSettingsRef.current = generalSettings;
  const ecosystemConfigRef = useRef(ecosystemConfig);
  ecosystemConfigRef.current = ecosystemConfig;
  const ecosystemOutboxRef = useRef(ecosystemOutbox);
  ecosystemOutboxRef.current = ecosystemOutbox;

  const pushEventsToCloudHub = useCallback(
    async (eventsToPush: EcosystemSyncEvent[]): Promise<{ ok: boolean; error?: string }> => {
      const cfg = ecosystemConfigRef.current;
      const hubUrl = cfg.hubUrl.trim().replace(/\/$/, '');
      if (!hubUrl || !cfg.hubToken.trim()) {
        return { ok: false, error: 'Token Hub belum dikonfigurasi' };
      }
      if (!navigator.onLine) {
        return { ok: false, error: 'Perangkat sedang offline' };
      }

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(`${hubUrl}/api/v2/ecosystem/push`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${cfg.hubToken.trim()}`,
            'X-School-Code': cfg.schoolCode.trim() || 'SDN4KRO',
          },
          body: JSON.stringify({
            schemaVersion: '2.0',
            sourceApp: ECOSYSTEM_SOURCE_APP,
            schoolCode: cfg.schoolCode.trim() || 'SDN4KRO',
            events: eventsToPush,
          }),
          signal: controller.signal,
        });
        clearTimeout(timeoutId);
        if (!res.ok) {
          return { ok: false, error: `Server menolak sinkronisasi (${res.status})` };
        }
        return { ok: true };
      } catch {
        clearTimeout(timeoutId);
        return { ok: false, error: 'Endpoint Hub belum aktif atau tidak terjangkau' };
      }
    },
    []
  );

  const emitEcosystemEvent = useCallback(
    (params: {
      eventType: EcosystemEventType;
      student: Student;
      entityKey: string;
      payload: Record<string, unknown>;
    }) => {
      const cfg = ecosystemConfigRef.current;
      const event = buildEcosystemEvent({
        config: cfg,
        eventType: params.eventType,
        student: params.student,
        entityKey: params.entityKey,
        payload: params.payload,
      });
      if (!event) return;

      setEcosystemOutbox((prev) => enqueueSyncEvent(prev, event));

      if (cfg.broadcastBridgeEnabled) {
        publishEcosystemBroadcast(event);
      }

      if (cfg.autoSyncEnabled && cfg.hubToken.trim() && navigator.onLine) {
        pushEventsToCloudHub([event]).then((res) => {
          if (res.ok) {
            const nowIso = new Date().toISOString();
            setEcosystemOutbox((prev) => markOutboxEventsSynced(prev, [event.id], nowIso));
            setEcosystemConfig((prev) => ({
              ...prev,
              lastSyncedAt: nowIso,
              lastSyncError: undefined,
            }));
          } else {
            setEcosystemOutbox((prev) => markOutboxEventsAttempted(prev, [event.id]));
          }
        });
      }
    },
    [pushEventsToCloudHub, setEcosystemConfig, setEcosystemOutbox]
  );

  // Listen live for updates sent by Student, Teacher, or Operator apps
  useEffect(() => {
    if (!ecosystemConfig.broadcastBridgeEnabled) return;

    const handleIncomingDelta = (delta: IncomingEcosystemDelta) => {
      const res = applyIncomingEcosystemDelta(
        {
          students: studentsRef.current,
          attendance: attendanceRef.current,
          leaveRequests: leaveRequestsRef.current,
          messages: messagesRef.current,
          generalSettings: generalSettingsRef.current,
        },
        delta,
        ecosystemConfigRef.current.schoolCode
      );
      if (!res.applied) return;

      if (res.state.students !== studentsRef.current) setStudents(res.state.students);
      if (res.state.attendance !== attendanceRef.current) setAttendance(res.state.attendance);
      if (res.state.leaveRequests !== leaveRequestsRef.current) setLeaveRequests(res.state.leaveRequests);
      if (res.state.messages !== messagesRef.current) setMessages(res.state.messages);
      if (res.state.generalSettings !== generalSettingsRef.current) {
        setGeneralSettings(res.state.generalSettings);
      }

      const sourceLabel =
        delta.sourceApp === 'hadirku-student-app'
          ? 'Aplikasi Siswa'
          : delta.sourceApp === 'teacher-app'
          ? 'Aplikasi Guru Kelas'
          : 'Aplikasi Operator';
      const noticeText = `Pembaruan baru diterima dari ${sourceLabel} (${delta.eventType}).`;
      setLastIncomingNotice(noticeText);

      // Fire real-time browser notification for key parent events
      if (
        delta.eventType === 'ATTENDANCE_CHECKIN' ||
        delta.eventType === 'ATTENDANCE_CHECKOUT' ||
        delta.eventType === 'MESSAGE_SENT' ||
        delta.eventType === 'TEACHER_PARENT_MESSAGE' ||
        delta.eventType === 'LEAVE_REVIEWED'
      ) {
        const alertTitle =
          delta.eventType === 'ATTENDANCE_CHECKIN'
            ? 'Absen Datang Anak'
            : delta.eventType === 'ATTENDANCE_CHECKOUT'
            ? 'Absen Pulang Anak'
            : delta.eventType === 'LEAVE_REVIEWED'
            ? 'Status Ijin Diperbarui Guru'
            : `Pesan Baru dari ${sourceLabel}`;
        sendBrowserAlert({
          title: alertTitle,
          body: noticeText,
          tag: `hadirku-${delta.eventType}-${delta.id}`,
        });
      }
    };

    return subscribeEcosystemBroadcast(handleIncomingDelta);
  }, [
    ecosystemConfig.broadcastBridgeEnabled,
    setAttendance,
    setGeneralSettings,
    setLeaveRequests,
    setMessages,
    setStudents,
  ]);

  // Live Firebase Firestore sync when authenticated via Google Auth
  const firebaseUid = firebaseUser?.uid;
  useEffect(() => {
    if (!authReady || !firebaseUid) {
      setCloudSyncStatus('local');
      cloudInitializedRef.current = { att: false, msg: false };
      return;
    }

    setCloudSyncStatus('connected');

    const toIsoString = (val: unknown): string => {
      if (typeof val === 'string') return val;
      if (val instanceof Timestamp) return val.toDate().toISOString();
      return new Date().toISOString();
    };

    const studentsPath = `users/${firebaseUid}/students`;
    const attendancePath = `users/${firebaseUid}/attendance`;
    const leavesPath = `users/${firebaseUid}/leaveRequests`;
    const messagesPath = `users/${firebaseUid}/messages`;

    const unsubStudents = onSnapshot(
      query(collection(db, studentsPath), limit(50)),
      (snap) => {
        if (snap.empty) return;
        const incoming: Student[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name || ''),
            rollNumber: String(data.rollNumber || ''),
            nisn: data.nisn ? String(data.nisn) : undefined,
            className: data.className ? String(data.className) : undefined,
            gender: data.gender === 'L' || data.gender === 'P' ? data.gender : undefined,
            parentName: data.parentName ? String(data.parentName) : undefined,
            parentContact: data.parentContact ? String(data.parentContact) : undefined,
          };
        });
        setStudents((prev) => {
          const map = new Map<string, Student>(prev.map((s) => [s.id, s]));
          incoming.forEach((s) => map.set(s.id, { ...map.get(s.id), ...s }));
          return Array.from(map.values());
        });
        setLastCloudSyncedAt(new Date().toISOString());
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, studentsPath);
      }
    );

    const unsubAttendance = onSnapshot(
      query(collection(db, attendancePath), limit(150)),
      (snap) => {
        if (snap.empty) {
          cloudInitializedRef.current.att = true;
          return;
        }
        const incoming: AttendanceRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            studentId: String(data.studentId || ''),
            date: String(data.date || ''),
            status: (data.status as AttendanceStatus) || AttendanceStatus.Present,
            method: (data.method as AttendanceRecord['method']) || 'MANUAL',
            scanTime: data.scanTime ? String(data.scanTime) : undefined,
            pulangTime: data.pulangTime ? String(data.pulangTime) : undefined,
            minutesLate: typeof data.minutesLate === 'number' ? data.minutesLate : undefined,
            note: data.note ? String(data.note) : undefined,
            recordedBy: data.recordedBy ? String(data.recordedBy) : undefined,
            parentAcknowledgedAt: data.parentAcknowledgedAt
              ? String(data.parentAcknowledgedAt)
              : undefined,
            parentAcknowledgedBy: data.parentAcknowledgedBy
              ? String(data.parentAcknowledgedBy)
              : undefined,
            synced: true,
          };
        });

        if (cloudInitializedRef.current.att) {
          snap.docChanges().forEach((change) => {
            if (change.type === 'added' || change.type === 'modified') {
              const data = change.doc.data();
              if (data.status === AttendanceStatus.Absent) {
                sendBrowserAlert({
                  title: 'Peringatan Kehadiran: Alpha',
                  body: `Tercatat Alpha pada ${String(data.date || '')}. Silakan klarifikasi ke Wali Kelas.`,
                  tag: `cloud-alpha-${change.doc.id}`,
                });
              }
            }
          });
        }
        cloudInitializedRef.current.att = true;

        setAttendance((prev) => {
          const map = new Map<string, AttendanceRecord>(
            prev.map((r) => [`${r.studentId}_${r.date}`, r])
          );
          incoming.forEach((r) => {
            const key = `${r.studentId}_${r.date}`;
            map.set(key, { ...map.get(key), ...r });
          });
          return Array.from(map.values());
        });
        setLastCloudSyncedAt(new Date().toISOString());
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, attendancePath);
      }
    );

    const unsubLeaves = onSnapshot(
      query(collection(db, leavesPath), limit(100)),
      (snap) => {
        if (snap.empty) return;
        const incoming: LeaveRequest[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            studentId: String(data.studentId || ''),
            date: String(data.date || ''),
            startDate: data.startDate ? String(data.startDate) : String(data.date || ''),
            endDate: data.endDate ? String(data.endDate) : String(data.date || ''),
            type: data.type === 'Sick' ? 'Sick' : 'Permit',
            reason: String(data.reason || ''),
            submittedBy: String(data.submittedBy || ''),
            submittedAt: toIsoString(data.createdAt),
            status:
              data.status === 'Approved' || data.status === 'Rejected' ? data.status : 'Pending',
            teacherNote: data.teacherNote ? String(data.teacherNote) : undefined,
            reviewedBy: data.reviewedBy ? String(data.reviewedBy) : undefined,
          };
        });
        setLeaveRequests((prev) => {
          const map = new Map<string, LeaveRequest>(prev.map((l) => [l.id, l]));
          incoming.forEach((l) => map.set(l.id, { ...map.get(l.id), ...l }));
          return Array.from(map.values()).sort((a, b) =>
            b.submittedAt.localeCompare(a.submittedAt)
          );
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, leavesPath);
      }
    );

    const unsubMessages = onSnapshot(
      query(collection(db, messagesPath), limit(100)),
      (snap) => {
        if (snap.empty) {
          cloudInitializedRef.current.msg = true;
          return;
        }
        const incoming: TeacherParentMessage[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            studentId: String(data.studentId || ''),
            date: String(data.date || ''),
            senderRole: (data.senderRole as TeacherParentMessage['senderRole']) || 'Teacher',
            senderName: String(data.senderName || ''),
            message: String(data.message || ''),
            recipient:
              data.recipient === 'teacher' || data.recipient === 'student' || data.recipient === 'all'
                ? data.recipient
                : undefined,
            createdAt: toIsoString(data.createdAt),
            read: Boolean(data.read),
          };
        });

        if (cloudInitializedRef.current.msg) {
          snap.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const data = change.doc.data();
              if (data.senderRole !== 'Parent' && !data.read) {
                sendBrowserAlert({
                  title: `Pesan dari ${String(data.senderName || 'Sekolah')}`,
                  body: String(data.message || '').slice(0, 120),
                  tag: `cloud-msg-${change.doc.id}`,
                });
              }
            }
          });
        }
        cloudInitializedRef.current.msg = true;

        setMessages((prev) => {
          const map = new Map<string, TeacherParentMessage>(prev.map((m) => [m.id, m]));
          incoming.forEach((m) => map.set(m.id, m));
          return Array.from(map.values()).sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          );
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, messagesPath);
      }
    );

    return () => {
      unsubStudents();
      unsubAttendance();
      unsubLeaves();
      unsubMessages();
    };
  }, [authReady, firebaseUid, setAttendance, setLeaveRequests, setMessages, setStudents]);

  const clearIncomingNotice = useCallback(() => setLastIncomingNotice(null), []);

  const addStudent = useCallback(
    (studentData: Omit<Student, 'id'>): Student => {
      const existing = studentsRef.current.find(
        (s) => s.rollNumber.trim().toLowerCase() === studentData.rollNumber.trim().toLowerCase()
      );
      if (existing) return existing;

      const newStudent: Student = {
        ...studentData,
        id: `std-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      };
      setStudents((prev) => [...prev, newStudent]);
      emitEcosystemEvent({
        eventType: 'STUDENT_REGISTERED',
        student: newStudent,
        entityKey: newStudent.rollNumber,
        payload: {
          name: newStudent.name,
          nis: newStudent.rollNumber,
          className: newStudent.className || '',
          parentName: newStudent.parentName || '',
          parentContact: newStudent.parentContact || '',
        },
      });
      if (firebaseUser) {
        void ensureParentProfileDoc({
          uid: firebaseUser.uid,
          displayName: staffProfile.displayName,
          phone: staffProfile.phone,
          relation: staffProfile.relation,
          email: firebaseUser.email,
          schoolCode: ecosystemConfigRef.current.schoolCode,
        }).then(() => upsertCloudStudent(firebaseUser.uid, newStudent)).catch(() => {});
      }
      return newStudent;
    },
    [emitEcosystemEvent, firebaseUser, setStudents, staffProfile.displayName, staffProfile.phone, staffProfile.relation]
  );

  const updateStudent = useCallback(
    (id: string, updates: Partial<Student>) => {
      let merged: Student | undefined;
      setStudents((prev) =>
        prev.map((s) => {
          if (s.id === id) {
            merged = { ...s, ...updates };
            return merged;
          }
          return s;
        })
      );
      const target = merged || studentsRef.current.find((s) => s.id === id);
      if (target) {
        const finalStudent = { ...target, ...updates };
        emitEcosystemEvent({
          eventType: 'BIODATA_UPDATED',
          student: finalStudent,
          entityKey: 'profile',
          payload: {
            name: finalStudent.name,
            nis: finalStudent.rollNumber,
            nisn: finalStudent.nisn || '',
            className: finalStudent.className || '',
            parentName: finalStudent.parentName || '',
            parentContact: finalStudent.parentContact || '',
            address: finalStudent.address || '',
            rfidTag: finalStudent.rfidTag || '',
          },
        });
      }
    },
    [setStudents, emitEcosystemEvent]
  );

  const deleteStudent = useCallback(
    (id: string) => {
      const target = studentsRef.current.find((s) => s.id === id);
      if (target) {
        setDeletedStudents((prev) => (prev.some((x) => x.id === id) ? prev : [...prev, target]));
      }
      setStudents((prev) => prev.filter((s) => s.id !== id));
      if (firebaseUser) {
        void deleteCloudStudent(firebaseUser.uid, id).catch(() => {});
      }
    },
    [firebaseUser, setDeletedStudents, setStudents]
  );

  const acknowledgeAttendance = useCallback(
    (studentId: string, date: string, parentName: string) => {
      const nowIso = new Date().toISOString();
      setAttendance((prev) =>
        prev.map((rec) =>
          rec.studentId === studentId && rec.date === date
            ? {
                ...rec,
                parentAcknowledgedAt: nowIso,
                parentAcknowledgedBy: parentName,
              }
            : rec
        )
      );

      const student = studentsRef.current.find((s) => s.id === studentId);
      if (student) {
        emitEcosystemEvent({
          eventType: 'ATTENDANCE_ACKNOWLEDGED',
          student,
          entityKey: `${date}:ack`,
          payload: {
            date,
            acknowledgedAt: nowIso,
            acknowledgedBy: parentName,
          },
        });
      }
      if (firebaseUser) {
        void acknowledgeCloudAttendance(firebaseUser.uid, studentId, date, parentName, nowIso).catch(() => {});
      }
    },
    [emitEcosystemEvent, firebaseUser, setAttendance]
  );

  const markAttendance = useCallback(
    async (
      studentId: string,
      date: string,
      method: 'QR' | 'RFID' | 'FACE',
      options?: { ignoreScheduleWindow?: boolean }
    ) => {
      const now = new Date();
      const student = studentsRef.current.find(
        (s) => s.id === studentId || s.rfidTag === studentId || s.rollNumber === studentId
      );
      if (!student) return null;

      const existingRecord = attendanceRef.current.find((r) => r.studentId === student.id && r.date === date);
      let outcome = evaluateScanAttendance({
        student,
        existingRecord,
        date,
        method,
        now,
        timeSettings: generalSettings.timeSettings,
      });

      if (outcome.kind === 'error' && options?.ignoreScheduleWindow) {
        if (!existingRecord) {
          outcome = {
            kind: 'checkin',
            minutesLate: 0,
            record: {
              studentId: student.id,
              date,
              status: AttendanceStatus.Present,
              method,
              scanTime: now.toISOString(),
              minutesLate: 0,
              recordedBy: 'Aplikasi Orang Tua',
              synced: false,
            },
          };
        } else if (!existingRecord.pulangTime) {
          outcome = {
            kind: 'checkout',
            isEarly: false,
            record: {
              ...existingRecord,
              pulangTime: now.toISOString(),
              synced: false,
            },
          };
        }
      }

      if (outcome.kind === 'error') return outcome.message;
      if (outcome.kind === 'already') {
        return {
          student,
          record: outcome.record,
          alreadyRecorded: true,
          message: outcome.message,
        };
      }

      if (outcome.kind === 'checkout') {
        setAttendance((prev) =>
          prev.map((a) => (a.studentId === student.id && a.date === date ? outcome.record : a))
        );
        return { student, record: outcome.record, type: 'Pulang' as const, isEarly: outcome.isEarly };
      }

      setAttendance((prev) => [...prev, outcome.record]);
      return { student, late: outcome.minutesLate, record: outcome.record, type: 'Hadir' as const };
    },
    [generalSettings.timeSettings, setAttendance]
  );

  const setManualStatus = useCallback(
    (
      studentId: string,
      date: string,
      status: AttendanceStatus,
      note?: string,
      recordedBy?: string,
      attachmentDataUrl?: string,
      attachmentName?: string
    ) => {
      setAttendance((prev) => {
        const existingIdx = prev.findIndex((a) => a.studentId === studentId && a.date === date);
        const newRecord: AttendanceRecord = {
          studentId,
          date,
          status,
          method: 'MANUAL',
          synced: false,
          scanTime: status === AttendanceStatus.Absent ? undefined : new Date().toISOString(),
          note: note?.trim() || undefined,
          attachmentDataUrl: attachmentDataUrl || undefined,
          attachmentName: attachmentName || undefined,
          recordedBy: recordedBy || 'Orang Tua / Wali',
        };
        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = { ...updated[existingIdx], ...newRecord };
          return updated;
        }
        return [...prev, newRecord];
      });
    },
    [setAttendance]
  );

  const getAttendanceForDate = useCallback(
    (date: string): DailyAttendanceRow[] => {
      return students.map((student) => {
        const record = attendance.find((a) => a.studentId === student.id && a.date === date);
        return {
          student,
          status: record ? record.status : AttendanceStatus.Absent,
          scanTime: record?.scanTime,
          pulangTime: record?.pulangTime,
          minutesLate: record?.minutesLate,
          method: record?.method,
          note: record?.note,
          attachmentDataUrl: record?.attachmentDataUrl,
          attachmentName: record?.attachmentName,
          recordedBy: record?.recordedBy,
        };
      });
    },
    [students, attendance]
  );

  const submitLeaveRequest = useCallback(
    (input: {
      studentId: string;
      date: string;
      startDate?: string;
      endDate?: string;
      type: 'Sick' | 'Permit';
      reason: string;
      attachmentDataUrl?: string;
      attachmentName?: string;
      submittedBy: string;
    }) => {
      const cleanStart = (input.startDate || input.date).trim();
      const cleanEnd = (input.endDate || cleanStart).trim();

      const newReq: LeaveRequest = {
        id: `lr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studentId: input.studentId,
        date: cleanStart,
        startDate: cleanStart,
        endDate: cleanEnd,
        type: input.type,
        reason: input.reason.trim(),
        attachmentDataUrl: input.attachmentDataUrl,
        attachmentName: input.attachmentName,
        submittedBy: input.submittedBy.trim() || 'Orang Tua / Wali',
        submittedAt: new Date().toISOString(),
        status: 'Pending',
      };
      setLeaveRequests((prev) => [newReq, ...prev]);

      const student = studentsRef.current.find((s) => s.id === input.studentId);
      if (student) {
        emitEcosystemEvent({
          eventType: 'LEAVE_SUBMITTED',
          student,
          entityKey: newReq.id,
          payload: {
            requestId: newReq.id,
            type: newReq.type,
            startDate: newReq.startDate,
            endDate: newReq.endDate,
            reason: newReq.reason,
            attachmentName: newReq.attachmentName || '',
            hasAttachment: Boolean(newReq.attachmentDataUrl),
            submittedBy: newReq.submittedBy,
            status: newReq.status,
          },
        });
      }

      if (firebaseUser) {
        void ensureParentProfileDoc({
          uid: firebaseUser.uid,
          displayName: staffProfile.displayName,
          phone: staffProfile.phone,
          relation: staffProfile.relation,
          email: firebaseUser.email,
          schoolCode: ecosystemConfigRef.current.schoolCode,
        }).then(() => createCloudLeave(firebaseUser.uid, newReq)).catch(() => {});
      }

      return newReq;
    },
    [emitEcosystemEvent, firebaseUser, setLeaveRequests, staffProfile.displayName, staffProfile.phone, staffProfile.relation]
  );

  const sendTeacherParentMessage = useCallback(
    (input: {
      studentId: string;
      date: string;
      senderRole: TeacherParentMessage['senderRole'];
      senderName: string;
      message: string;
      recipient?: TeacherParentMessage['recipient'];
    }) => {
      const newMsg: TeacherParentMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        studentId: input.studentId,
        date: input.date,
        senderRole: input.senderRole,
        senderName: input.senderName,
        message: input.message.trim(),
        recipient: input.recipient || 'teacher',
        createdAt: new Date().toISOString(),
        read: input.senderRole === 'Parent',
      };
      setMessages((prev) => [newMsg, ...prev]);

      const student = studentsRef.current.find((s) => s.id === input.studentId);
      if (student) {
        const isAlphaClarification = newMsg.message.startsWith('[Klarifikasi Alpha');
        emitEcosystemEvent({
          eventType: isAlphaClarification ? 'ALPHA_CLARIFIED' : 'MESSAGE_SENT',
          student,
          entityKey: newMsg.id,
          payload: {
            messageId: newMsg.id,
            date: newMsg.date,
            senderRole: newMsg.senderRole,
            senderName: newMsg.senderName,
            recipient: newMsg.recipient,
            message: newMsg.message,
          },
        });
      }
      if (firebaseUser) {
        void ensureParentProfileDoc({
          uid: firebaseUser.uid,
          displayName: staffProfile.displayName,
          phone: staffProfile.phone,
          relation: staffProfile.relation,
          email: firebaseUser.email,
          schoolCode: ecosystemConfigRef.current.schoolCode,
        }).then(() => createCloudMessage(firebaseUser.uid, newMsg)).catch(() => {});
      }
      return newMsg;
    },
    [emitEcosystemEvent, firebaseUser, setMessages, staffProfile.displayName, staffProfile.phone, staffProfile.relation]
  );

  const markMessagesRead = useCallback(
    (studentId: string) => {
      const toMark: string[] = [];
      setMessages((prev) => {
        const hasUnread = prev.some((m) => m.studentId === studentId && !m.read && m.senderRole !== 'Parent');
        if (!hasUnread) return prev;
        return prev.map((m) => {
          if (m.studentId === studentId && !m.read) {
            toMark.push(m.id);
            return { ...m, read: true };
          }
          return m;
        });
      });
      if (firebaseUser && toMark.length > 0) {
        toMark.slice(0, 20).forEach((id) => {
          void markCloudMessageRead(firebaseUser.uid, id).catch(() => {});
        });
      }
    },
    [firebaseUser, setMessages]
  );

  const notifyParentProfileUpdated = useCallback(
    (params: { student: Student; parentName: string; parentContact: string; relation: string }) => {
      const cleanPhone = params.parentContact ? formatWhatsappPhoneNumber(params.parentContact) : '';
      setStudents((prev) =>
        prev.map((s) => ({
          ...s,
          parentName: params.parentName,
          parentContact: cleanPhone || s.parentContact,
        }))
      );
      emitEcosystemEvent({
        eventType: 'PARENT_PROFILE_UPDATED',
        student: params.student,
        entityKey: 'parent-profile',
        payload: {
          parentName: params.parentName,
          parentContact: cleanPhone,
          relation: params.relation,
        },
      });
    },
    [emitEcosystemEvent, setStudents]
  );

  const syncEcosystemNow = useCallback(async () => {
    const pending = ecosystemOutboxRef.current.filter((e) => e.status === 'pending');
    if (pending.length === 0) {
      return { success: true, syncedCount: 0, message: 'Seluruh data orang tua sudah tersinkronisasi.' };
    }

    setIsSyncing(true);
    try {
      if (ecosystemConfigRef.current.broadcastBridgeEnabled) {
        pending.forEach((evt) => publishEcosystemBroadcast(evt));
      }

      if (!ecosystemConfigRef.current.hubToken.trim()) {
        return {
          success: false,
          syncedCount: 0,
          message: `${pending.length} event disiarkan via Jembatan Lokal (${ECOSYSTEM_SOURCE_APP}). Isi Token Hub untuk sinkronisasi cloud otomatis ke Aplikasi Siswa, Guru Kelas, dan Operator.`,
        };
      }

      const pushRes = await pushEventsToCloudHub(pending);
      if (pushRes.ok) {
        const nowIso = new Date().toISOString();
        setEcosystemOutbox((prev) =>
          markOutboxEventsSynced(
            prev,
            pending.map((p) => p.id),
            nowIso
          )
        );
        setEcosystemConfig((prev) => ({
          ...prev,
          lastSyncedAt: nowIso,
          lastSyncError: undefined,
        }));
        return {
          success: true,
          syncedCount: pending.length,
          message: `${pending.length} pembaruan orang tua berhasil disinkronkan ke Hub Ekosistem.`,
        };
      }

      setEcosystemOutbox((prev) =>
        markOutboxEventsAttempted(
          prev,
          pending.map((p) => p.id)
        )
      );
      setEcosystemConfig((prev) => ({
        ...prev,
        lastSyncError: pushRes.error,
      }));
      return {
        success: false,
        syncedCount: 0,
        message: pushRes.error || 'Gagal menyinkronkan ke Hub Ekosistem.',
      };
    } finally {
      setIsSyncing(false);
    }
  }, [pushEventsToCloudHub, setEcosystemConfig, setEcosystemOutbox]);

  const pullEcosystemUpdates = useCallback(async () => {
    const cfg = ecosystemConfigRef.current;
    const hubUrl = cfg.hubUrl.trim().replace(/\/$/, '');
    if (!hubUrl || !cfg.hubToken.trim()) {
      return {
        success: false,
        appliedCount: 0,
        message: 'Isi URL Hub dan Token Sinkronisasi Sekolah terlebih dahulu, atau gunakan Impor Paket JSON.',
      };
    }
    if (!navigator.onLine) {
      return { success: false, appliedCount: 0, message: 'Perangkat sedang offline.' };
    }

    setIsSyncing(true);
    try {
      const res = await fetch(
        `${hubUrl}/api/v2/ecosystem/pull?schoolCode=${encodeURIComponent(cfg.schoolCode || 'SDN4KRO')}`,
        {
          headers: {
            Authorization: `Bearer ${cfg.hubToken.trim()}`,
          },
        }
      );
      if (!res.ok) {
        return { success: false, appliedCount: 0, message: `Server Hub merespons ${res.status}.` };
      }
      const data = await res.json();
      const deltas: IncomingEcosystemDelta[] = Array.isArray(data?.deltas) ? data.deltas : [];
      let appliedCount = 0;

      let snapshot = {
        students: studentsRef.current,
        attendance: attendanceRef.current,
        leaveRequests: leaveRequestsRef.current,
        messages: messagesRef.current,
        generalSettings: generalSettingsRef.current,
      };

      for (const delta of deltas) {
        const appliedRes = applyIncomingEcosystemDelta(snapshot, delta, cfg.schoolCode);
        if (appliedRes.applied) {
          snapshot = appliedRes.state;
          appliedCount++;
        }
      }

      if (appliedCount > 0) {
        setStudents(snapshot.students);
        setAttendance(snapshot.attendance);
        setLeaveRequests(snapshot.leaveRequests);
        setMessages(snapshot.messages);
        setGeneralSettings(snapshot.generalSettings);
      }

      const nowIso = new Date().toISOString();
      setEcosystemConfig((prev) => ({
        ...prev,
        lastSyncedAt: nowIso,
        lastSyncError: undefined,
      }));
      return {
        success: true,
        appliedCount,
        message:
          appliedCount > 0
            ? `${appliedCount} pembaruan dari Aplikasi Siswa, Guru Kelas, atau Operator berhasil diterapkan.`
            : 'Tidak ada pembaruan baru dari aplikasi lain.',
      };
    } catch {
      return {
        success: false,
        appliedCount: 0,
        message: 'Gagal menghubungi server Hub Ekosistem.',
      };
    } finally {
      setIsSyncing(false);
    }
  }, [setAttendance, setEcosystemConfig, setGeneralSettings, setLeaveRequests, setMessages, setStudents]);

  const exportEcosystemManifest = useCallback(
    async (activeStudent?: Student) => {
      const manifest = buildEcosystemManifest({
        config: ecosystemConfigRef.current,
        activeStudent,
        students: studentsRef.current,
        attendance: attendanceRef.current,
        leaveRequests: leaveRequestsRef.current,
        messages: messagesRef.current,
        outbox: ecosystemOutboxRef.current,
        generalSettings: generalSettingsRef.current,
      });
      const suffix = activeStudent ? `nis_${activeStudent.rollNumber}` : 'all';
      return saveAndShareFile({
        filename: `hadirku_ortu_integrasi_${suffix}_${new Date().toISOString().split('T')[0]}.json`,
        mimeType: 'application/json',
        textContent: JSON.stringify(manifest, null, 2),
        dialogTitle: 'Ekspor Paket Integrasi Orang Tua (.JSON)',
      });
    },
    []
  );

  const importEcosystemManifest = useCallback(
    (jsonData: string): { success: boolean; message: string } => {
      try {
        const parsed = JSON.parse(jsonData) as Partial<BackupData> & {
          schoolCode?: string;
          sourceApp?: string;
          timeSettings?: GeneralSettings['timeSettings'];
        };

        if (parsed.schoolCode && parsed.schoolCode.toUpperCase() !== ecosystemConfigRef.current.schoolCode.toUpperCase()) {
          return {
            success: false,
            message: `Kode sekolah tidak cocok (${parsed.schoolCode}). Harus ${ecosystemConfigRef.current.schoolCode}.`,
          };
        }

        let importedCount = 0;

        if (Array.isArray(parsed.students) && parsed.students.length > 0) {
          setStudents((prev) => {
            const byNis = new Map<string, Student>(prev.map((s) => [s.rollNumber.toLowerCase(), s]));
            for (const incoming of parsed.students!) {
              const key = incoming.rollNumber.toLowerCase();
              const existing = byNis.get(key);
              if (existing) {
                byNis.set(key, { ...existing, ...incoming, id: existing.id });
              } else {
                byNis.set(key, incoming);
              }
              importedCount++;
            }
            return Array.from(byNis.values());
          });
        }

        if (Array.isArray(parsed.attendance) && parsed.attendance.length > 0) {
          setAttendance((prev) => {
            const map = new Map<string, AttendanceRecord>(prev.map((a) => [`${a.studentId}:${a.date}`, a]));
            for (const incoming of parsed.attendance!) {
              const existing = map.get(`${incoming.studentId}:${incoming.date}`);
              map.set(
                `${incoming.studentId}:${incoming.date}`,
                existing ? { ...existing, ...incoming } : incoming
              );
              importedCount++;
            }
            return Array.from(map.values());
          });
        }

        if (Array.isArray(parsed.leaveRequests) && parsed.leaveRequests.length > 0) {
          setLeaveRequests((prev) => {
            const map = new Map(prev.map((l) => [l.id, l]));
            for (const incoming of parsed.leaveRequests!) {
              map.set(incoming.id, incoming);
              importedCount++;
            }
            return Array.from(map.values());
          });
        }

        if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
          setMessages((prev) => {
            const map = new Map(prev.map((m) => [m.id, m]));
            for (const incoming of parsed.messages!) {
              if (!map.has(incoming.id)) {
                map.set(incoming.id, incoming);
                importedCount++;
              }
            }
            return Array.from(map.values());
          });
        }

        if (parsed.timeSettings) {
          setGeneralSettings((prev) => ({
            ...prev,
            timeSettings: { ...prev.timeSettings!, ...parsed.timeSettings },
          }));
        }

        return {
          success: true,
          message: `Paket integrasi berhasil diimpor (${importedCount} data diperbarui dari ${parsed.sourceApp || 'aplikasi sekolah'}).`,
        };
      } catch {
        return { success: false, message: 'Format file JSON tidak valid atau rusak.' };
      }
    },
    [setAttendance, setGeneralSettings, setLeaveRequests, setMessages, setStudents]
  );

  const clearSyncedOutbox = useCallback(() => {
    setEcosystemOutbox((prev) => prev.filter((e) => e.status === 'pending'));
  }, [setEcosystemOutbox]);

  const clearStudentDatabase = useCallback(() => {
    setStudents([]);
    setDeletedStudents([]);
    setAttendance([]);
    setLeaveRequests([]);
    setMessages([]);
    setEcosystemOutbox([]);
  }, [setAttendance, setDeletedStudents, setEcosystemOutbox, setLeaveRequests, setMessages, setStudents]);

  const pushAllToCloud = useCallback(async () => {
    if (!firebaseUser) {
      return {
        success: false,
        count: 0,
        message: 'Masuk dengan akun Google terlebih dahulu untuk mengaktifkan sinkronisasi cloud Firebase.',
      };
    }
    setCloudSyncStatus('syncing');
    try {
      const count = await pushLocalDataToCloud({
        uid: firebaseUser.uid,
        displayName: staffProfile.displayName,
        phone: staffProfile.phone,
        relation: staffProfile.relation,
        email: firebaseUser.email,
        schoolCode: ecosystemConfigRef.current.schoolCode,
        students: studentsRef.current,
        attendance: attendanceRef.current,
        leaveRequests: leaveRequestsRef.current,
        messages: messagesRef.current,
      });
      const nowIso = new Date().toISOString();
      setLastCloudSyncedAt(nowIso);
      setCloudSyncStatus('connected');
      return {
        success: true,
        count,
        message:
          count > 0
            ? `${count} data orang tua berhasil disinkronkan ke Firebase Cloud.`
            : 'Profil terhubung ke Firebase Cloud (belum ada data anak untuk diunggah).',
      };
    } catch {
      setCloudSyncStatus('connected');
      return {
        success: false,
        count: 0,
        message: 'Sinkronisasi ke Firebase gagal. Periksa koneksi internet Anda.',
      };
    }
  }, [firebaseUser, staffProfile.displayName, staffProfile.phone, staffProfile.relation]);

  const loadParentDemoData = useCallback((): ParentDemoDataset => {
    const demo = createParentDemoDataset();
    setStudents(demo.students);
    setAttendance(demo.attendance);
    setLeaveRequests(demo.leaveRequests);
    setMessages(demo.messages);
    setEcosystemOutbox(demo.outbox);
    setGeneralSettings((prev) => ({
      ...prev,
      ...demo.teachers,
    }));
    return demo;
  }, [setAttendance, setEcosystemOutbox, setGeneralSettings, setLeaveRequests, setMessages, setStudents]);

  const exportDatabase = useCallback(async () => {
    const data: BackupData = {
      version: 6,
      timestamp: new Date().toISOString(),
      students,
      attendance,
      deletedStudents,
      leaveRequests,
      messages,
      generalSettings,
      apiConfig,
      ecosystemConfig,
    };
    return saveAndShareFile({
      filename: `hadirku_orangtua_backup_${new Date().toISOString().split('T')[0]}.json`,
      mimeType: 'application/json',
      textContent: JSON.stringify(data, null, 2),
      dialogTitle: 'Simpan Backup Data Orang Tua (.JSON)',
    });
  }, [apiConfig, attendance, deletedStudents, ecosystemConfig, generalSettings, leaveRequests, messages, students]);

  const value = useMemo(
    () => ({
      students,
      setStudents,
      deletedStudents,
      setDeletedStudents,
      attendance,
      setAttendance,
      leaveRequests,
      messages,
      apiConfig,
      setApiConfig,
      generalSettings,
      setGeneralSettings,
      lastSavedAt,
      addStudent,
      updateStudent,
      deleteStudent,
      acknowledgeAttendance,
      markAttendance,
      setManualStatus,
      getAttendanceForDate,
      submitLeaveRequest,
      sendTeacherParentMessage,
      markMessagesRead,
      notifyParentProfileUpdated,
      clearStudentDatabase,
      loadParentDemoData,
      exportDatabase,
      importEcosystemManifest,
      isSyncing,
      ecosystemConfig,
      setEcosystemConfig,
      ecosystemOutbox,
      pendingOutboxCount,
      lastIncomingNotice,
      clearIncomingNotice,
      syncEcosystemNow,
      pullEcosystemUpdates,
      exportEcosystemManifest,
      clearSyncedOutbox,
      cloudSyncStatus,
      lastCloudSyncedAt,
      pushAllToCloud,
    }),
    [
      students,
      setStudents,
      deletedStudents,
      setDeletedStudents,
      attendance,
      setAttendance,
      leaveRequests,
      messages,
      apiConfig,
      setApiConfig,
      generalSettings,
      setGeneralSettings,
      lastSavedAt,
      addStudent,
      updateStudent,
      deleteStudent,
      acknowledgeAttendance,
      markAttendance,
      setManualStatus,
      getAttendanceForDate,
      submitLeaveRequest,
      sendTeacherParentMessage,
      markMessagesRead,
      notifyParentProfileUpdated,
      clearStudentDatabase,
      loadParentDemoData,
      exportDatabase,
      importEcosystemManifest,
      isSyncing,
      ecosystemConfig,
      setEcosystemConfig,
      ecosystemOutbox,
      pendingOutboxCount,
      lastIncomingNotice,
      clearIncomingNotice,
      syncEcosystemNow,
      pullEcosystemUpdates,
      exportEcosystemManifest,
      clearSyncedOutbox,
      cloudSyncStatus,
      lastCloudSyncedAt,
      pushAllToCloud,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
};

const useData = () => {
  const context = useContext(DataContext);
  if (!context) throw new Error('useData must be used within DataProvider');
  return context;
};

export { useData };
