import React, { useMemo, useState } from 'react';
import { Student, TeacherParentMessage } from '../types';
import { filterMessagesByRole } from '../utils/parentPortalHelpers';
import {
  ChatBubbleLeftRightIcon,
  PaperAirplaneIcon,
  PhoneIcon,
} from '@heroicons/react/24/outline';

interface ParentMessagesViewProps {
  student: Student;
  parentName: string;
  homeroomTeacher: string;
  teacherPhone?: string;
  waSummaryUrl?: string;
  messages: TeacherParentMessage[];
  onSendMessage: (input: {
    message: string;
    recipient: 'teacher' | 'student' | 'all';
  }) => void;
}

const ROLE_LABELS: Record<TeacherParentMessage['senderRole'], string> = {
  Teacher: 'Guru Kelas',
  Student: 'Siswa',
  Operator: 'Operator',
  Parent: 'Orang Tua',
};

const QUICK_REPLIES = [
  'Terima kasih informasinya, Bu/Pak.',
  'Ananda sudah berangkat dari rumah.',
  'Mohon konfirmasi apakah ananda sudah di kelas.',
  'Baik, akan kami ingatkan di rumah.',
];

const ParentMessagesView: React.FC<ParentMessagesViewProps> = ({
  student,
  homeroomTeacher,
  teacherPhone,
  waSummaryUrl,
  messages,
  onSendMessage,
}) => {
  const [roleFilter, setRoleFilter] = useState<'all' | TeacherParentMessage['senderRole']>('all');
  const [recipient, setRecipient] = useState<'teacher' | 'student' | 'all'>('teacher');
  const [draft, setDraft] = useState('');

  const filtered = useMemo(
    () => filterMessagesByRole(messages, student.id, roleFilter),
    [messages, student.id, roleFilter]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    onSendMessage({ message: draft.trim(), recipient });
    setDraft('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col @2xl:flex-row @2xl:items-end justify-between gap-2.5">
        <div className="space-y-0.5">
          <h1 className="font-display text-xl @2xl:text-2xl font-bold text-[#0F1F2E] leading-snug">
            Komunikasi Terpadu Sekolah
          </h1>
          <p className="text-xs text-slate-600">
            Pesan dua arah untuk <span className="font-semibold text-[#0F1F2E]">{student.name}</span> bersama{' '}
            {homeroomTeacher}, ananda, dan Operator sekolah.
          </p>
        </div>

        {(waSummaryUrl || teacherPhone) && (
          <a
            href={waSummaryUrl || `https://wa.me/${(teacherPhone || '').replace(/\D/g, '')}`}
            target="_blank"
            rel="noreferrer"
            className="min-h-[42px] px-4 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
          >
            <PhoneIcon className="w-4 h-4 text-emerald-700" />
            <span>Kirim Ringkasan WA Wali Kelas</span>
          </a>
        )}
      </div>

      <div className="grid grid-cols-1 @2xl:grid-cols-12 gap-4 items-start">
        {/* Thread */}
        <section className="@2xl:col-span-7 bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
          <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto scrollbar-hide">
            {(
              [
                { key: 'all', label: 'Semua' },
                { key: 'Teacher', label: 'Guru Kelas' },
                { key: 'Student', label: 'Siswa' },
                { key: 'Operator', label: 'Operator' },
                { key: 'Parent', label: 'Orang Tua' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setRoleFilter(tab.key)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  roleFilter === tab.key
                    ? 'bg-[#0E2421] text-white'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="p-4 sm:p-5 space-y-3 min-h-[280px] max-h-[460px] overflow-y-auto">
            {filtered.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <ChatBubbleLeftRightIcon className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500">
                  Belum ada pesan pada filter ini.
                </p>
              </div>
            ) : (
              filtered.map((msg) => {
                const isParent = msg.senderRole === 'Parent';
                return (
                  <div
                    key={msg.id}
                    className={`p-3.5 rounded-2xl border text-xs space-y-1.5 ${
                      isParent
                        ? 'bg-teal-50/70 border-teal-200 ml-4 sm:ml-10'
                        : 'bg-slate-50 border-slate-200 mr-4 sm:mr-10'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="font-semibold text-[#0F1F2E]">
                        {msg.senderName} · {ROLE_LABELS[msg.senderRole]}
                      </span>
                      <span className="font-mono tabular-nums">
                        {msg.date} ·{' '}
                        {new Date(msg.createdAt).toLocaleTimeString('id-ID', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 leading-relaxed">{msg.message}</p>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Composer */}
        <section className="@2xl:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 space-y-3.5 shadow-[0_2px_10px_rgba(14,36,33,0.03)]">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[#0F1F2E]">Kirim Pesan Baru</h2>
            <p className="text-xs text-slate-500">
              Pesan otomatis disiarkan ke aplikasi tujuan melalui ekosistem sekolah.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label htmlFor="msg-recipient" className="block text-xs font-semibold text-slate-700">
                Tujuan Pesan
              </label>
              <select
                id="msg-recipient"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value as 'teacher' | 'student' | 'all')}
                className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
              >
                <option value="teacher">Wali Kelas ({homeroomTeacher})</option>
                <option value="student">Ananda ({student.name})</option>
                <option value="all">Semua (Guru, Siswa, Operator)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="msg-draft" className="block text-xs font-semibold text-slate-700">
                Isi Pesan
              </label>
              <textarea
                id="msg-draft"
                rows={4}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Tulis pesan untuk Wali Kelas atau ananda..."
                className="w-full p-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-[11px] font-medium text-slate-500">Balasan Cepat</p>
              <div className="flex flex-col gap-1.5">
                {QUICK_REPLIES.map((text) => (
                  <button
                    key={text}
                    type="button"
                    onClick={() => setDraft(text)}
                    className="text-left px-3 py-2 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs text-slate-700 transition-colors cursor-pointer"
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              disabled={!draft.trim()}
              className="w-full min-h-[48px] px-4 bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-50 text-white rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <PaperAirplaneIcon className="w-4 h-4" />
              <span>Kirim Pesan</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};

export default ParentMessagesView;
