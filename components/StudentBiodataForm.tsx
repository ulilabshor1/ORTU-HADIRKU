import React, { useEffect, useRef, useState } from 'react';
import { Student } from '../types';
import { useHardwareScanner } from '../hooks/useHardwareScanner';
import {
  captureVideoFrameDataUrl,
  detectSingleFace,
  extractDescriptorFromImageSrc,
  loadFaceModels,
} from '../utils/faceRecognition';
import {
  CameraIcon,
  FaceSmileIcon,
  PhotoIcon,
  SignalIcon,
} from '@heroicons/react/24/outline';

const EMPTY_BIODATA: Omit<Student, 'id'> = {
  name: '',
  rollNumber: '',
  nisn: '',
  className: '',
  gender: 'L',
  birthPlace: '',
  birthDate: '',
  address: '',
  fatherName: '',
  motherName: '',
  parentName: '',
  parentContact: '',
  rfidTag: '',
  profilePicture: '',
  faceDescriptor: undefined,
};

export const StudentBiodataForm: React.FC<{
  student: Student | null;
  active: boolean;
  onCancel: () => void;
  onSave: (data: Omit<Student, 'id'>) => void;
  submitLabel?: string;
}> = ({ student, active, onCancel, onSave, submitLabel }) => {
  const [formData, setFormData] = useState<Omit<Student, 'id'>>(EMPTY_BIODATA);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const faceVideoRef = useRef<HTMLVideoElement>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);
  const [isFaceCamOpen, setIsFaceCamOpen] = useState(false);
  const [faceStatusMsg, setFaceStatusMsg] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [isProcessingFace, setIsProcessingFace] = useState(false);
  const [isLiveFaceDetected, setIsLiveFaceDetected] = useState(false);

  const stopFaceCamera = () => {
    if (faceStreamRef.current) {
      faceStreamRef.current.getTracks().forEach((track) => track.stop());
      faceStreamRef.current = null;
    }
    setIsFaceCamOpen(false);
    setIsLiveFaceDetected(false);
  };

  useEffect(() => {
    if (!isFaceCamOpen) return;
    let cancelled = false;
    const timer = window.setInterval(async () => {
      if (cancelled || !faceVideoRef.current || faceVideoRef.current.readyState < 2) return;
      try {
        const res = await detectSingleFace(faceVideoRef.current);
        if (!cancelled) setIsLiveFaceDetected(Boolean(res));
      } catch {
        // ignore transient frame error
      }
    }, 450);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [isFaceCamOpen]);

  useEffect(() => {
    if (student) {
      setFormData({
        name: student.name,
        rollNumber: student.rollNumber,
        nisn: student.nisn || '',
        className: student.className || '',
        gender: student.gender || 'L',
        birthPlace: student.birthPlace || '',
        birthDate: student.birthDate || '',
        address: student.address || '',
        fatherName: student.fatherName || '',
        motherName: student.motherName || '',
        parentName: student.parentName || '',
        parentContact: student.parentContact || '',
        rfidTag: student.rfidTag || '',
        profilePicture: student.profilePicture || '',
        faceDescriptor: student.faceDescriptor,
      });
    } else {
      setFormData(EMPTY_BIODATA);
    }
    setFaceStatusMsg('');
    setFormError('');
    return () => {
      stopFaceCamera();
    };
  }, [student, active]);

  useHardwareScanner(
    (code) => {
      setFormData((prev) => ({ ...prev, rfidTag: code }));
    },
    {
      enabled: active,
      ignoreInputs: false,
    }
  );

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = async () => {
        const dataUrl = reader.result as string;
        setFormData((prev) => ({ ...prev, profilePicture: dataUrl }));
        setIsProcessingFace(true);
        setFaceStatusMsg('Mendeteksi wajah dari foto...');
        try {
          const descriptor = await extractDescriptorFromImageSrc(dataUrl);
          if (descriptor) {
            setFormData((prev) => ({ ...prev, profilePicture: dataUrl, faceDescriptor: descriptor }));
            setFaceStatusMsg('Biometrik wajah terdeteksi dan siap untuk FaceAccess.');
          } else {
            setFaceStatusMsg('Wajah belum terdeteksi jelas di foto. Gunakan rekam kamera jika perlu.');
          }
        } catch {
          setFaceStatusMsg('');
        } finally {
          setIsProcessingFace(false);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleOpenFaceCamera = async () => {
    if (isFaceCamOpen) {
      stopFaceCamera();
      return;
    }
    setIsProcessingFace(true);
    setFaceStatusMsg('Memuat model AI dan membuka kamera...');
    try {
      await loadFaceModels();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 480 },
          height: { ideal: 640 },
          aspectRatio: { ideal: 3 / 4 },
        },
      });
      faceStreamRef.current = stream;
      setIsFaceCamOpen(true);
      setFaceStatusMsg('Posisikan wajah menghadap kamera lalu klik Ambil Wajah.');
      setTimeout(() => {
        if (faceVideoRef.current) {
          faceVideoRef.current.srcObject = stream;
          faceVideoRef.current.play().catch(() => {});
        }
      }, 100);
    } catch {
      setFaceStatusMsg('Gagal membuka kamera atau memuat model FaceAccess.');
      stopFaceCamera();
    } finally {
      setIsProcessingFace(false);
    }
  };

  const handleCaptureFaceFromCamera = async () => {
    if (!faceVideoRef.current) return;
    setIsProcessingFace(true);
    setFaceStatusMsg('Menganalisis biometrik wajah...');
    try {
      const detected = await detectSingleFace(faceVideoRef.current);
      if (!detected) {
        setFaceStatusMsg('Wajah tidak terdeteksi. Pastikan pencahayaan cukup.');
        setIsProcessingFace(false);
        return;
      }
      const capturedPhoto = captureVideoFrameDataUrl(faceVideoRef.current, detected.box);
      setFormData((prev) => ({
        ...prev,
        faceDescriptor: detected.descriptor,
        profilePicture: prev.profilePicture || capturedPhoto,
      }));
      setFaceStatusMsg('Biometrik wajah berhasil direkam.');
      stopFaceCamera();
    } catch {
      setFaceStatusMsg('Gagal memproses wajah. Silakan ulangi.');
    } finally {
      setIsProcessingFace(false);
    }
  };

  const handleExtractFromExistingPhoto = async () => {
    if (!formData.profilePicture) return;
    setIsProcessingFace(true);
    setFaceStatusMsg('Mengekstrak data wajah dari foto profil...');
    try {
      const descriptor = await extractDescriptorFromImageSrc(formData.profilePicture);
      if (descriptor) {
        setFormData((prev) => ({ ...prev, faceDescriptor: descriptor }));
        setFaceStatusMsg('Data wajah berhasil diekstrak dari foto profil.');
      } else {
        setFaceStatusMsg('Wajah tidak terdeteksi pada foto profil.');
      }
    } catch {
      setFaceStatusMsg('Gagal memproses foto profil.');
    } finally {
      setIsProcessingFace(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formData.name.trim();
    const cleanRoll = formData.rollNumber.trim();
    if (!cleanName || !cleanRoll) {
      setFormError('Nama Lengkap dan NIS siswa wajib diisi.');
      return;
    }
    stopFaceCamera();
    const resolvedParentName =
      formData.parentName?.trim() ||
      formData.fatherName?.trim() ||
      formData.motherName?.trim() ||
      undefined;

    onSave({
      ...formData,
      name: cleanName,
      rollNumber: cleanRoll,
      nisn: formData.nisn?.trim() || undefined,
      className: formData.className?.trim() || '',
      birthPlace: formData.birthPlace?.trim() || undefined,
      birthDate: formData.birthDate || undefined,
      address: formData.address?.trim() || undefined,
      fatherName: formData.fatherName?.trim() || undefined,
      motherName: formData.motherName?.trim() || undefined,
      parentName: resolvedParentName,
      parentContact: formData.parentContact?.trim() || '',
      rfidTag: formData.rfidTag?.trim() || '',
    });
    if (!student) {
      setFormData(EMPTY_BIODATA);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Photo upload + Biometric status */}
      <div className="flex items-center gap-3.5 p-4 bg-slate-50 border border-slate-200 rounded-2xl">
        <button
          type="button"
          onClick={() => photoInputRef.current?.click()}
          aria-label="Unggah Foto Profil Siswa"
          className="w-20 h-20 bg-white border border-dashed border-slate-300 rounded-2xl flex items-center justify-center hover:border-teal-600 transition-colors overflow-hidden relative shrink-0"
        >
          {formData.profilePicture ? (
            <img src={formData.profilePicture} className="w-full h-full object-cover" alt="Foto Siswa" />
          ) : (
            <PhotoIcon className="w-7 h-7 text-slate-400" />
          )}
        </button>
        <div className="text-xs text-slate-600 space-y-1 flex-1 min-w-0">
          <p className="font-bold text-sm text-[#0F1F2E]">Foto Profil &amp; Biometrik Siswa</p>
          <p className="leading-relaxed">Foto digunakan pada Kartu Pelajar dan pendaftaran otomatis Face Biometric Attendance.</p>
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="text-teal-700 font-semibold hover:underline inline-block pt-0.5"
          >
            Unggah Foto Siswa
          </button>
        </div>
        <input
          type="file"
          ref={photoInputRef}
          onChange={handlePhotoUpload}
          accept="image/*"
          className="hidden"
        />
      </div>

      {/* Section A: Identitas Dasar Siswa */}
      <div className="grid grid-cols-1 gap-3.5">
        <div>
          <label htmlFor="biodata-name-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Lengkap Siswa *
          </label>
          <input
            id="biodata-name-input"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="Contoh: Ahmad Fauzi"
            value={formData.name}
            onChange={(e) => {
              setFormError('');
              setFormData({ ...formData, name: e.target.value });
            }}
          />
        </div>

        <div>
          <label htmlFor="biodata-nis-input" className="block text-xs font-semibold text-slate-700 mb-1">
            NIS (Nomor Induk Sekolah) *
          </label>
          <input
            id="biodata-nis-input"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="Contoh: 4005"
            value={formData.rollNumber}
            onChange={(e) => {
              setFormError('');
              setFormData({ ...formData, rollNumber: e.target.value });
            }}
          />
        </div>

        <div>
          <label htmlFor="biodata-nisn-input" className="block text-xs font-semibold text-slate-700 mb-1">
            NISN (Nomor Induk Siswa Nasional)
          </label>
          <input
            id="biodata-nisn-input"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="Contoh: 0154524005"
            value={formData.nisn || ''}
            onChange={(e) => setFormData({ ...formData, nisn: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="biodata-class-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Kelas
          </label>
          <input
            id="biodata-class-input"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="Contoh: 4A"
            value={formData.className}
            onChange={(e) => setFormData({ ...formData, className: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="biodata-gender-select" className="block text-xs font-semibold text-slate-700 mb-1">
            Jenis Kelamin
          </label>
          <select
            id="biodata-gender-select"
            value={formData.gender || 'L'}
            onChange={(e) => setFormData({ ...formData, gender: e.target.value as 'L' | 'P' })}
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
          >
            <option value="L">Laki-laki</option>
            <option value="P">Perempuan</option>
          </select>
        </div>

        <div>
          <label htmlFor="biodata-birthplace-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Tempat Lahir
          </label>
          <input
            id="biodata-birthplace-input"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="Contoh: Grobogan"
            value={formData.birthPlace || ''}
            onChange={(e) => setFormData({ ...formData, birthPlace: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="biodata-birthdate-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Tanggal Lahir
          </label>
          <input
            id="biodata-birthdate-input"
            type="date"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            value={formData.birthDate || ''}
            onChange={(e) => setFormData({ ...formData, birthDate: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="biodata-address-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Alamat Tempat Tinggal
          </label>
          <textarea
            id="biodata-address-input"
            rows={2}
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="Contoh: Dusun Sembukan RT 02 RW 08, Desa Kronggen, Brati"
            value={formData.address || ''}
            onChange={(e) => setFormData({ ...formData, address: e.target.value })}
          />
        </div>
      </div>

      {/* Section B: Data Orang Tua / Wali */}
      <div className="grid grid-cols-1 gap-3.5 pt-2 border-t border-slate-100">
        <div>
          <label htmlFor="biodata-father-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Ayah Kandung
          </label>
          <input
            id="biodata-father-input"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="Contoh: Bapak Slamet"
            value={formData.fatherName || ''}
            onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="biodata-mother-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Ibu Kandung
          </label>
          <input
            id="biodata-mother-input"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="Contoh: Ibu Siti"
            value={formData.motherName || ''}
            onChange={(e) => setFormData({ ...formData, motherName: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="biodata-parent-name-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Nama Wali Utama / Kontak Portal Orang Tua
          </label>
          <input
            id="biodata-parent-name-input"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="Contoh: Bapak Budi"
            value={formData.parentName || ''}
            onChange={(e) => setFormData({ ...formData, parentName: e.target.value })}
          />
        </div>

        <div>
          <label htmlFor="biodata-parent-wa-input" className="block text-xs font-semibold text-slate-700 mb-1">
            Nomor WhatsApp Orang Tua
          </label>
          <input
            id="biodata-parent-wa-input"
            className="w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:bg-white focus:border-teal-600 focus:outline-none"
            placeholder="628123456789"
            value={formData.parentContact || ''}
            onChange={(e) => setFormData({ ...formData, parentContact: e.target.value })}
          />
        </div>
      </div>

      {/* Section C: RFID & Biometrik Wajah */}
      <div className="grid grid-cols-1 gap-4 pt-2 border-t border-slate-100">
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
          <label htmlFor="biodata-rfid-input" className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
            <SignalIcon className="w-4 h-4 text-teal-700" />
            <span>RFID Tag ID (Opsional)</span>
          </label>
          <input
            id="biodata-rfid-input"
            className="w-full min-h-[42px] bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono text-slate-900 focus:border-teal-600 focus:outline-none"
            placeholder="Tempel kartu RFID atau ketik kode..."
            value={formData.rfidTag || ''}
            onChange={(e) => setFormData({ ...formData, rfidTag: e.target.value })}
          />
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <FaceSmileIcon className="w-4 h-4 text-teal-700" />
              <span>Biometrik FaceAccess</span>
            </span>
            <span
              className={`text-xs font-semibold ${
                formData.faceDescriptor?.length === 128 ? 'text-emerald-700' : 'text-slate-500'
              }`}
            >
              {formData.faceDescriptor?.length === 128 ? 'Terdaftar' : 'Belum Ada'}
            </span>
          </div>

          {isFaceCamOpen && (
            <div className="relative rounded-xl overflow-hidden bg-slate-950 border border-slate-300 aspect-[3/4] w-full max-w-[260px] max-h-[60dvh] mx-auto">
              <video
                ref={faceVideoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover scale-x-[-1]"
              />
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div
                  className={`w-28 h-36 border-2 border-dashed rounded-2xl ${
                    isLiveFaceDetected ? 'border-emerald-400' : 'border-white/70'
                  }`}
                />
              </div>
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 pointer-events-none">
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                    isLiveFaceDetected ? 'bg-emerald-700 text-white' : 'bg-slate-900/80 text-white'
                  }`}
                >
                  {isLiveFaceDetected ? 'Wajah Terdeteksi' : 'Mencari Wajah...'}
                </span>
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleOpenFaceCamera}
              disabled={isProcessingFace}
              className={`flex-1 min-h-[40px] py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 ${
                isFaceCamOpen
                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                  : 'bg-[#0F1F2E] text-white hover:bg-slate-800'
              }`}
            >
              <CameraIcon className="w-4 h-4" />
              <span>{isFaceCamOpen ? 'Tutup Kamera' : 'Rekam Wajah'}</span>
            </button>

            {isFaceCamOpen && (
              <button
                type="button"
                onClick={handleCaptureFaceFromCamera}
                disabled={isProcessingFace}
                className="flex-1 min-h-[40px] py-2 px-3 bg-[#0D9488] text-white rounded-lg text-xs font-semibold hover:bg-[#0F766E] transition-colors disabled:opacity-50"
              >
                {isProcessingFace ? 'Memproses...' : 'Ambil Wajah'}
              </button>
            )}

            {!isFaceCamOpen && formData.profilePicture && (
              <button
                type="button"
                onClick={handleExtractFromExistingPhoto}
                disabled={isProcessingFace}
                className="flex-1 min-h-[40px] py-2 px-3 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-semibold hover:bg-slate-100 transition-colors disabled:opacity-50"
              >
                Deteksi dari Foto
              </button>
            )}

            {formData.faceDescriptor && !isFaceCamOpen && (
              <button
                type="button"
                onClick={() => {
                  setFormData((prev) => ({ ...prev, faceDescriptor: undefined }));
                  setFaceStatusMsg('Data wajah dihapus.');
                }}
                className="min-h-[40px] py-2 px-3 bg-rose-50 text-rose-700 border border-rose-200 rounded-lg text-xs font-semibold hover:bg-rose-100"
              >
                Reset
              </button>
            )}
          </div>

          {faceStatusMsg && <p className="text-xs text-slate-600">{faceStatusMsg}</p>}
        </div>
      </div>

      {formError && (
        <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-700">
          {formError}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 pt-2">
        <button
          type="button"
          onClick={() => {
            stopFaceCamera();
            onCancel();
          }}
          className="min-h-[46px] py-2.5 bg-slate-100 text-slate-700 rounded-xl text-sm font-semibold hover:bg-slate-200 transition-colors"
        >
          Batal
        </button>
        <button
          type="submit"
          className="min-h-[46px] py-2.5 bg-[#0D9488] text-white rounded-xl text-sm font-semibold hover:bg-[#0F766E] transition-colors"
        >
          {submitLabel || 'Simpan Biodata Siswa'}
        </button>
      </div>
    </form>
  );
};
