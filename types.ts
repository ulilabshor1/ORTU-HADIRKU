export enum AttendanceStatus {
  Present = 'Present',
  Absent = 'Absent',
  Sick = 'Sick',
  Permit = 'Permit',
}

export interface Student {
  id: string;
  name: string;
  rollNumber: string;
  nisn?: string;
  customId?: string;
  className?: string;
  gender?: 'L' | 'P';
  birthPlace?: string;
  birthDate?: string;
  address?: string;
  fatherName?: string;
  motherName?: string;
  parentName?: string;
  parentContact?: string;
  rfidTag?: string;
  profilePicture?: string;
  faceDescriptor?: number[];
}

export interface AttendanceRecord {
  studentId: string;
  status: AttendanceStatus;
  date: string;
  method: 'QR' | 'RFID' | 'FACE' | 'MANUAL';
  scanTime?: string;
  pulangTime?: string;
  minutesLate?: number;
  note?: string;
  attachmentDataUrl?: string;
  attachmentName?: string;
  recordedBy?: string;
  synced?: boolean;
  parentAcknowledgedAt?: string;
  parentAcknowledgedBy?: string;
}

export interface LeaveRequest {
  id: string;
  studentId: string;
  date: string;
  startDate?: string;
  endDate?: string;
  type: 'Sick' | 'Permit';
  reason: string;
  attachmentDataUrl?: string;
  attachmentName?: string;
  submittedBy: string;
  submittedAt: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  reviewedBy?: string;
  reviewedAt?: string;
  teacherNote?: string;
}

export type MessageSenderRole = 'Teacher' | 'Parent' | 'Student' | 'Operator';

export interface TeacherParentMessage {
  id: string;
  studentId: string;
  date: string;
  senderRole: MessageSenderRole;
  senderName: string;
  message: string;
  recipient?: 'teacher' | 'student' | 'all';
  createdAt: string;
  read?: boolean;
}

export interface RegisteredAccount {
  id: string;
  username: string;
  fullName: string;
  role: 'parent' | 'student' | 'admin' | 'teacher';
  assignedClass: string;
  phone?: string;
  relation?: 'Ayah' | 'Ibu' | 'Wali';
  studentId?: string;
  linkedStudentIds?: string[];
  nis?: string;
  password: string;
  securityQuestion: string;
  securityAnswer: string;
  createdAt: string;
}

export interface ApiConfig {
  baseUrl: string;
  enabled: boolean;
  apiKey?: string;
  hubUrl?: string;
  hubToken?: string;
  autoHubSync?: boolean;
}

export interface NotificationSettings {
  autoNotify: boolean;
  method: 'WhatsApp' | 'Webhook' | 'Telegram';
  apiKey?: string;
  apiEndpoint?: string;
  targetDevice?: string;
  arrivalAlert?: boolean;
  departureAlert?: boolean;
  lateAlert?: boolean;
  leaveAlert?: boolean;
}

export interface PrinterSettings {
  autoPrintSlip: boolean;
  autoSavePdf: boolean;
  slipTitle: string;
  printerType: 'standard' | 'thermal';
}

export interface Teacher {
  name: string;
  nip: string;
  className?: string;
  phone?: string;
}

export interface TimeSettings {
  startAttendance: string;
  onTimeEnd: string;
  lateEndLimit: string;
  returnEarlyStart: string;
  returnLimit: string;
  onTimePulangStart: string;
  onTimePulangStartClass12: string;
}

export interface GeneralSettings {
  schoolName: string;
  shortName: string;
  tagline: string;
  principalName?: string;
  principalNip?: string;
  teacher1?: Teacher;
  teacher2?: Teacher;
  teacher3?: Teacher;
  teacher4?: Teacher;
  teacher5?: Teacher;
  teacher6?: Teacher;
  teacher7?: Teacher;
  teacher8?: Teacher;
  teacher9?: Teacher;
  teacher10?: Teacher;
  schoolLogoUrl?: string;
  appLogoUrl?: string;
  govtLogoUrl?: string;
  notifications?: NotificationSettings;
  printer?: PrinterSettings;
  timeSettings?: TimeSettings;
}

export interface BackupData {
  version: number;
  timestamp: string;
  students: Student[];
  attendance: AttendanceRecord[];
  deletedStudents?: Student[];
  leaveRequests?: LeaveRequest[];
  messages?: TeacherParentMessage[];
  generalSettings?: GeneralSettings;
  apiConfig?: ApiConfig;
  ecosystemConfig?: EcosystemIntegrationConfig;
}

export type EcosystemSourceApp =
  | 'parent-app'
  | 'hadirku-student-app'
  | 'teacher-app'
  | 'operator-app';

export type EcosystemTargetApp = EcosystemSourceApp;

export type EcosystemEventType =
  | 'STUDENT_REGISTERED'
  | 'BIODATA_UPDATED'
  | 'FACE_ENROLLED'
  | 'ATTENDANCE_CHECKIN'
  | 'ATTENDANCE_CHECKOUT'
  | 'ATTENDANCE_ACKNOWLEDGED'
  | 'LEAVE_SUBMITTED'
  | 'ALPHA_CLARIFIED'
  | 'MESSAGE_SENT'
  | 'PARENT_PROFILE_UPDATED';

export type IncomingEcosystemEventType =
  | 'STUDENT_REGISTERED'
  | 'BIODATA_UPDATED'
  | 'FACE_ENROLLED'
  | 'ATTENDANCE_CHECKIN'
  | 'ATTENDANCE_CHECKOUT'
  | 'LEAVE_SUBMITTED'
  | 'LEAVE_REVIEWED'
  | 'ALPHA_CLARIFIED'
  | 'MESSAGE_SENT'
  | 'TEACHER_PARENT_MESSAGE'
  | 'STUDENT_MASTER_UPDATED'
  | 'SCHOOL_SETTINGS_UPDATED';

export interface EcosystemIntegrationConfig {
  schemaVersion: '2.0';
  schoolCode: string;
  schoolName: string;
  hubUrl: string;
  hubToken: string;
  autoSyncEnabled: boolean;
  broadcastBridgeEnabled: boolean;
  targets: {
    studentApp: boolean;
    parentApp: boolean;
    teacherApp: boolean;
    operatorApp: boolean;
  };
  lastSyncedAt?: string;
  lastSyncError?: string;
}

export interface EcosystemSyncEvent {
  id: string;
  schemaVersion: '2.0';
  sourceApp: EcosystemSourceApp;
  schoolCode: string;
  eventType: EcosystemEventType;
  targetApps: EcosystemTargetApp[];
  studentId: string;
  nis: string;
  className: string;
  idempotencyKey: string;
  createdAt: string;
  payload: Record<string, unknown>;
  status: 'pending' | 'synced';
  syncedAt?: string;
  attempts: number;
}

export interface IncomingEcosystemDelta {
  id: string;
  sourceApp: EcosystemSourceApp;
  schoolCode: string;
  eventType: IncomingEcosystemEventType;
  studentId?: string;
  nis?: string;
  className?: string;
  createdAt: string;
  payload: Record<string, unknown>;
}
