import React from 'react';
import {
  MonthlyDailySeriesPoint,
  MonthlyStudentRow,
  YearlyMonthBarPoint,
} from '../utils/reportAnalytics';

interface AttendanceChartProps {
  monthLabel: string;
  year: number;
  selectedMonthIndex: number;
  onSelectMonthIndex: (idx: number) => void;
  monthlyRows: MonthlyStudentRow[];
  dailySeries: MonthlyDailySeriesPoint[];
  yearlyBars: YearlyMonthBarPoint[];
}

const AttendanceChart: React.FC<AttendanceChartProps> = ({
  monthLabel,
  year,
  selectedMonthIndex,
  onSelectMonthIndex,
  monthlyRows,
  dailySeries,
  yearlyBars,
}) => {
  const totals = monthlyRows.reduce(
    (acc, row) => ({
      onTime: acc.onTime + row.onTimeDays,
      late: acc.late + row.lateDays,
      sick: acc.sick + row.sickDays,
      permit: acc.permit + row.permitDays,
      absent: acc.absent + row.absentDays,
    }),
    { onTime: 0, late: 0, sick: 0, permit: 0, absent: 0 }
  );

  const totalSlots =
    totals.onTime + totals.late + totals.sick + totals.permit + totals.absent;

  const segments = [
    { key: 'onTime', label: 'Tepat Waktu', value: totals.onTime, color: '#059669' },
    { key: 'late', label: 'Terlambat', value: totals.late, color: '#D97706' },
    { key: 'sick', label: 'Sakit', value: totals.sick, color: '#0284C7' },
    { key: 'permit', label: 'Ijin', value: totals.permit, color: '#4F46E5' },
    { key: 'absent', label: 'Alpha', value: totals.absent, color: '#E11D48' },
  ];

  const radius = 50;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;

  const maxDailyTotal = Math.max(
    1,
    ...dailySeries.map((d) => d.onTime + d.late + d.sick + d.permit + d.absent)
  );

  return (
    <div className="space-y-5">
      {/* Row 1: Donut Distribution + Daily Bar Series for Active Month */}
      <div className="grid grid-cols-1 @2xl:grid-cols-12 gap-4">
        {/* Donut Card */}
        <section
          aria-label="Grafik Proporsi Kehadiran Bulanan"
          className="@2xl:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 space-y-4 shadow-[0_2px_10px_rgba(14,36,33,0.03)]"
        >
          <div>
            <h3 className="font-display text-sm font-bold text-[#0F1F2E]">
              Komposisi Bulan {monthLabel} {year}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Perbandingan Tepat Waktu, Terlambat, Sakit, Ijin, dan Alpha.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row @2xl:flex-col @4xl:flex-row items-center gap-5">
            <div className="relative w-36 h-36 shrink-0">
              <svg viewBox="0 0 130 130" className="w-full h-full -rotate-90" role="img" aria-label="Diagram Donat Kehadiran">
                <circle
                  cx="65"
                  cy="65"
                  r={radius}
                  fill="none"
                  stroke="#F1F5F9"
                  strokeWidth="18"
                />
                {totalSlots > 0 &&
                  segments.map((seg) => {
                    if (seg.value === 0) return null;
                    const len = (seg.value / totalSlots) * circumference;
                    const dashArray = `${len} ${circumference - len}`;
                    const dashOffset = -runningOffset;
                    runningOffset += len;
                    return (
                      <circle
                        key={seg.key}
                        cx="65"
                        cy="65"
                        r={radius}
                        fill="none"
                        stroke={seg.color}
                        strokeWidth="18"
                        strokeDasharray={dashArray}
                        strokeDashoffset={dashOffset}
                      />
                    );
                  })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-xl font-bold text-[#0F1F2E] tabular-nums">
                  {totalSlots > 0
                    ? `${Math.round(
                        ((totals.onTime + totals.late + totals.sick + totals.permit) /
                          totalSlots) *
                          100
                      )}%`
                    : '0%'}
                </span>
                <span className="text-[10px] text-slate-500 font-semibold">Efektif</span>
              </div>
            </div>

            <div className="w-full space-y-2 text-xs">
              {segments.map((seg) => {
                const pct = totalSlots > 0 ? Math.round((seg.value / totalSlots) * 100) : 0;
                return (
                  <div key={seg.key} className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-slate-700 font-medium">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        {seg.label}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-[#0F1F2E]">
                        {seg.value} ({pct}%)
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: seg.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Daily Bars in Selected Month */}
        <section
          aria-label="Grafik Kehadiran Harian dalam Bulan"
          className="@2xl:col-span-7 bg-white border border-slate-200/90 rounded-2xl p-4 @2xl:p-5 flex flex-col justify-between gap-4 shadow-[0_2px_10px_rgba(14,36,33,0.03)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-[#0F1F2E]">
                Kehadiran Harian ({monthLabel} {year})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Distribusi presensi anak per tanggal aktif dalam bulan berjalan.
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
                Hadir
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-500" />
                Telat
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-indigo-500" />
                S/I
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500" />
                Alpha
              </span>
            </div>
          </div>

          <div className="overflow-x-auto pb-1">
            <div className="min-w-[460px]">
              <div className="h-44 flex items-end gap-1 border-b border-slate-200 pb-1">
                {dailySeries.map((pt) => {
                  const total = pt.onTime + pt.late + pt.sick + pt.permit + pt.absent;
                  const onTimeH = pt.hasActivity ? Math.round((pt.onTime / maxDailyTotal) * 100) : 0;
                  const lateH = pt.hasActivity ? Math.round((pt.late / maxDailyTotal) * 100) : 0;
                  const excusedH = pt.hasActivity
                    ? Math.round(((pt.sick + pt.permit) / maxDailyTotal) * 100)
                    : 0;
                  const absentH = pt.hasActivity ? Math.round((pt.absent / maxDailyTotal) * 100) : 0;

                  return (
                    <div
                      key={pt.date}
                      title={`${pt.date}: Tepat ${pt.onTime}, Telat ${pt.late}, Sakit ${pt.sick}, Ijin ${pt.permit}, Alpha ${pt.absent}`}
                      className="flex-1 h-full flex flex-col justify-end items-center"
                    >
                      <div className="w-full max-w-[16px] h-full flex flex-col justify-end rounded-t overflow-hidden bg-slate-50">
                        {total > 0 && (
                          <>
                            <div style={{ height: `${absentH}%` }} className="bg-rose-500 w-full" />
                            <div style={{ height: `${excusedH}%` }} className="bg-indigo-500 w-full" />
                            <div style={{ height: `${lateH}%` }} className="bg-amber-500 w-full" />
                            <div style={{ height: `${onTimeH}%` }} className="bg-emerald-600 w-full" />
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-1 pt-1.5 text-[10px] font-mono text-slate-500 tabular-nums">
                {dailySeries.map((pt) => (
                  <span key={pt.date} className="flex-1 text-center">
                    {pt.day === 1 || pt.day % 5 === 0 || pt.hasActivity ? pt.day : ''}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2: 12-Month Jan-Dec Comparison Chart */}
      <section
        aria-label="Grafik Kehadiran 12 Bulan Januari sampai Desember"
        className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
      >
        <div>
          <h3 className="font-display text-base font-bold text-[#0F1F2E]">
            Grafik Kehadiran Bulanan (Januari – Desember {year})
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Ketuk batang bulan untuk berpindah langsung ke laporan bulan tersebut.
          </p>
        </div>

        <div className="grid grid-cols-4 @2xl:grid-cols-6 @5xl:grid-cols-12 gap-2 items-end pt-2">
          {yearlyBars.map((bar) => {
            const isSelected = bar.monthIndex === selectedMonthIndex;
            return (
              <button
                key={bar.monthKey}
                type="button"
                onClick={() => onSelectMonthIndex(bar.monthIndex)}
                className={`flex flex-col items-center gap-1.5 p-1.5 rounded-xl border transition-colors ${
                  isSelected
                    ? 'bg-teal-50 border-teal-500'
                    : 'bg-slate-50/60 border-transparent hover:bg-slate-100'
                }`}
              >
                <span className="font-mono tabular-nums text-[10px] font-bold text-[#0F1F2E]">
                  {bar.attendanceRate}%
                </span>
                <div className="w-full h-24 bg-slate-200/70 rounded-lg flex flex-col justify-end overflow-hidden p-0.5">
                  <div
                    className={`w-full rounded-md transition-all ${
                      isSelected ? 'bg-[#0D9488]' : 'bg-[#0F2922]'
                    }`}
                    style={{ height: `${Math.max(bar.activeDays > 0 ? 8 : 0, bar.attendanceRate)}%` }}
                  />
                </div>
                <span
                  className={`text-[11px] font-semibold ${
                    isSelected ? 'text-teal-800' : 'text-slate-600'
                  }`}
                >
                  {bar.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default AttendanceChart;
