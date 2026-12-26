import { AttendanceRecord, AttendanceStatus, GeneralSettings, Student, TimeSettings } from '../types';

export const DEFAULT_TIME_SETTINGS: TimeSettings = {
  startAttendance: '06:30',
  onTimeEnd: '07:15',
  lateEndLimit: '09:00',
  returnEarlyStart: '09:00',
  returnLimit: '17:00',
  onTimePulangStart: '12:10',
  onTimePulangStartClass12: '10:45',
};

export function parseTimeToMinutes(timeStr: string | undefined, defaultMins: number): number {
  if (!timeStr) return defaultMins;
  const parts = timeStr.split(':');
  if (parts.length !== 2) return defaultMins;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return defaultMins;
  }
  return h * 60 + m;
}

export function formatWhatsappPhoneNumber(rawContact: string): string {
  const cleanNumber = rawContact.replace(/\D/g, '');
  if (!cleanNumber) return '';
  if (cleanNumber.startsWith('0')) return '62' + cleanNumber.slice(1);
  if (cleanNumber.startsWith('62')) return cleanNumber;
  return '62' + cleanNumber;
}

export function isEarlyDepartureTime(
  studentClassName: string | undefined,
  pulangIsoTime: string | undefined,
  timeSettings?: TimeSettings
): boolean {
  if (!pulangIsoTime) return false;
  const d = new Date(pulangIsoTime);
  if (isNaN(d.getTime())) return false;
  const m = d.getHours() * 60 + d.getMinutes();
  const isClass12 =
    Boolean(studentClassName?.startsWith('1')) || Boolean(studentClassName?.startsWith('2'));
  const onTimePulangStart = isClass12
    ? parseTimeToMinutes(timeSettings?.onTimePulangStartClass12 || DEFAULT_TIME_SETTINGS.onTimePulangStartClass12, 10 * 60 + 45)
    : parseTimeToMinutes(timeSettings?.onTimePulangStart || DEFAULT_TIME_SETTINGS.onTimePulangStart, 12 * 60 + 10);
  return m < onTimePulangStart;
}

export type ScanEvaluationOutcome =
  | {
      kind: 'error';
      message: string;
    }
  | {
      kind: 'already';
      record: AttendanceRecord;
      message: string;
    }
  | {
      kind: 'checkin';
      record: AttendanceRecord;
      minutesLate: number;
    }
  | {
      kind: 'checkout';
      record: AttendanceRecord;
      isEarly: boolean;
    };

export function evaluateScanAttendance(params: {
  student: Student;
  existingRecord?: AttendanceRecord;
  date: string;
  method: 'QR' | 'RFID' | 'FACE';
  now: Date;
  timeSettings?: TimeSettings;
}): ScanEvaluationOutcome {
  const { student, existingRecord, date, method, now, timeSettings } = params;
  const ts = { ...DEFAULT_TIME_SETTINGS, ...timeSettings };
  const timeInMinutes = now.getHours() * 60 + now.getMinutes();

  const startAttendance = parseTimeToMinutes(ts.startAttendance, 6 * 60 + 30);
  const onTimeEnd = parseTimeToMinutes(ts.onTimeEnd, 7 * 60 + 15);
  const lateEndLimit = parseTimeToMinutes(ts.lateEndLimit, 9 * 60);
  const returnEarlyStart = parseTimeToMinutes(ts.returnEarlyStart, 9 * 60);
  const returnLimit = parseTimeToMinutes(ts.returnLimit, 17 * 60);

  if (existingRecord) {
    if (existingRecord.status !== AttendanceStatus.Present) {
      return {
        kind: 'already',
        record: existingRecord,
        message: `Siswa sudah memiliki keterangan: ${existingRecord.status === AttendanceStatus.Sick ? 'SAKIT' : 'IJIN'}.`,
      };
    }

    if (!existingRecord.pulangTime) {
      if (timeInMinutes < returnEarlyStart) {
        const jamMasuk = existingRecord.scanTime
          ? new Date(existingRecord.scanTime).toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            })
          : '';
        return {
          kind: 'already',
          record: existingRecord,
          message: `Sudah absen masuk${jamMasuk ? ` pkl ${jamMasuk}` : ''}. Scan pulang mulai pkl ${ts.returnEarlyStart}.`,
        };
      }

      if (timeInMinutes > returnLimit) {
        return {
          kind: 'error',
          message: `Waktu scan pulang sudah berakhir (Max ${ts.returnLimit}).`,
        };
      }

      const isClass12 =
        Boolean(student.className?.startsWith('1')) || Boolean(student.className?.startsWith('2'));
      const onTimePulangStart = isClass12
        ? parseTimeToMinutes(ts.onTimePulangStartClass12, 10 * 60 + 45)
        : parseTimeToMinutes(ts.onTimePulangStart, 12 * 60 + 10);

      const isEarly = timeInMinutes < onTimePulangStart;
      const updatedRecord: AttendanceRecord = {
        ...existingRecord,
        pulangTime: now.toISOString(),
        synced: false,
      };
      return {
        kind: 'checkout',
        record: updatedRecord,
        isEarly,
      };
    }

    return {
      kind: 'already',
      record: existingRecord,
      message: 'Sudah melakukan presensi masuk dan pulang hari ini.',
    };
  }

  if (timeInMinutes < startAttendance) {
    return {
      kind: 'error',
      message: `Presensi belum dibuka. Silakan tunggu pukul ${ts.startAttendance}.`,
    };
  }

  if (timeInMinutes > lateEndLimit) {
    return {
      kind: 'error',
      message: `Waktu scan masuk sudah berakhir (Max ${ts.lateEndLimit}).`,
    };
  }

  const minutesLate = timeInMinutes > onTimeEnd ? timeInMinutes - onTimeEnd : 0;
  const newRecord: AttendanceRecord = {
    studentId: student.id,
    date,
    status: AttendanceStatus.Present,
    method,
    scanTime: now.toISOString(),
    minutesLate,
    synced: false,
  };

  return {
    kind: 'checkin',
    record: newRecord,
    minutesLate,
  };
}

export function getDetailedAttendanceLabel(
  record: {
    student: Student;
    status: AttendanceStatus;
    scanTime?: string;
    pulangTime?: string;
  },
  generalSettings?: GeneralSettings
): string {
  if (record.status === AttendanceStatus.Absent) return 'ALFA TANPA KETERANGAN';
  if (record.status === AttendanceStatus.Sick) return 'SAKIT (DENGAN KETERANGAN)';
  if (record.status === AttendanceStatus.Permit) return 'IJIN (DENGAN KETERANGAN)';

  const ts = generalSettings?.timeSettings;
  const startAttendance = parseTimeToMinutes(ts?.startAttendance || '06:30', 6 * 60 + 30);
  const onTimeEnd = parseTimeToMinutes(ts?.onTimeEnd || '07:15', 7 * 60 + 15);
  const lateEndLimit = parseTimeToMinutes(ts?.lateEndLimit || '09:00', 9 * 60);

  let label = 'HADIR';
  if (record.scanTime) {
    const d = new Date(record.scanTime);
    const m = d.getHours() * 60 + d.getMinutes();
    if (m >= startAttendance && m <= onTimeEnd) label = 'HADIR (TEPAT WAKTU)';
    else if (m > onTimeEnd && m <= lateEndLimit) label = 'HADIR (TERLAMBAT)';
  }

  if (record.pulangTime) {
    const isEarly = isEarlyDepartureTime(record.student.className, record.pulangTime, ts);
    label += isEarly ? ' & PULANG AWAL' : ' & SUDAH PULANG';
  }

  return label;
}
