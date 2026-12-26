import {
  AttendanceRecord,
  AttendanceStatus,
  EcosystemSyncEvent,
  GeneralSettings,
  LeaveRequest,
  Student,
  TeacherParentMessage,
} from '../types';
import { getTodayDateString } from './dateUtils';

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getOffsetDateString(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return formatLocalDate(d);
}

export interface ParentDemoDataset {
  parentAccount: {
    fullName: string;
    phone: string;
    relation: 'Ayah' | 'Ibu' | 'Wali';
    username: string;
    password: string;
    nis: string;
  };
  students: Student[];
  attendance: AttendanceRecord[];
  leaveRequests: LeaveRequest[];
  messages: TeacherParentMessage[];
  outbox: EcosystemSyncEvent[];
  teachers: Partial<GeneralSettings>;
}

export function createParentDemoDataset(): ParentDemoDataset {
  const now = new Date();
  const today = getTodayDateString();
  const yesterday = getOffsetDateString(1);
  const twoDaysAgo = getOffsetDateString(2);
  const threeDaysAgo = getOffsetDateString(3);
  const fourDaysAgo = getOffsetDateString(4);
  const fiveDaysAgo = getOffsetDateString(5);

  const students: Student[] = [
    {
      id: 'std-parent-1',
      name: 'Ahmad Fauzi',
      rollNumber: '1001',
      nisn: '0184521001',
      className: '1A',
      gender: 'L',
      birthPlace: 'Grobogan',
      birthDate: '2019-04-12',
      address: 'Dusun Sembukan RT 02 RW 08, Desa Kronggen, Brati',
      fatherName: 'Bapak Hendra Wijaya',
      motherName: 'Ibu Sulastri',
      parentName: 'Bapak Hendra Wijaya',
      parentContact: '6281234561001',
      rfidTag: 'RF-1001',
    },
    {
      id: 'std-parent-2',
      name: 'Nadia Wijaya',
      rollNumber: '4001',
      nisn: '0154524001',
      className: '4A',
      gender: 'P',
      birthPlace: 'Grobogan',
      birthDate: '2016-06-10',
      address: 'Dusun Sembukan RT 02 RW 08, Desa Kronggen, Brati',
      fatherName: 'Bapak Hendra Wijaya',
      motherName: 'Ibu Sulastri',
      parentName: 'Bapak Hendra Wijaya',
      parentContact: '6281234561001',
      rfidTag: 'RF-4001',
    },
  ];

  // Generate current month + previous 2 months history for rich charts
  const historicalRecords: AttendanceRecord[] = [];
  for (let mOffset = 1; mOffset <= 3; mOffset++) {
    const refDate = new Date(now.getFullYear(), now.getMonth() - mOffset, 1);
    const yr = refDate.getFullYear();
    const mo = refDate.getMonth();
    const sampleDays = [3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 17, 18, 19, 20];

    sampleDays.forEach((dayNum, idx) => {
      const dateStr = `${yr}-${String(mo + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      // Ahmad Fauzi (1A)
      if (mOffset === 1 && idx === 6) {
        historicalRecords.push({
          studentId: 'std-parent-1',
          date: dateStr,
          status: AttendanceStatus.Sick,
          method: 'MANUAL',
          note: 'Demam ringan (surat dokter)',
          recordedBy: 'Ibu Sri Wahyuni, S.Pd',
          synced: true,
        });
      } else {
        const lateMins = idx === 3 ? 10 : 0;
        historicalRecords.push({
          studentId: 'std-parent-1',
          date: dateStr,
          status: AttendanceStatus.Present,
          method: 'FACE',
          scanTime: `${dateStr}T06:${String(50 + (idx % 9)).padStart(2, '0')}:00`,
          pulangTime: `${dateStr}T10:50:00`,
          minutesLate: lateMins,
          recordedBy: 'Aplikasi Siswa (Face Biometric)',
          synced: true,
          parentAcknowledgedAt: `${dateStr}T07:10:00`,
          parentAcknowledgedBy: 'Bapak Hendra Wijaya',
        });
      }

      // Nadia Wijaya (4A)
      if (mOffset === 2 && idx === 9) {
        historicalRecords.push({
          studentId: 'std-parent-2',
          date: dateStr,
          status: AttendanceStatus.Permit,
          method: 'MANUAL',
          note: 'Lomba literasi kecamatan',
          recordedBy: 'Bapak Ahmad Hidayat, S.Pd',
          synced: true,
        });
      } else {
        const lateMins = idx === 8 ? 14 : 0;
        historicalRecords.push({
          studentId: 'std-parent-2',
          date: dateStr,
          status: AttendanceStatus.Present,
          method: idx % 3 === 0 ? 'QR' : 'FACE',
          scanTime: `${dateStr}T07:${lateMins > 0 ? '29' : String(2 + (idx % 8)).padStart(2, '0')}:00`,
          pulangTime: `${dateStr}T12:18:00`,
          minutesLate: lateMins,
          recordedBy: 'Scanner Gerbang Utama',
          synced: true,
          parentAcknowledgedAt: `${dateStr}T07:20:00`,
          parentAcknowledgedBy: 'Bapak Hendra Wijaya',
        });
      }
    });
  }

  const attendance: AttendanceRecord[] = [
    ...historicalRecords,
    // Recent days for Ahmad Fauzi (1A)
    {
      studentId: 'std-parent-1',
      date: today,
      status: AttendanceStatus.Present,
      method: 'FACE',
      scanTime: `${today}T06:52:00`,
      minutesLate: 0,
      recordedBy: 'Aplikasi Siswa (Face Biometric)',
      synced: true,
    },
    {
      studentId: 'std-parent-1',
      date: yesterday,
      status: AttendanceStatus.Present,
      method: 'FACE',
      scanTime: `${yesterday}T07:02:00`,
      pulangTime: `${yesterday}T10:52:00`,
      minutesLate: 0,
      recordedBy: 'Aplikasi Siswa (Face Biometric)',
      synced: true,
      parentAcknowledgedAt: `${yesterday}T07:09:00`,
      parentAcknowledgedBy: 'Bapak Hendra Wijaya',
    },
    {
      studentId: 'std-parent-1',
      date: twoDaysAgo,
      status: AttendanceStatus.Present,
      method: 'QR',
      scanTime: `${twoDaysAgo}T07:23:00`,
      pulangTime: `${twoDaysAgo}T10:48:00`,
      minutesLate: 8,
      recordedBy: 'Scanner Gerbang Utama',
      synced: true,
      parentAcknowledgedAt: `${twoDaysAgo}T07:31:00`,
      parentAcknowledgedBy: 'Bapak Hendra Wijaya',
    },
    {
      studentId: 'std-parent-1',
      date: threeDaysAgo,
      status: AttendanceStatus.Sick,
      method: 'MANUAL',
      note: 'Flu ringan, istirahat di rumah',
      recordedBy: 'Ibu Sri Wahyuni, S.Pd',
      synced: true,
    },
    {
      studentId: 'std-parent-1',
      date: fourDaysAgo,
      status: AttendanceStatus.Absent,
      method: 'MANUAL',
      note: 'Belum ada keterangan dari rumah',
      recordedBy: 'Sistem Presensi',
      synced: true,
    },
    {
      studentId: 'std-parent-1',
      date: fiveDaysAgo,
      status: AttendanceStatus.Present,
      method: 'FACE',
      scanTime: `${fiveDaysAgo}T06:49:00`,
      pulangTime: `${fiveDaysAgo}T10:50:00`,
      minutesLate: 0,
      recordedBy: 'Aplikasi Siswa (Face Biometric)',
      synced: true,
      parentAcknowledgedAt: `${fiveDaysAgo}T07:05:00`,
      parentAcknowledgedBy: 'Bapak Hendra Wijaya',
    },

    // Recent days for Nadia Wijaya (4A)
    {
      studentId: 'std-parent-2',
      date: today,
      status: AttendanceStatus.Present,
      method: 'FACE',
      scanTime: `${today}T07:21:00`,
      minutesLate: 6,
      recordedBy: 'Aplikasi Siswa (Face Biometric)',
      synced: true,
    },
    {
      studentId: 'std-parent-2',
      date: yesterday,
      status: AttendanceStatus.Present,
      method: 'FACE',
      scanTime: `${yesterday}T06:58:00`,
      pulangTime: `${yesterday}T12:18:00`,
      minutesLate: 0,
      recordedBy: 'Face Biometric Kelas 4A',
      synced: true,
      parentAcknowledgedAt: `${yesterday}T07:08:00`,
      parentAcknowledgedBy: 'Bapak Hendra Wijaya',
    },
    {
      studentId: 'std-parent-2',
      date: twoDaysAgo,
      status: AttendanceStatus.Permit,
      method: 'MANUAL',
      note: 'Mengikuti kegiatan pramuka tingkat kecamatan',
      recordedBy: 'Bapak Ahmad Hidayat, S.Pd',
      synced: true,
    },
    {
      studentId: 'std-parent-2',
      date: threeDaysAgo,
      status: AttendanceStatus.Present,
      method: 'QR',
      scanTime: `${threeDaysAgo}T06:55:00`,
      pulangTime: `${threeDaysAgo}T12:20:00`,
      minutesLate: 0,
      recordedBy: 'Scanner Gerbang Utama',
      synced: true,
    },
  ];

  const leaveRequests: LeaveRequest[] = [
    {
      id: 'lr-parent-1',
      studentId: 'std-parent-1',
      date: threeDaysAgo,
      startDate: threeDaysAgo,
      endDate: threeDaysAgo,
      type: 'Sick',
      reason: 'Flu ringan dan demam, istirahat di rumah sesuai saran dokter.',
      submittedBy: 'Bapak Hendra Wijaya (Orang Tua)',
      submittedAt: `${threeDaysAgo}T06:18:00`,
      status: 'Approved',
      reviewedBy: 'Ibu Sri Wahyuni, S.Pd',
      reviewedAt: `${threeDaysAgo}T06:55:00`,
      teacherNote: 'Semoga lekas sembuh, materi latihan sudah dicatat.',
    },
    {
      id: 'lr-parent-2',
      studentId: 'std-parent-2',
      date: twoDaysAgo,
      startDate: twoDaysAgo,
      endDate: twoDaysAgo,
      type: 'Permit',
      reason: 'Mendampingi kegiatan lomba pramuka tingkat kecamatan.',
      submittedBy: 'Ibu Sulastri (Orang Tua)',
      submittedAt: `${twoDaysAgo}T06:10:00`,
      status: 'Approved',
      reviewedBy: 'Bapak Ahmad Hidayat, S.Pd',
      reviewedAt: `${twoDaysAgo}T07:05:00`,
      teacherNote: 'Disetujui. Semoga sukses mewakili SD Negeri 4 Kronggen.',
    },
  ];

  const messages: TeacherParentMessage[] = [
    {
      id: 'msg-parent-1',
      studentId: 'std-parent-1',
      date: today,
      senderRole: 'Teacher',
      senderName: 'Ibu Sri Wahyuni, S.Pd (Wali Kelas 1A)',
      message: 'Selamat pagi Bapak Hendra, ananda Ahmad Fauzi tiba tepat waktu pukul 06:52 WIB dan mengikuti literasi pagi dengan baik.',
      createdAt: `${today}T07:15:00`,
      read: false,
    },
    {
      id: 'msg-parent-2',
      studentId: 'std-parent-1',
      date: today,
      senderRole: 'Student',
      senderName: 'Ahmad Fauzi (Siswa)',
      message: 'Ayah, aku sudah sampai di sekolah dan sudah absen wajah di depan kelas.',
      createdAt: `${today}T06:54:00`,
      read: false,
    },
    {
      id: 'msg-parent-3',
      studentId: 'std-parent-1',
      date: yesterday,
      senderRole: 'Operator',
      senderName: 'Operator SD Negeri 4 Kronggen',
      message: 'Pengumuman: Hari Jumat kegiatan jalan sehat dimulai pukul 07:00 WIB. Mohon siswa mengenakan seragam olahraga.',
      createdAt: `${yesterday}T11:30:00`,
      read: true,
    },
    {
      id: 'msg-parent-4',
      studentId: 'std-parent-2',
      date: today,
      senderRole: 'Teacher',
      senderName: 'Bapak Ahmad Hidayat, S.Pd (Wali Kelas 4A)',
      message: 'Nadia hadir pukul 07:21 WIB (terlambat 6 menit). Mohon pengingat besok pagi berangkat lebih awal.',
      createdAt: `${today}T07:35:00`,
      read: false,
    },
  ];

  const outbox: EcosystemSyncEvent[] = [
    {
      id: 'eco-seed-1',
      schemaVersion: '2.0',
      sourceApp: 'parent-app',
      schoolCode: 'SDN4KRO',
      eventType: 'ATTENDANCE_ACKNOWLEDGED',
      targetApps: ['hadirku-student-app', 'teacher-app', 'operator-app'],
      studentId: 'std-parent-1',
      nis: '1001',
      className: '1A',
      idempotencyKey: `SDN4KRO:std-parent-1:ATTENDANCE_ACKNOWLEDGED:${yesterday}`,
      createdAt: `${yesterday}T07:09:00`,
      payload: { date: yesterday, acknowledgedBy: 'Bapak Hendra Wijaya' },
      status: 'synced',
      syncedAt: `${yesterday}T07:09:05`,
      attempts: 1,
    },
    {
      id: 'eco-seed-2',
      schemaVersion: '2.0',
      sourceApp: 'parent-app',
      schoolCode: 'SDN4KRO',
      eventType: 'LEAVE_SUBMITTED',
      targetApps: ['hadirku-student-app', 'teacher-app', 'operator-app'],
      studentId: 'std-parent-1',
      nis: '1001',
      className: '1A',
      idempotencyKey: `SDN4KRO:std-parent-1:LEAVE_SUBMITTED:lr-parent-1`,
      createdAt: `${threeDaysAgo}T06:18:00`,
      payload: { requestId: 'lr-parent-1', type: 'Sick', startDate: threeDaysAgo },
      status: 'synced',
      syncedAt: `${threeDaysAgo}T06:18:04`,
      attempts: 1,
    },
  ];

  const teachers: Partial<GeneralSettings> = {
    principalName: 'Drs. Sutrisno, M.Pd',
    principalNip: '196904121993031005',
    teacher1: { name: 'Sri Wahyuni, S.Pd', nip: '198503142010012018', className: '1A', phone: '6281234560001' },
    teacher2: { name: 'Rina Kusuma, S.Pd', nip: '198706222011012009', className: '2A', phone: '6281234560002' },
    teacher3: { name: 'Budi Santoso, S.Pd', nip: '198409102009021004', className: '3A', phone: '6281234560003' },
    teacher4: { name: 'Ahmad Hidayat, S.Pd', nip: '198205122008011007', className: '4A', phone: '6281234560004' },
    teacher5: { name: 'Eko Prasetyo, S.Pd', nip: '198911032014021002', className: '5A', phone: '6281234560005' },
    teacher6: { name: 'Siti Aminah, S.Pd.SD', nip: '198108172006042015', className: '6A', phone: '6281234560006' },
  };

  return {
    parentAccount: {
      fullName: 'Bapak Hendra Wijaya',
      phone: '6281234561001',
      relation: 'Ayah',
      username: '6281234561001',
      password: 'ortu123',
      nis: '1001',
    },
    students,
    attendance,
    leaveRequests,
    messages,
    outbox,
    teachers,
  };
}

export function createInitialSeedData() {
  const demo = createParentDemoDataset();
  return {
    students: demo.students,
    attendance: demo.attendance,
    leaveRequests: demo.leaveRequests,
    messages: demo.messages,
    teachers: demo.teachers,
  };
}
