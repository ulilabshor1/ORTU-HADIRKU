import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../src/firebase';
import { AttendanceRecord, LeaveRequest, Student, TeacherParentMessage } from '../types';
import {
  buildAttendanceDocId,
  sanitizeAttendancePayload,
  sanitizeFirestoreId,
  sanitizeLeavePayload,
  sanitizeMessagePayload,
  sanitizeParentUserPayload,
  sanitizeStudentPayload,
} from './firebaseSync';

export async function ensureParentProfileDoc(params: {
  uid: string;
  displayName: string;
  phone?: string;
  relation?: 'Ayah' | 'Ibu' | 'Wali';
  schoolCode?: string;
  email?: string | null;
}): Promise<void> {
  const userId = sanitizeFirestoreId(params.uid, 'user');
  const path = `users/${userId}`;
  const ref = doc(db, 'users', userId);
  try {
    const snap = await getDoc(ref);
    const payload = sanitizeParentUserPayload({ ...params, uid: userId });
    if (!snap.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName: payload.displayName,
        relation: payload.relation,
        schoolCode: payload.schoolCode,
        ...(payload.phone ? { phone: payload.phone } : {}),
        ...(payload.email ? { email: payload.email } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertCloudStudent(uid: string, student: Student): Promise<void> {
  const userId = sanitizeFirestoreId(uid, 'user');
  const studentId = sanitizeFirestoreId(student.id, 'stu');
  const path = `users/${userId}/students/${studentId}`;
  try {
    const ref = doc(db, 'users', userId, 'students', studentId);
    const payload = sanitizeStudentPayload(userId, student);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: payload.name,
        rollNumber: payload.rollNumber,
        className: payload.className,
        ...(payload.nisn ? { nisn: payload.nisn } : {}),
        ...(payload.gender ? { gender: payload.gender } : {}),
        ...(payload.parentName ? { parentName: payload.parentName } : {}),
        ...(payload.parentContact ? { parentContact: payload.parentContact } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCloudStudent(uid: string, studentIdRaw: string): Promise<void> {
  const userId = sanitizeFirestoreId(uid, 'user');
  const studentId = sanitizeFirestoreId(studentIdRaw, 'stu');
  const path = `users/${userId}/students/${studentId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'students', studentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertCloudAttendance(uid: string, record: AttendanceRecord): Promise<void> {
  const userId = sanitizeFirestoreId(uid, 'user');
  const recordId = buildAttendanceDocId(record.studentId, record.date);
  const path = `users/${userId}/attendance/${recordId}`;
  try {
    const ref = doc(db, 'users', userId, 'attendance', recordId);
    const payload = sanitizeAttendancePayload(userId, record);
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        status: payload.status,
        method: payload.method,
        ...(payload.scanTime ? { scanTime: payload.scanTime } : {}),
        ...(payload.pulangTime ? { pulangTime: payload.pulangTime } : {}),
        ...(payload.minutesLate !== undefined ? { minutesLate: payload.minutesLate } : {}),
        ...(payload.note ? { note: payload.note } : {}),
        ...(payload.recordedBy ? { recordedBy: payload.recordedBy } : {}),
        ...(payload.parentAcknowledgedAt ? { parentAcknowledgedAt: payload.parentAcknowledgedAt } : {}),
        ...(payload.parentAcknowledgedBy ? { parentAcknowledgedBy: payload.parentAcknowledgedBy } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function acknowledgeCloudAttendance(
  uid: string,
  studentIdRaw: string,
  date: string,
  parentName: string,
  acknowledgedAt: string
): Promise<void> {
  const userId = sanitizeFirestoreId(uid, 'user');
  const recordId = buildAttendanceDocId(studentIdRaw, date);
  const path = `users/${userId}/attendance/${recordId}`;
  try {
    const ref = doc(db, 'users', userId, 'attendance', recordId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      parentAcknowledgedAt: acknowledgedAt.slice(0, 40),
      parentAcknowledgedBy: parentName.trim().slice(0, 100),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCloudLeave(uid: string, leave: LeaveRequest): Promise<void> {
  const userId = sanitizeFirestoreId(uid, 'user');
  const leaveId = sanitizeFirestoreId(leave.id, 'lr');
  const path = `users/${userId}/leaveRequests/${leaveId}`;
  try {
    const payload = sanitizeLeavePayload(userId, { ...leave, status: 'Pending' });
    await setDoc(doc(db, 'users', userId, 'leaveRequests', leaveId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createCloudMessage(uid: string, msg: TeacherParentMessage): Promise<void> {
  const userId = sanitizeFirestoreId(uid, 'user');
  const msgId = sanitizeFirestoreId(msg.id, 'msg');
  const path = `users/${userId}/messages/${msgId}`;
  try {
    const payload = sanitizeMessagePayload(userId, msg);
    await setDoc(doc(db, 'users', userId, 'messages', msgId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markCloudMessageRead(uid: string, msgIdRaw: string): Promise<void> {
  const userId = sanitizeFirestoreId(uid, 'user');
  const msgId = sanitizeFirestoreId(msgIdRaw, 'msg');
  const path = `users/${userId}/messages/${msgId}`;
  try {
    const ref = doc(db, 'users', userId, 'messages', msgId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function pushLocalDataToCloud(params: {
  uid: string;
  displayName: string;
  phone?: string;
  relation?: 'Ayah' | 'Ibu' | 'Wali';
  email?: string | null;
  schoolCode?: string;
  students: Student[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  messages: TeacherParentMessage[];
}): Promise<number> {
  const userId = sanitizeFirestoreId(params.uid, 'user');
  await ensureParentProfileDoc({
    uid: userId,
    displayName: params.displayName,
    phone: params.phone,
    relation: params.relation,
    email: params.email,
    schoolCode: params.schoolCode,
  });

  // Cap total batched writes to respect Firestore limits & quota efficiency
  const studentsSlice = params.students.slice(0, 20);
  const attendanceSlice = params.attendance.slice(0, 120);
  const leaveSlice = params.leaveRequests.slice(0, 40);
  const msgSlice = params.messages.slice(0, 60);

  const batch = writeBatch(db);
  let count = 0;

  for (const s of studentsSlice) {
    const id = sanitizeFirestoreId(s.id, 'stu');
    batch.set(
      doc(collection(db, 'users', userId, 'students'), id),
      {
        ...sanitizeStudentPayload(userId, s),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    count++;
  }

  for (const r of attendanceSlice) {
    const id = buildAttendanceDocId(r.studentId, r.date);
    batch.set(
      doc(collection(db, 'users', userId, 'attendance'), id),
      {
        ...sanitizeAttendancePayload(userId, r),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    count++;
  }

  for (const l of leaveSlice) {
    if (l.status !== 'Pending') continue; // Terminal leave status cannot be overwritten on create
    const id = sanitizeFirestoreId(l.id, 'lr');
    batch.set(
      doc(collection(db, 'users', userId, 'leaveRequests'), id),
      {
        ...sanitizeLeavePayload(userId, l),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    count++;
  }

  for (const m of msgSlice) {
    const id = sanitizeFirestoreId(m.id, 'msg');
    batch.set(
      doc(collection(db, 'users', userId, 'messages'), id),
      {
        ...sanitizeMessagePayload(userId, m),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    count++;
  }

  if (count === 0) return 0;

  try {
    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${userId}`);
  }
}
