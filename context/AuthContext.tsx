import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { auth, googleProvider } from '../src/firebase';
import { RegisteredAccount, Student } from '../types';
import { formatWhatsappPhoneNumber } from '../utils/attendanceRules';
import { ensureParentProfileDoc } from '../utils/firestoreClientOps';
import { hashPassword, isHashedPassword, verifyPassword } from '../utils/passwordHash';

export interface LoginResult {
  success: boolean;
  error?: 'username' | 'password' | 'generic';
  message?: string;
}

export interface AuthActionResult {
  success: boolean;
  message: string;
}

export type ParentRole = 'parent';

export interface SessionProfile {
  role: ParentRole;
  displayName: string;
  username?: string;
  phone?: string;
  email?: string;
  relation?: 'Ayah' | 'Ibu' | 'Wali';
  assignedClass: string;
  studentId?: string;
  nis?: string;
  authMode?: 'local' | 'google';
}

interface AuthContextType {
  isAuthenticated: boolean;
  authReady: boolean;
  firebaseUser: User | null;
  staffProfile: SessionProfile;
  registeredUsers: RegisteredAccount[];
  setAssignedClass: (className: string) => void;
  setActiveChild: (student: Student) => void;
  loginWithGoogle: () => Promise<LoginResult>;
  loginAsParent: (identifier: string, password: string, knownStudents?: Student[]) => Promise<LoginResult>;
  loginWithDemoParent: (params: {
    fullName: string;
    phone: string;
    relation: 'Ayah' | 'Ibu' | 'Wali';
    firstStudent: Student;
    password: string;
  }) => void;
  registerParentAccount: (input: {
    fullName: string;
    phone: string;
    relation: 'Ayah' | 'Ibu' | 'Wali';
    password: string;
    assignedClass: string;
    studentId: string;
    nis: string;
    securityQuestion: string;
    securityAnswer: string;
  }) => Promise<AuthActionResult>;
  updateParentProfile: (updates: {
    displayName: string;
    phone: string;
    relation: 'Ayah' | 'Ibu' | 'Wali';
  }) => void;
  getRecoveryPrompt: (identifier: string, knownStudents?: Student[]) => { found: boolean; question: string };
  resetAccountPassword: (input: {
    username: string;
    verificationAnswer: string;
    newPassword: string;
    knownStudents?: Student[];
  }) => Promise<AuthActionResult>;
  logout: () => void;
  clearParentAccount: () => void;
}

const DEFAULT_PROFILE: SessionProfile = {
  role: 'parent',
  displayName: 'Orang Tua / Wali Murid',
  username: '',
  phone: '',
  relation: 'Ayah',
  assignedClass: '1A',
  authMode: 'local',
};

const SCHOOL_RECOVERY_CODE = 'SDN4KRO';
const DEFAULT_PARENT_PIN = 'ortu123';
const USERS_STORAGE_KEY = 'hadirku_parent_users_v1';
const AUTH_STORAGE_KEY = 'hadirku_parent_auth_v1';
const PROFILE_STORAGE_KEY = 'hadirku_parent_profile_v1';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function normalizeIdentifier(value: string): string {
  const clean = value.trim();
  if (/^(\+?62|0|8)[0-9\s-]{6,}$/.test(clean)) {
    return formatWhatsappPhoneNumber(clean);
  }
  return clean.toLowerCase();
}

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState(true);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [staffProfile, setStaffProfile] = useState<SessionProfile>(DEFAULT_PROFILE);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredAccount[]>([]);

  const persistProfile = useCallback((profile: SessionProfile) => {
    setStaffProfile(profile);
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  }, []);

  const persistUsers = useCallback((users: RegisteredAccount[]) => {
    const parentOnly = users.filter((u) => u.role === 'parent');
    setRegisteredUsers(parentOnly);
    localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(parentOnly));
  }, []);

  // Load saved local session & registered parent accounts (auto-migrate plaintext passwords)
  useEffect(() => {
    const authFlag = localStorage.getItem(AUTH_STORAGE_KEY);
    const storedProfile = localStorage.getItem(PROFILE_STORAGE_KEY);

    if (authFlag === 'true' && storedProfile) {
      try {
        const parsed = JSON.parse(storedProfile) as Partial<SessionProfile>;
        if (parsed.role === 'parent') {
          setStaffProfile({ ...DEFAULT_PROFILE, ...parsed, role: 'parent' });
          setIsAuthenticated(true);
        } else {
          localStorage.removeItem(AUTH_STORAGE_KEY);
          localStorage.removeItem(PROFILE_STORAGE_KEY);
        }
      } catch {
        localStorage.removeItem(AUTH_STORAGE_KEY);
        localStorage.removeItem(PROFILE_STORAGE_KEY);
      }
    }

    const storedUsers = localStorage.getItem(USERS_STORAGE_KEY);
    if (storedUsers) {
      try {
        const parsed = JSON.parse(storedUsers);
        if (Array.isArray(parsed)) {
          const parents = parsed.filter((u: RegisteredAccount) => u.role === 'parent');
          setRegisteredUsers(parents);
          // Background migration of any legacy plaintext password / answer to PBKDF2-SHA256
          const needsMigration = parents.some(
            (u) => !isHashedPassword(u.password) || !isHashedPassword(u.securityAnswer)
          );
          if (needsMigration) {
            void (async () => {
              try {
                const migrated = await Promise.all(
                  parents.map(async (u) => ({
                    ...u,
                    password: isHashedPassword(u.password) ? u.password : await hashPassword(u.password),
                    securityAnswer: isHashedPassword(u.securityAnswer)
                      ? u.securityAnswer
                      : await hashPassword(u.securityAnswer.trim().toLowerCase()),
                  }))
                );
                persistUsers(migrated);
              } catch {
                // keep existing records if Web Crypto is unavailable
              }
            })();
          }
        }
      } catch {
        // ignore invalid stored accounts
      }
    }

    setIsLoading(false);
  }, [persistUsers]);

  // Listen to Firebase Auth state (Google Cloud Sync gate)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setIsAuthenticated(true);
        localStorage.setItem(AUTH_STORAGE_KEY, 'true');
        setStaffProfile((prev) => {
          const next: SessionProfile = {
            ...prev,
            role: 'parent',
            authMode: 'google',
            email: user.email || prev.email,
            username: user.email || prev.username,
            displayName:
              prev.displayName && prev.displayName !== DEFAULT_PROFILE.displayName
                ? prev.displayName
                : user.displayName || 'Orang Tua / Wali Murid',
          };
          localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(next));
          return next;
        });
      }
    });
    return () => unsubscribe();
  }, []);

  const setAssignedClass = useCallback(
    (className: string) => {
      persistProfile({ ...staffProfile, assignedClass: className });
    },
    [persistProfile, staffProfile]
  );

  const setActiveChild = useCallback(
    (student: Student) => {
      persistProfile({
        ...staffProfile,
        studentId: student.id,
        nis: student.rollNumber,
        assignedClass: student.className || '1A',
      });
    },
    [persistProfile, staffProfile]
  );

  const loginWithGoogle = useCallback(async (): Promise<LoginResult> => {
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      const nextProfile: SessionProfile = {
        ...staffProfile,
        role: 'parent',
        authMode: 'google',
        displayName: user.displayName || staffProfile.displayName || 'Orang Tua / Wali Murid',
        username: user.email || user.uid,
        email: user.email || undefined,
      };
      localStorage.setItem(AUTH_STORAGE_KEY, 'true');
      persistProfile(nextProfile);
      setFirebaseUser(user);
      setIsAuthenticated(true);

      // Ensure parent cloud profile document exists before subcollection writes
      await ensureParentProfileDoc({
        uid: user.uid,
        displayName: nextProfile.displayName,
        phone: nextProfile.phone,
        relation: nextProfile.relation,
        email: user.email,
        schoolCode: 'SDN4KRO',
      });

      return { success: true };
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      if (message.includes('popup-closed-by-user')) {
        return { success: false, error: 'generic', message: 'Login Google dibatalkan.' };
      }
      if (message.includes('popup-blocked')) {
        return {
          success: false,
          error: 'generic',
          message: 'Pop-up login diblokir browser. Izinkan pop-up untuk masuk dengan Google.',
        };
      }
      return {
        success: false,
        error: 'generic',
        message: 'Gagal masuk dengan Google. Periksa koneksi internet dan coba lagi.',
      };
    }
  }, [persistProfile, staffProfile]);

  const loginAsParent = useCallback(
    async (
      identifier: string,
      password: string,
      knownStudents: Student[] = []
    ): Promise<LoginResult> => {
      const cleanId = identifier.trim();
      const cleanPass = password.trim();
      if (!cleanId) {
        return { success: false, error: 'username', message: 'Masukkan No. WhatsApp atau NIS anak.' };
      }
      if (!cleanPass) {
        return { success: false, error: 'password', message: 'Masukkan kata sandi orang tua.' };
      }

      const normId = normalizeIdentifier(cleanId);

      const matchedAccount = registeredUsers.find(
        (u) =>
          u.role === 'parent' &&
          (normalizeIdentifier(u.username) === normId ||
            (u.phone && normalizeIdentifier(u.phone) === normId) ||
            (u.nis && u.nis.trim().toLowerCase() === cleanId.toLowerCase()))
      );

      const matchedStudent = knownStudents.find(
        (s) =>
          s.rollNumber.trim().toLowerCase() === cleanId.toLowerCase() ||
          (matchedAccount?.studentId && s.id === matchedAccount.studentId) ||
          (s.parentContact && normalizeIdentifier(s.parentContact) === normId)
      );

      if (!matchedAccount && !matchedStudent) {
        return {
          success: false,
          error: 'username',
          message: `Akun dengan No. WA / NIS "${cleanId}" belum ditemukan. Silakan daftar akun wali baru.`,
        };
      }

      if (matchedAccount) {
        const verification = await verifyPassword(cleanPass, matchedAccount.password);
        if (!verification.valid) {
          return { success: false, error: 'password', message: 'Kata sandi orang tua tidak sesuai.' };
        }
        if (verification.needsRehash) {
          const hashed = await hashPassword(cleanPass);
          persistUsers(
            registeredUsers.map((u) => (u.id === matchedAccount.id ? { ...u, password: hashed } : u))
          );
        }
      } else if (
        cleanPass !== DEFAULT_PARENT_PIN &&
        cleanPass !== matchedStudent?.rollNumber
      ) {
        return {
          success: false,
          error: 'password',
          message: `Kata sandi salah. Untuk akses awal anak yang sudah terdaftar, gunakan sandi default: ${DEFAULT_PARENT_PIN}`,
        };
      }

      const activeChild = matchedStudent || knownStudents[0];
      localStorage.setItem(AUTH_STORAGE_KEY, 'true');
      persistProfile({
        role: 'parent',
        authMode: 'local',
        displayName: matchedAccount?.fullName || activeChild?.parentName || 'Orang Tua / Wali Murid',
        username: matchedAccount?.username || activeChild?.parentContact || cleanId,
        phone: matchedAccount?.phone || activeChild?.parentContact || '',
        relation: matchedAccount?.relation || 'Ayah',
        assignedClass: activeChild?.className || matchedAccount?.assignedClass || '1A',
        studentId: activeChild?.id,
        nis: activeChild?.rollNumber,
      });
      setIsAuthenticated(true);
      return { success: true };
    },
    [persistProfile, persistUsers, registeredUsers]
  );

  // Retained internal helper for preview/testing compatibility
  const loginWithDemoParent = useCallback(
    (params: {
      fullName: string;
      phone: string;
      relation: 'Ayah' | 'Ibu' | 'Wali';
      firstStudent: Student;
      password: string;
    }) => {
      const normalizedPhone = formatWhatsappPhoneNumber(params.phone);
      const demoAccount: RegisteredAccount = {
        id: 'usr-parent-demo',
        username: normalizedPhone,
        fullName: params.fullName,
        role: 'parent',
        phone: normalizedPhone,
        relation: params.relation,
        assignedClass: params.firstStudent.className || '1A',
        studentId: params.firstStudent.id,
        nis: params.firstStudent.rollNumber,
        password: params.password,
        securityQuestion: 'Kode Sekolah',
        securityAnswer: SCHOOL_RECOVERY_CODE,
        createdAt: new Date().toISOString(),
      };

      const others = registeredUsers.filter((u) => u.id !== 'usr-parent-demo');
      persistUsers([demoAccount, ...others]);

      localStorage.setItem(AUTH_STORAGE_KEY, 'true');
      persistProfile({
        role: 'parent',
        authMode: 'local',
        displayName: params.fullName,
        username: normalizedPhone,
        phone: normalizedPhone,
        relation: params.relation,
        assignedClass: params.firstStudent.className || '1A',
        studentId: params.firstStudent.id,
        nis: params.firstStudent.rollNumber,
      });
      setIsAuthenticated(true);

      // Upgrade demo credentials to PBKDF2 asynchronously so plaintext never stays stored
      void (async () => {
        try {
          const [pwHash, ansHash] = await Promise.all([
            hashPassword(params.password),
            hashPassword(SCHOOL_RECOVERY_CODE.toLowerCase()),
          ]);
          persistUsers([
            { ...demoAccount, password: pwHash, securityAnswer: ansHash },
            ...others,
          ]);
        } catch {
          // ignore if Web Crypto unavailable
        }
      })();
    },
    [persistProfile, persistUsers, registeredUsers]
  );

  const registerParentAccount = useCallback(
    async (input: {
      fullName: string;
      phone: string;
      relation: 'Ayah' | 'Ibu' | 'Wali';
      password: string;
      assignedClass: string;
      studentId: string;
      nis: string;
      securityQuestion: string;
      securityAnswer: string;
    }): Promise<AuthActionResult> => {
      const cleanName = input.fullName.trim();
      const cleanPhone = input.phone.trim() ? formatWhatsappPhoneNumber(input.phone) : '';
      const cleanNis = input.nis.trim();
      const cleanPassword = input.password;
      const cleanAnswer = input.securityAnswer.trim();

      if (!cleanName || !cleanPhone || !cleanNis || cleanPassword.length < 5) {
        return {
          success: false,
          message: 'Nama wali, No. WhatsApp, NIS anak, dan kata sandi (min. 5 karakter) wajib diisi.',
        };
      }
      if (!cleanAnswer) {
        return {
          success: false,
          message: 'Jawaban pertanyaan keamanan wajib diisi untuk pemulihan kata sandi.',
        };
      }

      const exists = registeredUsers.some(
        (u) => u.phone === cleanPhone || (u.nis && u.nis.toLowerCase() === cleanNis.toLowerCase())
      );
      if (exists) {
        return {
          success: false,
          message: 'No. WhatsApp atau NIS anak sudah terdaftar. Silakan masuk atau gunakan Lupa Sandi.',
        };
      }

      const [passwordHash, securityAnswerHash] = await Promise.all([
        hashPassword(cleanPassword),
        hashPassword(cleanAnswer.toLowerCase()),
      ]);

      const newAccount: RegisteredAccount = {
        id: `usr-parent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        username: cleanPhone,
        fullName: cleanName,
        role: 'parent',
        phone: cleanPhone,
        relation: input.relation,
        assignedClass: input.assignedClass.trim() || '1A',
        studentId: input.studentId,
        nis: cleanNis,
        password: passwordHash,
        securityQuestion: input.securityQuestion.trim() || 'Apa kota kelahiran ananda?',
        securityAnswer: securityAnswerHash,
        createdAt: new Date().toISOString(),
      };

      persistUsers([newAccount, ...registeredUsers]);
      return {
        success: true,
        message: `Akun wali "${cleanName}" berhasil dibuat dan terhubung dengan NIS ${cleanNis}. Silakan masuk.`,
      };
    },
    [persistUsers, registeredUsers]
  );

  const updateParentProfile = useCallback(
    (updates: { displayName: string; phone: string; relation: 'Ayah' | 'Ibu' | 'Wali' }) => {
      const normalizedPhone = updates.phone.trim()
        ? formatWhatsappPhoneNumber(updates.phone)
        : staffProfile.phone || '';
      const nextProfile: SessionProfile = {
        ...staffProfile,
        displayName: updates.displayName.trim() || staffProfile.displayName,
        phone: normalizedPhone,
        relation: updates.relation,
      };
      persistProfile(nextProfile);

      if (registeredUsers.length > 0) {
        const nextUsers = registeredUsers.map((u) =>
          u.username === staffProfile.username || (staffProfile.phone && u.phone === staffProfile.phone)
            ? {
                ...u,
                fullName: nextProfile.displayName,
                phone: normalizedPhone,
                relation: updates.relation,
              }
            : u
        );
        persistUsers(nextUsers);
      }

      if (firebaseUser) {
        void ensureParentProfileDoc({
          uid: firebaseUser.uid,
          displayName: nextProfile.displayName,
          phone: normalizedPhone,
          relation: updates.relation,
          email: firebaseUser.email,
          schoolCode: 'SDN4KRO',
        });
      }
    },
    [firebaseUser, persistProfile, persistUsers, registeredUsers, staffProfile]
  );

  const getRecoveryPrompt = useCallback(
    (identifier: string, knownStudents: Student[] = []): { found: boolean; question: string } => {
      const clean = identifier.trim();
      if (!clean) return { found: false, question: '' };
      const norm = normalizeIdentifier(clean);

      const matched = registeredUsers.find(
        (u) =>
          normalizeIdentifier(u.username) === norm ||
          (u.phone && normalizeIdentifier(u.phone) === norm) ||
          (u.nis && u.nis.toLowerCase() === clean.toLowerCase())
      );
      if (matched) {
        return {
          found: true,
          question: `${matched.securityQuestion} (atau Kode Sekolah: SDN4KRO)`,
        };
      }

      const matchedStudent = knownStudents.find(
        (s) => s.rollNumber.toLowerCase() === clean.toLowerCase()
      );
      if (matchedStudent) {
        return {
          found: true,
          question: `Wali dari ${matchedStudent.name} (Kelas ${matchedStudent.className || '-'}) — Gunakan Kode Pemulihan Sekolah: SDN4KRO`,
        };
      }

      return { found: false, question: '' };
    },
    [registeredUsers]
  );

  const resetAccountPassword = useCallback(
    async (input: {
      username: string;
      verificationAnswer: string;
      newPassword: string;
      knownStudents?: Student[];
    }): Promise<AuthActionResult> => {
      const cleanId = input.username.trim();
      const cleanAnswer = input.verificationAnswer.trim();

      if (!cleanId || !cleanAnswer || input.newPassword.length < 5) {
        return {
          success: false,
          message: 'Lengkapi No. WA / NIS anak, verifikasi keamanan, dan sandi baru (min. 5 karakter).',
        };
      }

      const norm = normalizeIdentifier(cleanId);
      const idx = registeredUsers.findIndex(
        (u) =>
          normalizeIdentifier(u.username) === norm ||
          (u.phone && normalizeIdentifier(u.phone) === norm) ||
          (u.nis && u.nis.toLowerCase() === cleanId.toLowerCase())
      );

      if (idx >= 0) {
        const target = registeredUsers[idx];
        const answerCheck = await verifyPassword(cleanAnswer.toLowerCase(), target.securityAnswer);
        const isMatched =
          answerCheck.valid || cleanAnswer.toUpperCase() === SCHOOL_RECOVERY_CODE;

        if (!isMatched) {
          return {
            success: false,
            message: 'Jawaban keamanan tidak sesuai dengan akun terdaftar.',
          };
        }

        const newPasswordHash = await hashPassword(input.newPassword);
        const updatedUsers = [...registeredUsers];
        updatedUsers[idx] = { ...target, password: newPasswordHash };
        persistUsers(updatedUsers);
        return {
          success: true,
          message: `Kata sandi untuk ${target.fullName} berhasil diperbarui. Silakan masuk.`,
        };
      }

      const matchedStudent = (input.knownStudents || []).find(
        (s) => s.rollNumber.toLowerCase() === cleanId.toLowerCase()
      );
      if (matchedStudent && cleanAnswer.toUpperCase() === SCHOOL_RECOVERY_CODE) {
        const [pwHash, ansHash] = await Promise.all([
          hashPassword(input.newPassword),
          hashPassword(SCHOOL_RECOVERY_CODE.toLowerCase()),
        ]);
        const newAcc: RegisteredAccount = {
          id: `usr-parent-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          username: matchedStudent.parentContact || matchedStudent.rollNumber,
          fullName: matchedStudent.parentName || `Wali ${matchedStudent.name}`,
          role: 'parent',
          phone: matchedStudent.parentContact,
          relation: 'Wali',
          assignedClass: matchedStudent.className || '1A',
          studentId: matchedStudent.id,
          nis: matchedStudent.rollNumber,
          password: pwHash,
          securityQuestion: 'Kode Sekolah',
          securityAnswer: ansHash,
          createdAt: new Date().toISOString(),
        };
        persistUsers([newAcc, ...registeredUsers]);
        return {
          success: true,
          message: `Kata sandi wali ${matchedStudent.name} berhasil disimpan. Silakan masuk.`,
        };
      }

      return {
        success: false,
        message: `Akun dengan identitas "${cleanId}" tidak ditemukan.`,
      };
    },
    [persistUsers, registeredUsers]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(PROFILE_STORAGE_KEY);
    setIsAuthenticated(false);
    setFirebaseUser(null);
    if (auth.currentUser) {
      void signOut(auth);
    }
  }, []);

  const clearParentAccount = useCallback(() => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    localStorage.removeItem(PROFILE_STORAGE_KEY);
    localStorage.removeItem(USERS_STORAGE_KEY);
    setRegisteredUsers([]);
    setStaffProfile(DEFAULT_PROFILE);
    setIsAuthenticated(false);
    setFirebaseUser(null);
    if (auth.currentUser) {
      void signOut(auth);
    }
  }, []);

  if (isLoading) {
    return null;
  }

  return (
    <AuthContext.Provider
      value={{
        isAuthenticated,
        authReady,
        firebaseUser,
        staffProfile,
        registeredUsers,
        setAssignedClass,
        setActiveChild,
        loginWithGoogle,
        loginAsParent,
        loginWithDemoParent,
        registerParentAccount,
        updateParentProfile,
        getRecoveryPrompt,
        resetAccountPassword,
        logout,
        clearParentAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
