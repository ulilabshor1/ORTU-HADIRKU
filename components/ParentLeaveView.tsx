import React, { useRef, useState } from 'react';
import { AttendanceRecord, LeaveRequest, Student } from '../types';
import { expandDateRange } from '../utils/reportAnalytics';
import { summarizeLeaveRequestsForChild } from '../utils/parentPortalHelpers';
import {
  CheckCircleIcon,
  ClockIcon,
  DocumentArrowUpIcon,
  ExclamationTriangleIcon,
  PaperClipIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';

interface ParentLeaveViewProps {
  student: Student;
  parentName: string;
  homeroomTeacher: string;
  today: string;
  leaveRequests: LeaveRequest[];
  alphaHistory: AttendanceRecord[];
  initialTab?: 'Permit' | 'Sick' | 'Alpha';
  initialDate?: string;
  onSubmitLeave: (input: {
    studentId: string;
    date: string;
    startDate: string;
    endDate: string;
    type: 'Sick' | 'Permit';
    reason: string;
    attachmentDataUrl?: string;
    attachmentName?: string;
    submittedBy: string;
  }) => void;
  onSubmitAlphaClarification: (date: string, reason: string) => void;
  onPreviewAttachment: (attachment: { name: string; dataUrl: string }) => void;
  onNotify: (msg: string, type: 'success' | 'info' | 'warning') => void;
}

const ParentLeaveView: React.FC<ParentLeaveViewProps> = ({
  student,
  parentName,
  homeroomTeacher,
  today,
  leaveRequests,
  alphaHistory,
  initialTab = 'Permit',
  initialDate,
  onSubmitLeave,
  onSubmitAlphaClarification,
  onPreviewAttachment,
  onNotify,
}) => {
  const [absenceType, setAbsenceType] = useState<'Permit' | 'Sick' | 'Alpha'>(initialTab);
  const [startDate, setStartDate] = useState(initialDate || today);
  const [endDate, setEndDate] = useState(initialDate || today);
  const [reason, setReason] = useState('');
  const [proofDataUrl, setProofDataUrl] = useState('');
  const [proofFileName, setProofFileName] = useState('');
  const proofInputRef = useRef<HTMLInputElement>(null);

  const summary = summarizeLeaveRequestsForChild(leaveRequests, student.id);
  const dayCount = expandDateRange(startDate, endDate || startDate).length;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      onNotify('Ukuran file maksimal 3 MB agar sinkronisasi cepat.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setProofDataUrl(reader.result as string);
      setProofFileName(file.name);
      onNotify(`Lampiran "${file.name}" siap dikirim ke Wali Kelas.`, 'info');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (absenceType === 'Alpha') {
      if (!reason.trim()) {
        onNotify('Tuliskan klarifikasi untuk Wali Kelas mengenai catatan Alpha.', 'warning');
        return;
      }
      onSubmitAlphaClarification(startDate, reason.trim());
      setReason('');
      return;
    }

    if (!reason.trim()) {
      onNotify(
        absenceType === 'Sick'
          ? 'Mohon isi keterangan sakit ananda.'
          : 'Mohon isi alasan permohonan ijin.',
        'warning'
      );
      return;
    }

    onSubmitLeave({
      studentId: student.id,
      date: startDate,
      startDate,
      endDate: endDate || startDate,
      type: absenceType,
      reason: reason.trim(),
      attachmentDataUrl: proofDataUrl || undefined,
      attachmentName: proofFileName || undefined,
      submittedBy: `${parentName} (Orang Tua)`,
    });

    setReason('');
    setProofDataUrl('');
    setProofFileName('');
    if (proofInputRef.current) proofInputRef.current.value = '';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col @2xl:flex-row @2xl:items-end justify-between gap-2">
        <div className="space-y-0.5">
          <h1 className="font-display text-xl @2xl:text-2xl font-bold text-[#0F1F2E] leading-snug">
            Pengajuan Ijin, Sakit &amp; Klarifikasi
          </h1>
          <p className="text-xs text-slate-600">
            Atas nama <span className="font-semibold text-[#0F1F2E]">{student.name}</span> (Kelas{' '}
            {student.className || '-'}) · Terkirim ke {homeroomTeacher} &amp; Aplikasi Siswa.
          </p>
        </div>

        <div className="text-[11px] text-slate-600 font-mono tabular-nums whitespace-nowrap">
          {summary.approved} disetujui · {summary.pending} menunggu · {summary.rejected} ditolak
        </div>
      </div>

      <div className="grid grid-cols-1 @2xl:grid-cols-12 gap-4 items-start">
        {/* Form */}
        <section className="@2xl:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 space-y-4 shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
          <div role="tablist" aria-label="Jenis Keterangan" className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              role="tab"
              aria-selected={absenceType === 'Permit'}
              onClick={() => setAbsenceType('Permit')}
              className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                absenceType === 'Permit'
                  ? 'bg-white text-indigo-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ijin
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={absenceType === 'Sick'}
              onClick={() => setAbsenceType('Sick')}
              className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                absenceType === 'Sick'
                  ? 'bg-white text-sky-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sakit
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={absenceType === 'Alpha'}
              onClick={() => setAbsenceType('Alpha')}
              className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                absenceType === 'Alpha'
                  ? 'bg-white text-rose-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Klarifikasi Alpha
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className={`grid grid-cols-1 ${absenceType !== 'Alpha' ? 'sm:grid-cols-2' : ''} gap-2.5`}>
              <div className="space-y-1">
                <label htmlFor="leave-start" className="block text-xs font-semibold text-slate-700">
                  {absenceType === 'Alpha' ? 'Tanggal Alpha *' : 'Tanggal Mulai *'}
                </label>
                <input
                  id="leave-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (e.target.value > endDate) setEndDate(e.target.value);
                  }}
                  className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>

              {absenceType !== 'Alpha' && (
                <div className="space-y-1">
                  <label htmlFor="leave-end" className="block text-xs font-semibold text-slate-700">
                    Tanggal Selesai *
                  </label>
                  <input
                    id="leave-end"
                    type="date"
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label htmlFor="leave-reason" className="block text-xs font-semibold text-slate-700">
                {absenceType === 'Alpha'
                  ? 'Penjelasan Klarifikasi untuk Wali Kelas *'
                  : absenceType === 'Sick'
                  ? 'Keterangan Kondisi Sakit *'
                  : 'Alasan Permohonan Ijin *'}
              </label>
              <textarea
                id="leave-reason"
                rows={4}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={
                  absenceType === 'Alpha'
                    ? 'Jelaskan kepada Wali Kelas alasan ketidakhadiran pada tanggal tersebut...'
                    : absenceType === 'Sick'
                    ? 'Contoh: Demam sejak malam, istirahat di rumah sesuai saran dokter.'
                    : 'Contoh: Menghadiri acara keluarga bersama orang tua.'
                }
                className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>

            {absenceType !== 'Alpha' && (
              <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-xl space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#0F1F2E]">
                      {absenceType === 'Sick' ? 'Lampiran Surat Dokter (Opsional)' : 'Lampiran Surat Ijin (Opsional)'}
                    </p>
                    <p className="text-[11px] text-slate-500">Format foto JPG/PNG atau PDF, maks. 3 MB.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => proofInputRef.current?.click()}
                    className="min-h-[42px] px-3.5 bg-white border border-slate-200 hover:bg-slate-100 text-[#0F1F2E] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <DocumentArrowUpIcon className="w-4 h-4 text-teal-700" />
                    <span>Pilih Berkas</span>
                  </button>
                </div>
                <input
                  type="file"
                  ref={proofInputRef}
                  accept="image/*,.pdf"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                {proofFileName && (
                  <div className="flex items-center justify-between gap-3 p-2.5 bg-white border border-slate-200 rounded-lg text-xs">
                    <span className="font-medium text-emerald-700 truncate">{proofFileName}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setProofDataUrl('');
                        setProofFileName('');
                        if (proofInputRef.current) proofInputRef.current.value = '';
                      }}
                      className="text-rose-600 font-semibold shrink-0 cursor-pointer"
                    >
                      Hapus
                    </button>
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              className={`w-full min-h-[48px] px-4 rounded-xl text-sm font-semibold text-white transition-colors cursor-pointer ${
                absenceType === 'Alpha'
                  ? 'bg-rose-600 hover:bg-rose-700'
                  : 'bg-[#0D9488] hover:bg-[#0F766E]'
              }`}
            >
              {absenceType === 'Alpha'
                ? 'Kirim Klarifikasi Alpha ke Guru Kelas'
                : `Kirim Pengajuan ${absenceType === 'Sick' ? 'Sakit' : 'Ijin'} (${dayCount} Hari)`}
            </button>
          </form>
        </section>

        {/* Status History + Alpha List */}
        <div className="@2xl:col-span-5 space-y-4">
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h2 className="font-display text-base font-bold text-[#0F1F2E]">
                Riwayat Pengajuan ({leaveRequests.length})
              </h2>
            </div>

            {leaveRequests.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                Belum ada pengajuan ijin atau sakit untuk {student.name}.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                {leaveRequests.map((req) => (
                  <div key={req.id} className="p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#0F1F2E]">
                          {req.type === 'Sick' ? 'Sakit' : 'Ijin'} ·{' '}
                          <span className="font-mono">
                            {req.startDate || req.date}
                            {req.endDate && req.endDate !== (req.startDate || req.date)
                              ? ` s.d. ${req.endDate}`
                              : ''}
                          </span>
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">Oleh {req.submittedBy}</p>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 font-semibold whitespace-nowrap shrink-0 ${
                          req.status === 'Approved'
                            ? 'text-emerald-700'
                            : req.status === 'Rejected'
                            ? 'text-rose-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {req.status === 'Approved' ? (
                          <CheckCircleIcon className="w-4 h-4" />
                        ) : req.status === 'Rejected' ? (
                          <XCircleIcon className="w-4 h-4" />
                        ) : (
                          <ClockIcon className="w-4 h-4" />
                        )}
                        {req.status === 'Approved'
                          ? 'Disetujui'
                          : req.status === 'Rejected'
                          ? 'Ditolak'
                          : 'Menunggu Guru'}
                      </span>
                    </div>

                    <p className="text-slate-700 leading-relaxed">{req.reason}</p>

                    {req.teacherNote && (
                      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-700">
                        <span className="font-semibold text-[#0F1F2E]">
                          Catatan {req.reviewedBy || 'Wali Kelas'}:
                        </span>{' '}
                        {req.teacherNote}
                      </div>
                    )}

                    {req.attachmentDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          onPreviewAttachment({
                            name: req.attachmentName || 'Bukti Surat',
                            dataUrl: req.attachmentDataUrl!,
                          })
                        }
                        className="text-teal-700 font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        <PaperClipIcon className="w-3.5 h-3.5" />
                        <span>Lihat Bukti ({req.attachmentName || 'Lampiran'})</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#0F1F2E]">
                Catatan Alpha ({alphaHistory.length})
              </h2>
              <ExclamationTriangleIcon className="w-5 h-5 text-rose-600 shrink-0" />
            </div>

            {alphaHistory.length === 0 ? (
              <p className="text-xs text-emerald-700 font-medium">
                Tidak ada catatan Alpha untuk {student.name}.
              </p>
            ) : (
              <div className="space-y-2">
                {alphaHistory.map((item) => (
                  <div
                    key={item.date}
                    className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-rose-800">{item.date}</p>
                      <p className="text-rose-700 truncate">{item.note || 'Tanpa keterangan'}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setAbsenceType('Alpha');
                        setStartDate(item.date);
                        setReason('');
                      }}
                      className="min-h-[36px] px-3 bg-white border border-rose-300 hover:bg-rose-600 text-rose-700 hover:text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                    >
                      Klarifikasi
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

export default ParentLeaveView;
