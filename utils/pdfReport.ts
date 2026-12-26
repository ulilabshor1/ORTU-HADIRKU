import { jsPDF } from 'jspdf';
import { AttendanceStatus, GeneralSettings, Student } from '../types';
import { saveAndShareFile } from './androidBridge';
import { AttendanceStreakSummary } from './parentPortalHelpers';
import { formatLateDuration } from './reportAnalytics';
import { StudentDailyJournalEntry, StudentMonthlyStats } from './studentPortalHelpers';

function statusText(entry: StudentDailyJournalEntry): string {
  if (entry.status === AttendanceStatus.Present) {
    return entry.minutesLate > 0 ? `Terlambat (${formatLateDuration(entry.minutesLate)})` : 'Hadir';
  }
  if (entry.status === AttendanceStatus.Sick) return 'Sakit';
  if (entry.status === AttendanceStatus.Permit) return 'Ijin';
  if (entry.status === AttendanceStatus.Absent) return 'Alpha';
  return '-';
}

function clockText(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export async function exportChildMonthlyPdf(params: {
  student: Student;
  parentName: string;
  homeroomTeacher: string;
  generalSettings: GeneralSettings;
  monthLabel: string;
  year: number;
  stats: StudentMonthlyStats;
  streak: AttendanceStreakSummary;
  entries: StudentDailyJournalEntry[];
}): Promise<boolean> {
  const {
    student,
    parentName,
    homeroomTeacher,
    generalSettings,
    monthLabel,
    year,
    stats,
    streak,
    entries,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  // Branded Top Banner
  doc.setFillColor(14, 36, 33);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(generalSettings.schoolName || 'SD Negeri 4 Kronggen', margin, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('HADIRKU Orang Tua · Laporan Kehadiran Bulanan Siswa', margin, 17);
  doc.setFontSize(8);
  doc.setTextColor(167, 243, 208);
  doc.text(
    `Periode: ${monthLabel} ${year} · Dicetak ${new Date().toLocaleDateString('id-ID')}`,
    margin,
    23
  );

  // Student Info Box
  let y = 35;
  doc.setFillColor(244, 247, 245);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, contentWidth, 24, 3, 3, 'FD');
  doc.setTextColor(15, 31, 46);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(student.name, margin + 4, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `NIS: ${student.rollNumber}${student.nisn ? `   |   NISN: ${student.nisn}` : ''}   |   Kelas: ${student.className || '-'}`,
    margin + 4,
    y + 13
  );
  doc.text(`Wali Kelas: ${homeroomTeacher}   |   Orang Tua/Wali: ${parentName}`, margin + 4, y + 19);

  // KPI Strip
  y += 30;
  const kpiGap = 3;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpis = [
    { label: 'Efektivitas', value: `${stats.effectiveRate}%`, sub: `Target ${streak.targetRate}%` },
    { label: 'Hadir', value: `${stats.presentDays} hari`, sub: `${stats.onTimeDays} tepat · ${stats.lateDays} telat` },
    { label: 'Sakit / Ijin', value: `${stats.sickDays + stats.permitDays} hari`, sub: `${stats.sickDays}S · ${stats.permitDays}I` },
    { label: 'Alpha / Streak', value: `${stats.absentDays}A`, sub: `Streak ${streak.presentStreak} hari` },
  ];

  kpis.forEach((k, idx) => {
    const x = margin + idx * (kpiW + kpiGap);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, y, kpiW, 18, 2, 2, 'FD');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.text(k.label, x + 3, y + 5.5);
    doc.setFontSize(11);
    doc.setTextColor(15, 31, 46);
    doc.setFont('helvetica', 'bold');
    doc.text(k.value, x + 3, y + 11.5);
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.text(k.sub, x + 3, y + 15.5);
  });

  // Risk & Guidance Banner
  y += 23;
  const bannerColor: [number, number, number] =
    streak.riskLevel === 'risiko'
      ? [254, 242, 242]
      : streak.riskLevel === 'perhatian'
      ? [255, 251, 235]
      : [236, 253, 245];
  const bannerText: [number, number, number] =
    streak.riskLevel === 'risiko'
      ? [185, 28, 28]
      : streak.riskLevel === 'perhatian'
      ? [180, 83, 9]
      : [4, 120, 87];
  doc.setFillColor(...bannerColor);
  doc.roundedRect(margin, y, contentWidth, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...bannerText);
  doc.text(`${streak.badgeLabel}: ${streak.guidance}`, margin + 3.5, y + 6.5);

  // Table Header
  y += 16;
  const cols = [
    { label: 'Tanggal', x: margin, w: 24 },
    { label: 'Status', x: margin + 24, w: 42 },
    { label: 'Metode', x: margin + 66, w: 18 },
    { label: 'Datang', x: margin + 84, w: 18 },
    { label: 'Pulang', x: margin + 102, w: 18 },
    { label: 'Catatan', x: margin + 120, w: contentWidth - 120 },
  ];

  const drawTableHeader = (topY: number) => {
    doc.setFillColor(13, 148, 136);
    doc.rect(margin, topY, contentWidth, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    cols.forEach((c) => doc.text(c.label, c.x + 2, topY + 4.8));
    return topY + 7;
  };

  y = drawTableHeader(y);

  const recordedEntries = entries.filter((e) => e.status !== 'Unrecorded');
  const rowsToRender = recordedEntries.length > 0 ? recordedEntries : [];

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  if (rowsToRender.length === 0) {
    doc.setTextColor(100, 116, 139);
    doc.text('Belum ada catatan absensi pada periode bulan ini.', margin + 3, y + 7);
    y += 12;
  } else {
    rowsToRender.forEach((entry, idx) => {
      if (y > 268) {
        doc.addPage();
        y = drawTableHeader(18);
      }
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, contentWidth, 6.5, 'F');
      }
      doc.setTextColor(15, 31, 46);
      doc.text(entry.date, cols[0].x + 2, y + 4.5);
      doc.text(statusText(entry).slice(0, 26), cols[1].x + 2, y + 4.5);
      doc.text(entry.method || '-', cols[2].x + 2, y + 4.5);
      doc.text(clockText(entry.scanTime), cols[3].x + 2, y + 4.5);
      doc.text(clockText(entry.pulangTime), cols[4].x + 2, y + 4.5);
      doc.text((entry.note || '-').slice(0, 34), cols[5].x + 2, y + 4.5);
      y += 6.5;
    });
  }

  // Signature Footer
  if (y > 248) {
    doc.addPage();
    y = 24;
  } else {
    y += 12;
  }
  doc.setTextColor(15, 31, 46);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('Mengetahui,', margin + 6, y);
  doc.text(`Kronggen, ${new Date().toLocaleDateString('id-ID')}`, pageWidth - margin - 52, y);
  doc.text('Orang Tua / Wali Murid', margin + 6, y + 5);
  doc.text('Wali Kelas', pageWidth - margin - 52, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.text(parentName, margin + 6, y + 22);
  doc.text(homeroomTeacher, pageWidth - margin - 52, y + 22);

  const blob = doc.output('blob');
  const base64Data = doc.output('datauristring').split(',')[1] || '';
  const safeName = student.name.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = `Laporan_Kehadiran_${safeName}_${year}-${String(monthLabel)}.pdf`;

  if (blob) {
    return saveAndShareFile({
      filename,
      mimeType: 'application/pdf',
      base64Data,
      dialogTitle: `Unduh Laporan PDF ${monthLabel} ${year}`,
    });
  }
  return false;
}
