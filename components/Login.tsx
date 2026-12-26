import React, { useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { SCHOOL_MOTTO_DEFAULT, useData } from '../context/DataContext';
import { BrandLogoImg } from './common/BrandAssets';
import {
  AcademicCapIcon,
  CheckCircleIcon,
  DevicePhoneMobileIcon,
  IdentificationIcon,
  KeyIcon,
  LockClosedIcon,
  PhoneIcon,
  ServerStackIcon,
  ShieldCheckIcon,
  UserPlusIcon,
} from '@heroicons/react/24/outline';

type AuthScreenMode = 'login' | 'register' | 'forgot';

const Login: React.FC = () => {
  const {
    loginWithGoogle,
    loginAsParent,
    registerParentAccount,
    getRecoveryPrompt,
    resetAccountPassword,
  } = useAuth();
  const { generalSettings, students, addStudent } = useData();

  const [authMode, setAuthMode] = useState<AuthScreenMode>('login');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // Register fields
  const [regParentName, setRegParentName] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regRelation, setRegRelation] = useState<'Ayah' | 'Ibu' | 'Wali'>('Ayah');
  const [regChildName, setRegChildName] = useState('');
  const [regChildNis, setRegChildNis] = useState('');
  const [regChildClass, setRegChildClass] = useState('1A');
  const [regPassword, setRegPassword] = useState('');
  const [regSecurityQuestion, setRegSecurityQuestion] = useState('Apa kota kelahiran ananda?');
  const [regSecurityAnswer, setRegSecurityAnswer] = useState('');

  // Forgot fields
  const [forgotId, setForgotId] = useState('');
  const [forgotAnswer, setForgotAnswer] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const recoveryPrompt = useMemo(
    () => getRecoveryPrompt(forgotId, students),
    [forgotId, getRecoveryPrompt, students]
  );

  const clearFeedback = () => {
    setError('');
    setSuccessMsg('');
  };

  const switchMode = (nextMode: AuthScreenMode) => {
    setAuthMode(nextMode);
    clearFeedback();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    setIsSubmitting(true);

    const res = await loginAsParent(identifier, password, students);
    if (!res.success) {
      setError(res.message || 'Gagal masuk. Periksa kembali No. WA / NIS dan kata sandi.');
    }
    setIsSubmitting(false);
  };

  const handleGoogleLogin = async () => {
    clearFeedback();
    setIsSubmitting(true);
    const res = await loginWithGoogle();
    if (!res.success) {
      setError(res.message || 'Gagal masuk dengan akun Google.');
    }
    setIsSubmitting(false);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (!regParentName.trim() || !regPhone.trim() || !regChildName.trim() || !regChildNis.trim()) {
      setError('Nama wali, No. WhatsApp, Nama Anak, dan NIS Anak wajib diisi.');
      return;
    }

    const existingChild = students.find(
      (s) => s.rollNumber.trim().toLowerCase() === regChildNis.trim().toLowerCase()
    );
    const linkedChild =
      existingChild ||
      addStudent({
        name: regChildName.trim(),
        rollNumber: regChildNis.trim(),
        className: regChildClass.trim() || '1A',
        gender: 'L',
        parentName: regParentName.trim(),
        parentContact: regPhone.trim(),
      });

    const res = await registerParentAccount({
      fullName: regParentName.trim(),
      phone: regPhone.trim(),
      relation: regRelation,
      password: regPassword,
      assignedClass: linkedChild.className || regChildClass.trim() || '1A',
      studentId: linkedChild.id,
      nis: linkedChild.rollNumber,
      securityQuestion: regSecurityQuestion,
      securityAnswer: regSecurityAnswer,
    });

    if (!res.success) {
      setError(res.message);
      return;
    }

    setSuccessMsg(res.message);
    setIdentifier(regPhone.trim());
    setPassword('');
    setRegParentName('');
    setRegPhone('');
    setRegChildName('');
    setRegChildNis('');
    setRegPassword('');
    setRegSecurityAnswer('');
    setAuthMode('login');
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    const res = await resetAccountPassword({
      username: forgotId,
      verificationAnswer: forgotAnswer,
      newPassword: forgotNewPassword,
      knownStudents: students,
    });
    if (!res.success) {
      setError(res.message);
      return;
    }
    setSuccessMsg(res.message);
    setIdentifier(forgotId.trim());
    setPassword('');
    setForgotAnswer('');
    setForgotNewPassword('');
    setAuthMode('login');
  };

  const schoolMottoLine = `${generalSettings.schoolName || 'SD Negeri 4 Kronggen'} - ${
    generalSettings.tagline || SCHOOL_MOTTO_DEFAULT
  }`;

  return (
    <div className="@container w-full min-h-dvh bg-white flex flex-col [@media(orientation:landscape)_and_(max-height:560px)]:grid [@media(orientation:landscape)_and_(max-height:560px)]:grid-cols-12 md:grid md:grid-cols-12 font-sans overflow-x-hidden">
      {/* Brand Showcase Panel (Top on mobile portrait / Left on landscape, tablet & desktop) */}
      <section className="md:col-span-5 lg:col-span-5 [@media(orientation:landscape)_and_(max-height:560px)]:col-span-5 bg-[#0E2421] text-white relative overflow-hidden flex flex-col justify-between px-5 py-6 sm:px-8 sm:py-8 lg:px-12 lg:py-12 [@media(orientation:landscape)_and_(max-height:560px)]:px-5 [@media(orientation:landscape)_and_(max-height:560px)]:py-4 pt-[max(1.25rem,env(safe-area-inset-top))] pl-[max(1.25rem,env(safe-area-inset-left))] shrink-0">
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#081513] via-[#0E2421] to-[#124B42]"
          aria-hidden="true"
        />
        <div
          className="absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-teal-400/10 blur-3xl pointer-events-none"
          aria-hidden="true"
        />

        {/* Brand Identity */}
        <div className="relative z-10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 lg:w-12 lg:h-12 [@media(orientation:landscape)_and_(max-height:560px)]:w-9 [@media(orientation:landscape)_and_(max-height:560px)]:h-9 bg-white rounded-xl p-1 shrink-0 shadow-sm">
              <BrandLogoImg
                src={generalSettings.schoolLogoUrl}
                fallbackType="school"
                alt="Logo SD Negeri 4 Kronggen"
                className="w-full h-full object-contain rounded-lg"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display text-sm lg:text-base font-bold text-white leading-tight">
                {generalSettings.schoolName || 'SD Negeri 4 Kronggen'}
              </p>
              <p className="text-[11px] lg:text-xs text-emerald-200/90 mt-0.5 leading-snug">
                Aplikasi Khusus Orang Tua &amp; Wali Murid
              </p>
            </div>
          </div>

          <div className="w-10 h-10 lg:w-12 lg:h-12 [@media(orientation:landscape)_and_(max-height:560px)]:w-9 [@media(orientation:landscape)_and_(max-height:560px)]:h-9 bg-white/95 rounded-xl p-1 shrink-0 shadow-sm">
            <BrandLogoImg
              src={generalSettings.appLogoUrl}
              fallbackType="mascot"
              alt="Logo Hadirku Digital"
              className="w-full h-full object-contain rounded-lg"
            />
          </div>
        </div>

        {/* Center Headline */}
        <div className="relative z-10 pt-6 pb-4 md:my-auto [@media(orientation:landscape)_and_(max-height:560px)]:py-2 space-y-3 lg:space-y-4 [@media(orientation:landscape)_and_(max-height:560px)]:space-y-1.5 max-w-lg">
          <div className="space-y-0.5">
            <p className="text-[10px] sm:text-[10.5px] lg:text-xs font-bold text-emerald-300 tracking-[0.07em] lg:tracking-[0.11em] leading-snug">
              INTEGRATED PRESENCE-STUDENT GUARDIANS
            </p>
            <p className="text-[9.5px] lg:text-[11px] font-medium text-emerald-100/80 tracking-[0.08em] lg:tracking-[0.1em] leading-snug">
              FOR INTERNAL ENVIRONMENT ONLY
            </p>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl lg:text-[2.6rem] [@media(orientation:landscape)_and_(max-height:560px)]:text-xl font-bold text-white leading-[1.12] tracking-tight">
            Pantau Kehadiran Anak Secara Langsung
          </h1>
          <p className="text-xs sm:text-sm text-slate-200/95 leading-relaxed max-w-md">
            Terhubung otomatis dengan Aplikasi Siswa, Guru Kelas, dan Operator sekolah.
          </p>

          <div className="hidden md:grid [@media(orientation:landscape)_and_(max-height:560px)]:grid grid-cols-1 gap-2.5 [@media(orientation:landscape)_and_(max-height:560px)]:gap-1.5 pt-4 [@media(orientation:landscape)_and_(max-height:560px)]:pt-2 border-t border-white/15 text-xs [@media(orientation:landscape)_and_(max-height:560px)]:text-[11px]">
            <div className="flex items-center gap-2.5 text-emerald-100/90">
              <DevicePhoneMobileIcon className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Absen wajah &amp; jam pulang langsung</span>
            </div>
            <div className="flex items-center gap-2.5 text-emerald-100/90">
              <AcademicCapIcon className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Persetujuan ijin &amp; pesan guru kelas</span>
            </div>
            <div className="flex items-center gap-2.5 text-emerald-100/90">
              <ServerStackIcon className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Sinkronisasi cloud Firebase lintas perangkat</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="relative z-10 pt-3 border-t border-white/15 flex items-center justify-between gap-2 text-[11px] text-emerald-100/80">
          <span className="truncate">{schoolMottoLine}</span>
          <span className="shrink-0">© 2026</span>
        </div>
      </section>

      {/* Authentication Form Panel */}
      <section className="md:col-span-7 lg:col-span-7 [@media(orientation:landscape)_and_(max-height:560px)]:col-span-7 flex-1 flex items-start md:items-center [@media(orientation:landscape)_and_(max-height:560px)]:items-center justify-center px-5 py-6 sm:px-8 sm:py-10 lg:px-12 [@media(orientation:landscape)_and_(max-height:560px)]:px-6 [@media(orientation:landscape)_and_(max-height:560px)]:py-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] pr-[max(1.25rem,env(safe-area-inset-right))] bg-white overflow-y-auto">
        <div className="w-full max-w-[460px] space-y-5 [@media(orientation:landscape)_and_(max-height:560px)]:space-y-2.5">
          <div className="space-y-1">
            <h2 className="font-display text-2xl lg:text-3xl [@media(orientation:landscape)_and_(max-height:560px)]:text-lg font-bold text-[#0F1F2E] tracking-tight">
              {authMode === 'login'
                ? 'Masuk Akun Orang Tua'
                : authMode === 'register'
                ? 'Daftar Wali & Hubungkan Anak'
                : 'Pulihkan Kata Sandi'}
            </h2>
            <p className="text-sm [@media(orientation:landscape)_and_(max-height:560px)]:text-xs text-slate-600">
              {authMode === 'login'
                ? 'Gunakan akun Google (Cloud Sync) atau No. WA / NIS anak.'
                : authMode === 'register'
                ? 'Daftarkan akun wali dan tautkan NIS anak Anda ke ekosistem sekolah.'
                : 'Verifikasi dengan pertanyaan keamanan atau kode sekolah SDN4KRO.'}
            </p>
          </div>

          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Mode Akses Orang Tua"
            className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl"
          >
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'login'}
              onClick={() => switchMode('login')}
              className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                authMode === 'login'
                  ? 'bg-white text-[#0E2421] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LockClosedIcon className="w-4 h-4 shrink-0" />
              <span>Masuk</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'register'}
              onClick={() => switchMode('register')}
              className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                authMode === 'register'
                  ? 'bg-white text-[#0E2421] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserPlusIcon className="w-4 h-4 shrink-0" />
              <span>Daftar Wali</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authMode === 'forgot'}
              onClick={() => switchMode('forgot')}
              className={`min-h-[44px] px-2 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                authMode === 'forgot'
                  ? 'bg-white text-[#0E2421] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <KeyIcon className="w-4 h-4 shrink-0" />
              <span>Lupa Sandi</span>
            </button>
          </div>

          {successMsg && (
            <div
              role="status"
              className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-800 flex items-start gap-2"
            >
              <CheckCircleIcon className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-medium text-rose-700"
            >
              {error}
            </div>
          )}

          {/* MODE 1: LOGIN */}
          {authMode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-3.5 [@media(orientation:landscape)_and_(max-height:560px)]:space-y-2">
              <div className="space-y-1">
                <label htmlFor="parent-login-id" className="block text-xs font-semibold text-slate-700">
                  No. WhatsApp Wali atau NIS Anak
                </label>
                <div className="relative">
                  <IdentificationIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="parent-login-id"
                    type="text"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Contoh: 081234561001 atau 1001"
                    className="w-full min-h-[44px] [@media(orientation:landscape)_and_(max-height:560px)]:min-h-[38px] pl-10 pr-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="parent-login-pass" className="block text-xs font-semibold text-slate-700">
                    Kata Sandi
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-semibold text-teal-700 hover:underline whitespace-nowrap"
                  >
                    Lupa Password?
                  </button>
                </div>
                <div className="relative">
                  <LockClosedIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="parent-login-pass"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kata sandi orang tua"
                    className="w-full min-h-[44px] [@media(orientation:landscape)_and_(max-height:560px)]:min-h-[38px] pl-10 pr-4 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] placeholder:text-slate-400 focus:bg-white focus:border-teal-600 focus:outline-none transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 [@media(orientation:landscape)_and_(max-height:560px)]:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[46px] [@media(orientation:landscape)_and_(max-height:560px)]:min-h-[40px] px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold text-sm [@media(orientation:landscape)_and_(max-height:560px)]:text-xs rounded-xl transition-colors disabled:opacity-60 cursor-pointer"
                >
                  {isSubmitting ? 'Memverifikasi...' : 'Masuk Aplikasi Orang Tua'}
                </button>

                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={handleGoogleLogin}
                  className="w-full min-h-[46px] [@media(orientation:landscape)_and_(max-height:560px)]:min-h-[40px] px-4 bg-white hover:bg-slate-50 border border-slate-300 text-[#0F1F2E] font-semibold text-sm [@media(orientation:landscape)_and_(max-height:560px)]:text-xs rounded-xl inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  <span>Masuk dengan Google</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 text-center leading-snug">
                Masuk dengan Google mengaktifkan sinkronisasi cloud Firebase lintas perangkat secara otomatis.
              </p>
            </form>
          )}

          {/* MODE 2: REGISTER */}
          {authMode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="reg-parent-name" className="block text-xs font-semibold text-slate-700">
                    Nama Orang Tua / Wali *
                  </label>
                  <input
                    id="reg-parent-name"
                    type="text"
                    required
                    value={regParentName}
                    onChange={(e) => setRegParentName(e.target.value)}
                    placeholder="Contoh: Ibu Sulastri"
                    className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="reg-parent-rel" className="block text-xs font-semibold text-slate-700">
                    Hubungan Wali
                  </label>
                  <select
                    id="reg-parent-rel"
                    value={regRelation}
                    onChange={(e) => setRegRelation(e.target.value as 'Ayah' | 'Ibu' | 'Wali')}
                    className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                  >
                    <option value="Ayah">Ayah</option>
                    <option value="Ibu">Ibu</option>
                    <option value="Wali">Wali</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-parent-phone" className="block text-xs font-semibold text-slate-700">
                  No. WhatsApp Aktif *
                </label>
                <div className="relative">
                  <PhoneIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="reg-parent-phone"
                    type="tel"
                    required
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="081234567890"
                    className="w-full min-h-[44px] pl-10 pr-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-3">
                <p className="text-xs font-semibold text-[#0E2421]">Tautkan Data Anak Pertama</p>
                <div className="space-y-1">
                  <label htmlFor="reg-child-name" className="block text-xs font-semibold text-slate-700">
                    Nama Lengkap Anak *
                  </label>
                  <input
                    id="reg-child-name"
                    type="text"
                    required
                    value={regChildName}
                    onChange={(e) => setRegChildName(e.target.value)}
                    placeholder="Contoh: Bintang Pratama"
                    className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="reg-child-nis" className="block text-xs font-semibold text-slate-700">
                      NIS Anak *
                    </label>
                    <input
                      id="reg-child-nis"
                      type="text"
                      required
                      value={regChildNis}
                      onChange={(e) => setRegChildNis(e.target.value)}
                      placeholder="Contoh: 4010"
                      className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="reg-child-class" className="block text-xs font-semibold text-slate-700">
                      Kelas *
                    </label>
                    <input
                      id="reg-child-class"
                      type="text"
                      required
                      value={regChildClass}
                      onChange={(e) => setRegChildClass(e.target.value)}
                      placeholder="Contoh: 1A"
                      className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="reg-parent-password" className="block text-xs font-semibold text-slate-700">
                  Kata Sandi Baru (min. 5 karakter) *
                </label>
                <input
                  id="reg-parent-password"
                  type="password"
                  required
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Buat kata sandi akun orang tua"
                  className="w-full min-h-[44px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <p className="text-xs font-semibold text-[#0F1F2E] flex items-center gap-1.5">
                  <ShieldCheckIcon className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>Pertanyaan Keamanan</span>
                </p>
                <input
                  type="text"
                  aria-label="Pertanyaan Keamanan"
                  value={regSecurityQuestion}
                  onChange={(e) => setRegSecurityQuestion(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-[#0F1F2E]"
                />
                <input
                  type="text"
                  required
                  aria-label="Jawaban Keamanan"
                  value={regSecurityAnswer}
                  onChange={(e) => setRegSecurityAnswer(e.target.value)}
                  placeholder="Jawaban pemulihan *"
                  className="w-full min-h-[42px] px-3 bg-white border border-slate-200 rounded-lg text-xs text-[#0F1F2E] focus:border-teal-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] px-4 bg-[#0D9488] hover:bg-[#0F766E] text-white font-semibold text-sm rounded-xl transition-colors cursor-pointer"
              >
                Daftarkan Akun &amp; Tautkan Anak
              </button>
            </form>
          )}

          {/* MODE 3: FORGOT PASSWORD */}
          {authMode === 'forgot' && (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="forgot-parent-id" className="block text-xs font-semibold text-slate-700">
                  No. WhatsApp Wali atau NIS Anak
                </label>
                <input
                  id="forgot-parent-id"
                  type="text"
                  required
                  value={forgotId}
                  onChange={(e) => setForgotId(e.target.value)}
                  placeholder="Masukkan No. WA atau NIS anak"
                  className="w-full min-h-[46px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>

              {forgotId.trim() && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-1">
                  <p className="font-semibold text-[#0F1F2E]">
                    {recoveryPrompt.found
                      ? 'Pertanyaan Verifikasi:'
                      : 'Akun belum ditemukan di perangkat ini.'}
                  </p>
                  {recoveryPrompt.found && <p className="text-slate-600">{recoveryPrompt.question}</p>}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="forgot-parent-answer" className="block text-xs font-semibold text-slate-700">
                  Jawaban Keamanan / Kode Sekolah
                </label>
                <input
                  id="forgot-parent-answer"
                  type="text"
                  required
                  value={forgotAnswer}
                  onChange={(e) => setForgotAnswer(e.target.value)}
                  placeholder="Jawaban keamanan atau SDN4KRO"
                  className="w-full min-h-[46px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="forgot-parent-newpass" className="block text-xs font-semibold text-slate-700">
                  Kata Sandi Baru (min. 5 karakter)
                </label>
                <input
                  id="forgot-parent-newpass"
                  type="password"
                  required
                  value={forgotNewPassword}
                  onChange={(e) => setForgotNewPassword(e.target.value)}
                  placeholder="Masukkan kata sandi baru"
                  className="w-full min-h-[46px] px-3.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-[#0F1F2E] focus:bg-white focus:border-teal-600 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] px-4 bg-[#0E2421] hover:bg-slate-800 text-white font-semibold text-sm rounded-xl transition-colors cursor-pointer"
              >
                Simpan Kata Sandi Baru
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
};

export default Login;
