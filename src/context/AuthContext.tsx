import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  saasApi,
  type AccountProfile,
  type PublicUser,
} from '../services/api';

const ACTIVE_PROFILE_KEY = 'lotmetric_active_profile_v1';

export type SyncStatus = 'idle' | 'saving' | 'saved' | 'error';

interface AuthContextValue {
  user: PublicUser | null;
  isPro: boolean;
  loading: boolean;
  billingConfigured: boolean;
  paddleClientToken: string | null;
  paddleEnvironment: 'sandbox' | 'production';
  profiles: AccountProfile[];
  activeProfileId: string | null;
  activeProfile: AccountProfile | null;
  syncStatus: SyncStatus;
  emailNotice: 'verified' | 'verify_failed' | null;
  resetTokenFromUrl: string | null;
  clearResetToken: () => void;
  clearEmailNotice: () => void;
  refreshSession: () => Promise<void>;
  setActiveProfileId: (id: string | null) => void;
  register: (email: string, nickname: string, password: string, locale: 'ru' | 'en') => Promise<boolean>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  createProfile: (payload: Parameters<typeof saasApi.createProfile>[0]) => Promise<AccountProfile | null>;
  updateProfile: (id: string, payload: Parameters<typeof saasApi.updateProfile>[1]) => Promise<void>;
  deleteProfile: (id: string) => Promise<void>;
  saveInstrumentSpec: (
    profileId: string,
    instrumentId: string,
    payload: { contractSize: string; pipSize: string; priceDecimals?: number | null },
  ) => Promise<void>;
  resetInstrumentSpec: (profileId: string, instrumentId: string) => Promise<void>;
  updateQuickCopyPrefs: (payload: {
    quickCopyEnabled?: boolean;
    quickCopyLotStep?: '0.01' | 'exact';
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function readStoredActiveProfileId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROFILE_KEY);
  } catch {
    return null;
  }
}

function writeStoredActiveProfileId(id: string | null): void {
  try {
    if (id) localStorage.setItem(ACTIVE_PROFILE_KEY, id);
    else localStorage.removeItem(ACTIVE_PROFILE_KEY);
  } catch {
    // ignore storage limits
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [profiles, setProfiles] = useState<AccountProfile[]>([]);
  const [activeProfileId, setActiveProfileIdState] = useState<string | null>(() =>
    readStoredActiveProfileId(),
  );
  const [loading, setLoading] = useState(true);
  const [billingConfigured, setBillingConfigured] = useState(false);
  const [paddleClientToken, setPaddleClientToken] = useState<string | null>(null);
  const [paddleEnvironment, setPaddleEnvironment] = useState<'sandbox' | 'production'>('production');
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [emailNotice, setEmailNotice] = useState<'verified' | 'verify_failed' | null>(null);
  const [resetTokenFromUrl, setResetTokenFromUrl] = useState<string | null>(null);

  const setActiveProfileId = useCallback((id: string | null) => {
    setActiveProfileIdState(id);
    writeStoredActiveProfileId(id);
  }, []);

  const syncProfilesList = useCallback(
    (nextProfiles: AccountProfile[]) => {
      setProfiles(nextProfiles);
      setActiveProfileIdState((prev) => {
        if (prev && nextProfiles.some((p) => p.id === prev)) return prev;
        const first = nextProfiles[0]?.id ?? null;
        writeStoredActiveProfileId(first);
        return first;
      });
    },
    [],
  );

  const refreshSession = useCallback(async () => {
    try {
      const res = await saasApi.getSession();
      setUser(res.user);
      setBillingConfigured(res.billingConfigured);
      setPaddleClientToken(res.paddleClientToken ?? null);
      setPaddleEnvironment(res.paddleEnvironment === 'sandbox' ? 'sandbox' : 'production');
      syncProfilesList(res.profiles);
    } catch {
      setUser(null);
      setProfiles([]);
    } finally {
      setLoading(false);
    }
  }, [syncProfilesList]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  // Handle ?verify_token=... or ?reset_token=... from transactional emails
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('verify_token');
    const resetToken = params.get('reset_token');

    if (verifyToken) {
      params.delete('verify_token');
      const cleaned = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState(null, '', cleaned);

      saasApi
        .verifyEmail(verifyToken)
        .then((res) => {
          if (res.user) setUser(res.user);
          setEmailNotice('verified');
        })
        .catch(() => {
          setEmailNotice('verify_failed');
        });
    } else if (resetToken) {
      params.delete('reset_token');
      const cleaned = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState(null, '', cleaned);
      setResetTokenFromUrl(resetToken);
    }
  }, []);

  const markSavedTransient = useCallback(() => {
    setSyncStatus('saved');
    window.setTimeout(() => {
      setSyncStatus((curr) => (curr === 'saved' ? 'idle' : curr));
    }, 1800);
  }, []);

  const register = useCallback(
    async (email: string, nickname: string, password: string, locale: 'ru' | 'en') => {
      const res = await saasApi.register({ email, nickname, password, locale });
      setUser(res.user);
      syncProfilesList(res.profiles);
      return res.verificationEmailSent;
    },
    [syncProfilesList],
  );

  const login = useCallback(
    async (email: string, password: string) => {
      const res = await saasApi.login({ email, password });
      setUser(res.user);
      syncProfilesList(res.profiles);
    },
    [syncProfilesList],
  );

  const logout = useCallback(async () => {
    await saasApi.logout();
    setUser(null);
    setProfiles([]);
    setActiveProfileId(null);
  }, [setActiveProfileId]);

  const createProfile = useCallback(
    async (payload: Parameters<typeof saasApi.createProfile>[0]) => {
      setSyncStatus('saving');
      try {
        const res = await saasApi.createProfile(payload);
        setProfiles(res.profiles);
        if (res.profile) {
          setActiveProfileId(res.profile.id);
        }
        markSavedTransient();
        return res.profile;
      } catch (err) {
        setSyncStatus('error');
        throw err;
      }
    },
    [setActiveProfileId, markSavedTransient],
  );

  const updateProfile = useCallback(
    async (id: string, payload: Parameters<typeof saasApi.updateProfile>[1]) => {
      setSyncStatus('saving');
      try {
        const res = await saasApi.updateProfile(id, payload);
        setProfiles(res.profiles);
        markSavedTransient();
      } catch (err) {
        setSyncStatus('error');
        throw err;
      }
    },
    [markSavedTransient],
  );

  const deleteProfile = useCallback(
    async (id: string) => {
      setSyncStatus('saving');
      try {
        const res = await saasApi.deleteProfile(id);
        syncProfilesList(res.profiles);
        markSavedTransient();
      } catch (err) {
        setSyncStatus('error');
        throw err;
      }
    },
    [syncProfilesList, markSavedTransient],
  );

  const saveInstrumentSpec = useCallback(
    async (
      profileId: string,
      instrumentId: string,
      payload: { contractSize: string; pipSize: string; priceDecimals?: number | null },
    ) => {
      setSyncStatus('saving');
      try {
        const res = await saasApi.upsertProfileSpec(profileId, instrumentId, payload);
        setProfiles(res.profiles);
        markSavedTransient();
      } catch (err) {
        setSyncStatus('error');
        throw err;
      }
    },
    [markSavedTransient],
  );

  const resetInstrumentSpec = useCallback(
    async (profileId: string, instrumentId: string) => {
      setSyncStatus('saving');
      try {
        const res = await saasApi.resetProfileSpec(profileId, instrumentId);
        setProfiles(res.profiles);
        markSavedTransient();
      } catch (err) {
        setSyncStatus('error');
        throw err;
      }
    },
    [markSavedTransient],
  );

  const updateQuickCopyPrefs = useCallback(
    async (payload: { quickCopyEnabled?: boolean; quickCopyLotStep?: '0.01' | 'exact' }) => {
      const res = await saasApi.updatePreferences(payload);
      setUser(res.user);
    },
    [],
  );

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === activeProfileId) ?? null,
    [profiles, activeProfileId],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isPro: Boolean(user?.isPro),
      loading,
      billingConfigured,
      paddleClientToken,
      paddleEnvironment,
      profiles,
      activeProfileId,
      activeProfile,
      syncStatus,
      emailNotice,
      resetTokenFromUrl,
      clearResetToken: () => setResetTokenFromUrl(null),
      clearEmailNotice: () => setEmailNotice(null),
      refreshSession,
      setActiveProfileId,
      register,
      login,
      logout,
      createProfile,
      updateProfile,
      deleteProfile,
      saveInstrumentSpec,
      resetInstrumentSpec,
      updateQuickCopyPrefs,
    }),
    [
      user,
      loading,
      billingConfigured,
      paddleClientToken,
      paddleEnvironment,
      profiles,
      activeProfileId,
      activeProfile,
      syncStatus,
      emailNotice,
      resetTokenFromUrl,
      refreshSession,
      setActiveProfileId,
      register,
      login,
      logout,
      createProfile,
      updateProfile,
      deleteProfile,
      saveInstrumentSpec,
      resetInstrumentSpec,
      updateQuickCopyPrefs,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
