import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { useNotification } from '../context/NotificationContext';
import { getTodayDateString } from '../utils/dateUtils';
import { AttendanceRecord, AttendanceStatus, Student } from '../types';
import {
  loadFaceModels,
  detectAllFaces,
  findBestStudentMatch,
  extractDescriptorFromImageSrc,
  drawRoundedRect,
} from '../utils/faceRecognition';
import {
  FaceSmileIcon,
  CameraIcon,
  XCircleIcon,
  ArrowPathIcon,
  CheckBadgeIcon,
  ExclamationTriangleIcon,
} from '@heroicons/react/24/outline';

interface FaceAccessScannerProps {
  cooldownTime: number;
  onFaceRecognized: (studentId: string) => Promise<void>;
  targetStudent?: Student;
  onGoToBiodata?: () => void;
}

const FaceAccessScanner: React.FC<FaceAccessScannerProps> = ({
  cooldownTime,
  onFaceRecognized,
  targetStudent,
  onGoToBiodata,
}) => {
  const { students, attendance, generalSettings, updateStudent } = useData();
  const { notify } = useNotification();
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [statusText, setStatusText] = useState<string>('Kamera FaceAccess siap diaktifkan.');
  const [detectedLabel, setDetectedLabel] = useState<{
    name: string;
    confidence: number;
    matched: boolean;
    attendanceState?: 'ready' | 'already' | 'pulang';
    attendanceText?: string;
  } | null>(null);
  const [isSyncingPhotos, setIsSyncingPhotos] = useState(false);
  const [syncProgress, setSyncProgress] = useState<string>('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const loopTimerRef = useRef<number | null>(null);
  const isBusyRef = useRef(false);
  const triggeringRef = useRef(false);
  const cooldownRef = useRef(cooldownTime);
  const studentsRef = useRef(students);
  const attendanceRef = useRef<AttendanceRecord[]>(attendance);
  const returnEarlyStartRef = useRef<number>(9 * 60);
  const onFaceRecognizedRef = useRef(onFaceRecognized);
  const matchStreakRef = useRef<{ studentId: string; count: number; lastSeen: number }>({
    studentId: '',
    count: 0,
    lastSeen: 0,
  });
  const alreadyShownRef = useRef<{ studentId: string; until: number }>({
    studentId: '',
    until: 0,
  });

  useEffect(() => {
    onFaceRecognizedRef.current = onFaceRecognized;
  }, [onFaceRecognized]);

  useEffect(() => {
    cooldownRef.current = cooldownTime;
    if (cooldownTime > 0) {
      matchStreakRef.current = { studentId: '', count: 0, lastSeen: 0 };
    }
  }, [cooldownTime]);

  useEffect(() => {
    studentsRef.current = targetStudent ? [targetStudent] : students;
  }, [students, targetStudent]);

  useEffect(() => {
    attendanceRef.current = attendance;
  }, [attendance]);

  useEffect(() => {
    const str = generalSettings.timeSettings?.returnEarlyStart || '09:00';
    const [h, m] = str.split(':').map(Number);
    returnEarlyStartRef.current = isNaN(h) || isNaN(m) ? 9 * 60 : h * 60 + m;
  }, [generalSettings.timeSettings]);

  const candidateStudents = useMemo(
    () => (targetStudent ? [targetStudent] : students),
    [targetStudent, students]
  );

  const enrolledCount = useMemo(
    () => candidateStudents.filter((s) => Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128).length,
    [candidateStudents]
  );

  const pendingPhotoStudents = useMemo(
    () =>
      candidateStudents.filter(
        (s) =>
          s.profilePicture &&
          (!Array.isArray(s.faceDescriptor) || s.faceDescriptor.length !== 128)
      ),
    [candidateStudents]
  );

  const stopCamera = () => {
    if (loopTimerRef.current) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    setDetectedLabel(null);
    setIsCameraActive(false);
  };

  useEffect(() => {
    if (!isCameraActive) return;

    let cancelled = false;

    const initAndRun = async () => {
      try {
        setModelStatus('loading');
        setStatusText('Memuat model AI pengenalan wajah...');
        await loadFaceModels();
        if (cancelled) return;
        setModelStatus('ready');

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }

        setStatusText('Membuka kamera vertikal...');
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode,
            width: { ideal: 480 },
            height: { ideal: 640 },
            aspectRatio: { ideal: 3 / 4 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          const videoEl = videoRef.current;
          videoEl.srcObject = stream;
          await new Promise<void>((resolve) => {
            if (videoEl.readyState >= 1) {
              resolve();
            } else {
              videoEl.onloadedmetadata = () => resolve();
            }
          });
          await videoEl.play().catch(() => {});
        }

        setStatusText('Arahkan wajah ke kamera vertikal (kecocokan minimal 51%).');

        const syncCanvasToVideo = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas) return;
          const displayW = video.clientWidth || 360;
          const displayH = video.clientHeight || 480;
          if (canvas.width !== displayW || canvas.height !== displayH) {
            canvas.width = displayW;
            canvas.height = displayH;
          }
          const ctx = canvas.getContext('2d');
          ctx?.clearRect(0, 0, canvas.width, canvas.height);
        };

        const handleOrientationChange = () => {
          window.requestAnimationFrame(syncCanvasToVideo);
          window.setTimeout(syncCanvasToVideo, 200);
        };

        window.addEventListener('orientationchange', handleOrientationChange);
        window.addEventListener('resize', handleOrientationChange);
        const screenOrientation = window.screen?.orientation;
        screenOrientation?.addEventListener?.('change', handleOrientationChange);

        const detectFrame = async () => {
          if (cancelled) return;

          const video = videoRef.current;
          const canvas = canvasRef.current;

          if (video && canvas && video.readyState >= 2 && !isBusyRef.current) {
            isBusyRef.current = true;
            try {
              const displayW = video.clientWidth || 360;
              const displayH = video.clientHeight || 480;
              if (canvas.width !== displayW || canvas.height !== displayH) {
                canvas.width = displayW;
                canvas.height = displayH;
              }

              const ctx = canvas.getContext('2d');
              const faces = await detectAllFaces(video);

              if (ctx) {
                ctx.clearRect(0, 0, displayW, displayH);

                if (faces.length === 0) {
                  setDetectedLabel(null);
                  if (Date.now() - matchStreakRef.current.lastSeen > 1500) {
                    matchStreakRef.current = { studentId: '', count: 0, lastSeen: 0 };
                  }
                } else {
                  const videoW = video.videoWidth || 480;
                  const videoH = video.videoHeight || 640;
                  const scale = Math.max(displayW / videoW, displayH / videoH);
                  const offsetX = (displayW - videoW * scale) / 2;
                  const offsetY = (displayH - videoH * scale) / 2;
                  const isMirrored = facingMode === 'user';

                  const todayStr = getTodayDateString();
                  const nowDate = new Date();
                  const nowMins = nowDate.getHours() * 60 + nowDate.getMinutes();

                  let primaryMatch: {
                    studentId: string;
                    name: string;
                    confidence: number;
                    attendanceState: 'ready' | 'already' | 'pulang';
                    attendanceText: string;
                  } | null = null;
                  let hasUnknown = false;

                  for (const face of faces) {
                    const match = findBestStudentMatch(face.descriptor, studentsRef.current, 51);
                    const boxW = face.box.width * scale;
                    const boxH = face.box.height * scale;
                    const rawX = offsetX + face.box.x * scale;
                    const drawX = isMirrored ? displayW - rawX - boxW : rawX;
                    const drawY = offsetY + face.box.y * scale;

                    let attendanceState: 'ready' | 'already' | 'pulang' = 'ready';
                    let attendanceText = 'Siap Absen';

                    if (match) {
                      const rec = attendanceRef.current.find(
                        (a) => a.studentId === match.student.id && a.date === todayStr
                      );
                      if (rec) {
                        if (rec.status !== AttendanceStatus.Present) {
                          attendanceState = 'already';
                          attendanceText = rec.status === AttendanceStatus.Sick ? 'Sakit' : 'Ijin';
                        } else if (rec.pulangTime) {
                          attendanceState = 'already';
                          attendanceText = 'Absen Lengkap';
                        } else if (nowMins < returnEarlyStartRef.current) {
                          attendanceState = 'already';
                          const jam = rec.scanTime
                            ? new Date(rec.scanTime).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '';
                          attendanceText = jam ? `Sudah Absen (${jam})` : 'Sudah Absen';
                        } else {
                          attendanceState = 'pulang';
                          attendanceText = 'Siap Pulang';
                        }
                      }
                    }

                    const color = !match
                      ? '#e11d48'
                      : attendanceState === 'already'
                      ? '#4338ca'
                      : '#0d9488';
                    ctx.strokeStyle = color;
                    ctx.lineWidth = 3;

                    const corner = Math.min(24, boxW * 0.25, boxH * 0.25);
                    ctx.beginPath();
                    ctx.moveTo(drawX, drawY + corner);
                    ctx.lineTo(drawX, drawY);
                    ctx.lineTo(drawX + corner, drawY);
                    ctx.moveTo(drawX + boxW - corner, drawY);
                    ctx.lineTo(drawX + boxW, drawY);
                    ctx.lineTo(drawX + boxW, drawY + corner);
                    ctx.moveTo(drawX + boxW, drawY + boxH - corner);
                    ctx.lineTo(drawX + boxW, drawY + boxH);
                    ctx.lineTo(drawX + boxW - corner, drawY + boxH);
                    ctx.moveTo(drawX + corner, drawY + boxH);
                    ctx.lineTo(drawX, drawY + boxH);
                    ctx.lineTo(drawX, drawY + boxH - corner);
                    ctx.stroke();

                    const labelText = match
                      ? `${match.student.name} (${match.confidence}%) · ${attendanceText}`
                      : 'Wajah Belum Terdaftar (<50%)';
                    ctx.font = '600 12px "DM Sans", sans-serif';
                    const textWidth = ctx.measureText(labelText).width;
                    const pillW = textWidth + 18;
                    const pillH = 26;
                    const pillX = Math.max(8, Math.min(displayW - pillW - 8, drawX));
                    const pillY = Math.max(8, drawY - pillH - 6);

                    ctx.fillStyle = !match
                      ? 'rgba(190, 18, 60, 0.92)'
                      : attendanceState === 'already'
                      ? 'rgba(67, 56, 202, 0.92)'
                      : 'rgba(13, 148, 136, 0.92)';
                    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 8);
                    ctx.fill();

                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(labelText, pillX + 9, pillY + 17);

                    if (match && !primaryMatch) {
                      primaryMatch = {
                        studentId: match.student.id,
                        name: match.student.name,
                        confidence: match.confidence,
                        attendanceState,
                        attendanceText,
                      };
                    } else if (!match) {
                      hasUnknown = true;
                    }
                  }

                  if (primaryMatch) {
                    setDetectedLabel({
                      name: primaryMatch.name,
                      confidence: primaryMatch.confidence,
                      matched: true,
                      attendanceState: primaryMatch.attendanceState,
                      attendanceText: primaryMatch.attendanceText,
                    });

                    if (cooldownRef.current === 0 && !triggeringRef.current) {
                      const nowTs = Date.now();
                      const isDebouncedAlready =
                        primaryMatch.attendanceState === 'already' &&
                        alreadyShownRef.current.studentId === primaryMatch.studentId &&
                        nowTs < alreadyShownRef.current.until;

                      if (!isDebouncedAlready) {
                        const withinGrace = nowTs - matchStreakRef.current.lastSeen <= 1500;
                        if (matchStreakRef.current.studentId === primaryMatch.studentId && withinGrace) {
                          matchStreakRef.current = {
                            studentId: primaryMatch.studentId,
                            count: matchStreakRef.current.count + 1,
                            lastSeen: nowTs,
                          };
                        } else {
                          matchStreakRef.current = {
                            studentId: primaryMatch.studentId,
                            count: 1,
                            lastSeen: nowTs,
                          };
                        }

                        if (primaryMatch.confidence >= 60 || matchStreakRef.current.count >= 2) {
                          matchStreakRef.current = { studentId: '', count: 0, lastSeen: 0 };
                          if (primaryMatch.attendanceState === 'already') {
                            alreadyShownRef.current = {
                              studentId: primaryMatch.studentId,
                              until: nowTs + 8000,
                            };
                          }
                          triggeringRef.current = true;
                          try {
                            await onFaceRecognizedRef.current(primaryMatch.studentId);
                          } finally {
                            triggeringRef.current = false;
                          }
                        }
                      }
                    }
                  } else if (hasUnknown) {
                    setDetectedLabel({ name: 'Wajah Belum Terdaftar', confidence: 0, matched: false });
                    if (Date.now() - matchStreakRef.current.lastSeen > 1500) {
                      matchStreakRef.current = { studentId: '', count: 0, lastSeen: 0 };
                    }
                  }
                }
              }
            } catch {
              // ignore transient frame error
            } finally {
              isBusyRef.current = false;
            }
          }

          if (!cancelled) {
            loopTimerRef.current = window.setTimeout(detectFrame, 180);
          }
        };

        detectFrame();

        return () => {
          window.removeEventListener('orientationchange', handleOrientationChange);
          window.removeEventListener('resize', handleOrientationChange);
          screenOrientation?.removeEventListener?.('change', handleOrientationChange);
        };
      } catch {
        if (!cancelled) {
          setModelStatus('error');
          setStatusText('Gagal mengakses kamera atau memuat model FaceAccess.');
          stopCamera();
        }
      }
      return undefined;
    };

    let cleanupListeners: (() => void) | undefined;
    initAndRun().then((cleanup) => {
      cleanupListeners = cleanup;
    });

    return () => {
      cancelled = true;
      cleanupListeners?.();
      if (loopTimerRef.current) {
        window.clearTimeout(loopTimerRef.current);
        loopTimerRef.current = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [isCameraActive, facingMode]);

  const handleSyncFromProfilePhotos = async () => {
    if (pendingPhotoStudents.length === 0 || isSyncingPhotos) return;
    setIsSyncingPhotos(true);
    let successCount = 0;

    try {
      setSyncProgress('Memuat model FaceAccess...');
      await loadFaceModels();

      for (let i = 0; i < pendingPhotoStudents.length; i++) {
        const s = pendingPhotoStudents[i];
        setSyncProgress(`Memproses ${i + 1}/${pendingPhotoStudents.length}: ${s.name}`);
        if (s.profilePicture) {
          const descriptor = await extractDescriptorFromImageSrc(s.profilePicture);
          if (descriptor) {
            updateStudent(s.id, { faceDescriptor: descriptor });
            successCount++;
          }
        }
      }

      notify(
        `Sinkronisasi selesai: ${successCount} dari ${pendingPhotoStudents.length} foto siswa terdaftar ke FaceAccess.`,
        'success'
      );
    } catch {
      notify('Gagal memproses foto siswa.', 'error');
    } finally {
      setIsSyncingPhotos(false);
      setSyncProgress('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Status Banner */}
      <div className="bg-[#0F1F2E] text-white rounded-2xl p-5 border border-slate-800 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-white/10 text-teal-300 flex items-center justify-center shrink-0">
              <FaceSmileIcon className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-white leading-snug">
                Pengenalan Wajah FaceAccess
              </h2>
              <p className="text-xs text-slate-300 font-mono tabular-nums mt-0.5 leading-snug">
                {targetStudent
                  ? targetStudent.faceDescriptor?.length === 128
                    ? `Biometrik ${targetStudent.name} siap dipindai`
                    : `Biometrik ${targetStudent.name} belum direkam`
                  : `${enrolledCount} / ${students.length} siswa memiliki biometrik wajah`}
              </p>
            </div>
          </div>

          <span
            className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0 ${
              cooldownTime > 0
                ? 'bg-amber-500/20 text-amber-200'
                : isCameraActive
                ? 'bg-teal-500/20 text-teal-200'
                : 'bg-white/10 text-slate-300'
            }`}
          >
            {cooldownTime > 0
              ? `Jeda ${cooldownTime} dtk`
              : isCameraActive
              ? 'Sedang Memindai'
              : 'Siaga'}
          </span>
        </div>

        {pendingPhotoStudents.length > 0 && (
          <div className="pt-4 border-t border-white/10 flex flex-col gap-3">
            <p className="text-xs text-slate-300">
              {syncProgress ||
                `${pendingPhotoStudents.length} siswa memiliki foto profil yang belum dipindai wajahnya.`}
            </p>
            <button
              type="button"
              onClick={handleSyncFromProfilePhotos}
              disabled={isSyncingPhotos}
              className="w-full min-h-[42px] px-4 py-2 bg-[#0D9488] hover:bg-[#0F766E] text-white rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <ArrowPathIcon className={`w-4 h-4 ${isSyncingPhotos ? 'animate-spin' : ''}`} />
              <span>{isSyncingPhotos ? 'Memproses...' : 'Sinkronkan Foto'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Camera Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-[#0F1F2E]">Kamera FaceAccess</h3>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{statusText}</p>
          </div>

          <button
            type="button"
            onClick={() => setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))}
            className="w-full min-h-[42px] px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <ArrowPathIcon className="w-4 h-4" />
            <span>{facingMode === 'user' ? 'Kamera Depan' : 'Kamera Belakang'}</span>
          </button>
        </div>

        {(targetStudent
          ? targetStudent.faceDescriptor?.length !== 128
          : enrolledCount === 0) && (
          <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex flex-col gap-3 text-xs text-amber-800">
            <div className="flex items-start gap-2.5">
              <ExclamationTriangleIcon className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">
                {targetStudent
                  ? 'Data wajah biometrik kamu belum direkam. Rekam wajah terlebih dahulu di tab Biodata Siswa agar kamera dapat mengenali wajahmu secara otomatis.'
                  : 'Belum ada data biometrik wajah siswa. Daftarkan melalui menu Biodata Siswa atau klik Sinkronkan Foto.'}
              </p>
            </div>
            {targetStudent && onGoToBiodata && (
              <button
                type="button"
                onClick={onGoToBiodata}
                className="w-full min-h-[40px] px-3 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg font-semibold transition-colors"
              >
                Isi Biodata
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => (isCameraActive ? stopCamera() : setIsCameraActive(true))}
          disabled={modelStatus === 'loading'}
          className={`w-full py-3.5 px-5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-50 ${
            isCameraActive
              ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
              : 'bg-[#0D9488] text-white hover:bg-[#0F766E]'
          }`}
        >
          {isCameraActive ? (
            <XCircleIcon className="w-5 h-5" />
          ) : (
            <CameraIcon className="w-5 h-5" />
          )}
          <span>
            {modelStatus === 'loading'
              ? 'Memuat Model AI...'
              : isCameraActive
              ? 'Nonaktifkan Kamera FaceAccess'
              : 'Aktifkan Kamera FaceAccess'}
          </span>
        </button>

        {isCameraActive && (
          <div className="w-full max-w-[340px] max-h-[68dvh] mx-auto aspect-[3/4] bg-slate-950 rounded-2xl overflow-hidden border border-slate-200 relative">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${facingMode === 'user' ? 'scale-x-[-1]' : ''}`}
            />
            <canvas
              ref={canvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none z-20"
            />

            {detectedLabel && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 max-w-[90%]">
                <div
                  className={`px-4 py-2 rounded-xl shadow-lg flex items-center gap-2 text-xs font-semibold ${
                    !detectedLabel.matched
                      ? 'bg-rose-700 text-white'
                      : detectedLabel.attendanceState === 'already'
                      ? 'bg-indigo-700 text-white'
                      : 'bg-teal-700 text-white'
                  }`}
                >
                  <CheckBadgeIcon className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {detectedLabel.matched
                      ? `${detectedLabel.name} · ${detectedLabel.confidence}% · ${
                          detectedLabel.attendanceText || 'Siap Absen'
                        }`
                      : detectedLabel.name}
                  </span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default FaceAccessScanner;
