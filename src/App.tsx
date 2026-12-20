import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithCustomToken,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { AdminPanel } from './components/AdminPanel';
import { DiscordGateModal } from './components/DiscordGateModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { ListPanel } from './components/ListPanel';
import { OpenVerPanel } from './components/OpenVerPanel';
import { ProfilePanel } from './components/ProfilePanel';
import { SubmitLevelModal } from './components/SubmitLevelModal';
import { SubmitRecordModal } from './components/SubmitRecordModal';
import { TopNav } from './components/TopNav';
import { checkIsAdminInDb, isVerifiedAdmin } from './lib/admin';
import { auth, googleProvider } from './lib/firebase';
import { LanguageProvider, useI18n } from './lib/i18n';
import { isTrustedOAuthOrigin } from './lib/oauthOrigin';
import {
  createLinkedProfile,
  deleteNotificationAdmin,
  fetchGlobalAnnouncements,
  fetchLeaderboardEntries,
  fetchMyLevelSubmissions,
  fetchMyRecords,
  fetchOpenVerifications,
  fetchPersonalNotifications,
  fetchPublishedLevels,
  getUserProfile,
  markMultiplePersonalNotificationsRead,
  markPersonalNotificationRead,
} from './lib/firestoreApi';
import type {
  AppNotification,
  CompletionRecord,
  LeaderboardEntry,
  LevelSubmission,
  ListLevel,
  OpenVerification,
  PanelTab,
  UserProfile,
} from './types/models';

const READ_GLOBAL_STORAGE_KEY = 'monolith_read_announcements_v1';

interface DiscordSessionUser {
  discordId: string;
  username: string;
  discordHandle: string;
  displayName: string;
  photoURL: string;
  email: string;
  emailVerified: boolean;
}

function loadReadGlobalIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(READ_GLOBAL_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function saveReadGlobalIds(ids: Set<string>) {
  try {
    const list = Array.from(ids).slice(-200);
    window.localStorage.setItem(READ_GLOBAL_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

function MonolithApp() {
  const { isRu } = useI18n();
  const [activeTab, setActiveTab] = useState<PanelTab>('list');

  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [tokenClaims, setTokenClaims] = useState<Record<string, unknown> | null>(null);
  const [discordUser, setDiscordUser] = useState<DiscordSessionUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [gateDismissedForSession, setGateDismissedForSession] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const autoLinkAttemptedRef = useRef<Set<string>>(new Set());

  const [levels, setLevels] = useState<ListLevel[]>([]);
  const [levelsLoading, setLevelsLoading] = useState(true);
  const [levelsError, setLevelsError] = useState<string | null>(null);

  const [openVerifications, setOpenVerifications] = useState<OpenVerification[]>([]);
  const [openVerLoading, setOpenVerLoading] = useState(true);
  const [openVerError, setOpenVerError] = useState<string | null>(null);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  const [myRecords, setMyRecords] = useState<CompletionRecord[]>([]);
  const [mySubmissions, setMySubmissions] = useState<LevelSubmission[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [readGlobalIds, setReadGlobalIds] = useState<Set<string>>(() => loadReadGlobalIds());
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitLevelModalOpen, setSubmitLevelModalOpen] = useState(false);
  const [submitLevelCategory, setSubmitLevelCategory] = useState<'main' | 'open_ver'>('main');
  const [submitLevelId, setSubmitLevelId] = useState<string | undefined>(undefined);
  const [isDbAdmin, setIsDbAdmin] = useState(false);
  const [adminChecked, setAdminChecked] = useState(false);

  const isAdmin = useMemo(
    () => isVerifiedAdmin(authUser, tokenClaims) || isDbAdmin,
    [authUser, tokenClaims, isDbAdmin]
  );

  const isTokenVerified = useCallback(
    (user: User, claims: Record<string, unknown> | null) =>
      user.emailVerified || claims?.['email_verified'] === true,
    []
  );

  const stopPopupPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const loadLevels = useCallback(async () => {
    setLevelsLoading(true);
    setLevelsError(null);
    try {
      const data = await fetchPublishedLevels();
      setLevels(data);
    } catch {
      setLevelsError(
        isRu
          ? 'Не удалось загрузить лист челленджей. Попробуйте обновить страницу.'
          : 'Failed to load challenge list. Try refreshing the page.'
      );
    } finally {
      setLevelsLoading(false);
    }
  }, [isRu]);

  const loadOpenVerifications = useCallback(async () => {
    setOpenVerLoading(true);
    setOpenVerError(null);
    try {
      const data = await fetchOpenVerifications();
      setOpenVerifications(data);
    } catch {
      setOpenVerError(
        isRu
          ? 'Не удалось загрузить уровни на открытой верификации.'
          : 'Failed to load open verification levels.'
      );
    } finally {
      setOpenVerLoading(false);
    }
  }, [isRu]);

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const data = await fetchLeaderboardEntries();
      setLeaderboard(data);
    } catch {
      setLeaderboardError(
        isRu
          ? 'Не удалось загрузить лидерборд игроков.'
          : 'Failed to load player leaderboard.'
      );
    } finally {
      setLeaderboardLoading(false);
    }
  }, [isRu]);

  const loadMyRecords = useCallback(async (uid: string) => {
    try {
      const data = await fetchMyRecords(uid);
      setMyRecords(data);
    } catch {
      setMyRecords([]);
    }
  }, []);

  const loadMySubmissions = useCallback(async (uid: string) => {
    try {
      const data = await fetchMyLevelSubmissions(uid);
      setMySubmissions(data);
    } catch {
      setMySubmissions([]);
    }
  }, []);

  const loadNotifications = useCallback(async (uid?: string | null, verified?: boolean) => {
    setNotificationsLoading(true);
    try {
      const [globalItems, personalItems] = await Promise.all([
        fetchGlobalAnnouncements().catch(() => [] as AppNotification[]),
        uid && verified
          ? fetchPersonalNotifications(uid).catch(() => [] as AppNotification[])
          : Promise.resolve([] as AppNotification[]),
      ]);
      const mergedMap = new Map<string, AppNotification>();
      for (const item of globalItems) mergedMap.set(item.id, item);
      for (const item of personalItems) mergedMap.set(item.id, item);
      const merged = Array.from(mergedMap.values()).sort(
        (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
      );
      setNotifications(merged);
    } finally {
      setNotificationsLoading(false);
    }
  }, []);

  const autoLinkDiscordProfile = useCallback(
    async (user: User, dUser: DiscordSessionUser): Promise<UserProfile | null> => {
      if (autoLinkAttemptedRef.current.has(user.uid)) return null;
      autoLinkAttemptedRef.current.add(user.uid);
      try {
        const created = await createLinkedProfile({
          uid: user.uid,
          email: dUser.email,
          displayName: dUser.displayName,
          photoURL: dUser.photoURL,
          discordHandle: dUser.discordHandle,
          gdUsername: '',
        });
        void loadLeaderboard();
        void loadMyRecords(created.uid);
        void loadMySubmissions(created.uid);
        return created;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        setAuthError(
          msg ||
            (isRu
              ? `Не удалось автоматически привязать ${dUser.discordHandle}. Подтвердите ник вручную.`
              : `Could not auto-link ${dUser.discordHandle}. Please confirm your handle manually.`)
        );
        return null;
      }
    },
    [isRu, loadLeaderboard, loadMyRecords, loadMySubmissions]
  );

  const completeDiscordBridge = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const statusRes = await fetch('/api/auth/status', { credentials: 'include' });
      if (!statusRes.ok) {
        throw new Error(
          isRu ? 'Не удалось проверить сессию Discord.' : 'Failed to verify Discord session.'
        );
      }
      const statusData = (await statusRes.json()) as {
        connected: boolean;
        user: DiscordSessionUser | null;
      };
      if (!statusData.connected || !statusData.user) {
        throw new Error(
          isRu
            ? 'Сессия Discord не найдена. Разрешите cookies для этого сайта и попробуйте снова.'
            : 'Discord session not found. Please allow cookies for this site and try again.'
        );
      }
      setDiscordUser(statusData.user);

      const tokenRes = await fetch('/api/auth/firebase-token', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      });
      const tokenData = (await tokenRes.json()) as {
        customToken?: string | null;
        needsFirebaseAdminConfig?: boolean;
        error?: string;
      };
      if (!tokenRes.ok || !tokenData.customToken) {
        if (tokenData.needsFirebaseAdminConfig) {
          setAuthError(
            isRu
              ? `Discord подключён (${statusData.user.discordHandle}), но переменная FIREBASE_SERVICE_ACCOUNT_JSON не настроена или повреждена.`
              : `Discord connected (${statusData.user.discordHandle}), but FIREBASE_SERVICE_ACCOUNT_JSON is missing or invalid.`
          );
          return;
        }
        throw new Error(
          tokenData.error ||
            (isRu ? 'Не удалось завершить вход через Discord.' : 'Failed to complete Discord sign-in.')
        );
      }

      const credential = await signInWithCustomToken(auth, tokenData.customToken);
      const existing = await getUserProfile(credential.user.uid);
      if (existing) {
        setProfile(existing);
        setGateDismissedForSession(false);
        void loadMyRecords(credential.user.uid);
        void loadMySubmissions(credential.user.uid);
      } else {
        const linked = await autoLinkDiscordProfile(credential.user, statusData.user);
        if (linked) {
          setProfile(linked);
          setGateDismissedForSession(false);
        }
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Ошибка при авторизации через Discord.'
            : 'Discord authorization error.'
      );
    } finally {
      setSigningIn(false);
    }
  }, [isRu, autoLinkDiscordProfile, loadMyRecords, loadMySubmissions]);

  useEffect(() => {
    void loadLevels();
    void loadOpenVerifications();
    void loadLeaderboard();
    void loadNotifications(null, false);
  }, [loadLevels, loadOpenVerifications, loadLeaderboard, loadNotifications]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPopupPolling();
        popupRef.current = null;
        void completeDiscordBridge();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPopupPolling();
        popupRef.current = null;
        setSigningIn(false);
        setAuthError(
          typeof event.data.error === 'string' && event.data.error
            ? event.data.error
            : isRu
              ? 'Не удалось войти через Discord.'
              : 'Discord sign-in failed.'
        );
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPopupPolling();
    };
  }, [completeDiscordBridge, isRu, stopPopupPolling]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user) {
        setTokenClaims(null);
        setProfile(null);
        setMyRecords([]);
        setMySubmissions([]);
        setIsDbAdmin(false);
        setAdminChecked(true);
        setProfileLoaded(true);
        setGateDismissedForSession(false);
        setActiveTab((prev) => (prev === 'admin' ? 'list' : prev));
        void loadNotifications(null, false);
        setAuthReady(true);
        return;
      }

      setProfileLoaded(false);
      setAdminChecked(false);
      let claims: Record<string, unknown> | null = null;
      try {
        const result = await user.getIdTokenResult();
        claims = result.claims;
      } catch {
        claims = null;
      }
      setTokenClaims(claims);
      const verified = isTokenVerified(user, claims);

      void loadNotifications(user.uid, verified);
      try {
        const [fetched, dbAdmin] = await Promise.all([
          getUserProfile(user.uid),
          verified ? checkIsAdminInDb(user.uid) : Promise.resolve(false),
        ]);
        setIsDbAdmin(dbAdmin);
        if (fetched) {
          setProfile(fetched);
          void loadMyRecords(user.uid);
          void loadMySubmissions(user.uid);
        } else {
          const isDiscordUser =
            user.uid.startsWith('discord_') || claims?.['provider'] === 'discord';
          if (isDiscordUser && claims && typeof claims['discordHandle'] === 'string') {
            let resolvedDiscord = discordUser;
            if (!resolvedDiscord) {
              try {
                const st = await fetch('/api/auth/status', { credentials: 'include' });
                if (st.ok) {
                  const data = (await st.json()) as {
                    connected?: boolean;
                    user?: DiscordSessionUser | null;
                  };
                  if (data.connected && data.user) {
                    resolvedDiscord = data.user;
                    setDiscordUser(data.user);
                  }
                }
              } catch {
                // Ignore
              }
            }
            if (!resolvedDiscord) {
              const rawHandle = String(claims['discordHandle']).trim();
              const normalizedHandle = rawHandle.startsWith('@')
                ? rawHandle.toLowerCase()
                : `@${rawHandle.toLowerCase()}`;
              const emailFromClaim =
                typeof claims['email'] === 'string' && claims['email']
                  ? claims['email']
                  : user.email || '';
              if (emailFromClaim) {
                resolvedDiscord = {
                  discordId: user.uid.replace(/^discord_/, ''),
                  username: normalizedHandle.slice(1),
                  discordHandle: normalizedHandle,
                  displayName: user.displayName || normalizedHandle.slice(1),
                  photoURL: user.photoURL || '',
                  email: emailFromClaim,
                  emailVerified: true,
                };
              }
            }
            if (resolvedDiscord) {
              const created = await autoLinkDiscordProfile(user, resolvedDiscord);
              setProfile(created);
            } else {
              setProfile(null);
            }
          } else {
            setProfile(null);
            setGateDismissedForSession(false);
            setMyRecords([]);
            setMySubmissions([]);
          }
        }
      } catch {
        setProfile(null);
        setIsDbAdmin(false);
        setMyRecords([]);
        setMySubmissions([]);
      } finally {
        setAdminChecked(true);
        setProfileLoaded(true);
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [
    loadMyRecords,
    loadMySubmissions,
    loadNotifications,
    isTokenVerified,
    discordUser,
    autoLinkDiscordProfile,
  ]);

  useEffect(() => {
    if (activeTab === 'admin' && authReady && adminChecked && !isAdmin) {
      setActiveTab('list');
    }
  }, [activeTab, authReady, adminChecked, isAdmin]);

  const myRank = useMemo(() => {
    if (!authUser || !profile) return null;
    const idx = leaderboard.findIndex((item) => item.uid === authUser.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [leaderboard, authUser, profile]);

  const refreshAfterAdminChange = useCallback(() => {
    void loadLevels();
    void loadOpenVerifications();
    void loadLeaderboard();
    void loadNotifications(
      authUser?.uid ?? null,
      authUser ? isTokenVerified(authUser, tokenClaims) : false
    );
    if (authUser && profile) {
      void getUserProfile(authUser.uid).then((p) => {
        if (p) setProfile(p);
      });
      void loadMyRecords(authUser.uid);
      void loadMySubmissions(authUser.uid);
    }
  }, [
    loadLevels,
    loadOpenVerifications,
    loadLeaderboard,
    loadNotifications,
    loadMyRecords,
    loadMySubmissions,
    authUser,
    profile,
    isTokenVerified,
    tokenClaims,
  ]);

  const handleMarkNotificationRead = useCallback((item: AppNotification) => {
    if (item.scope === 'global') {
      setReadGlobalIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        saveReadGlobalIds(next);
        return next;
      });
      return;
    }
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, read: true } : n))
    );
    void markPersonalNotificationRead(item.id).catch(() => {
      // Keep UI responsive; will re-sync on next refresh
    });
  }, []);

  const handleMarkAllNotificationsRead = useCallback(() => {
    const globalUnread = notifications
      .filter((n) => n.scope === 'global' && !readGlobalIds.has(n.id))
      .map((n) => n.id);
    if (globalUnread.length > 0) {
      setReadGlobalIds((prev) => {
        const next = new Set(prev);
        for (const id of globalUnread) next.add(id);
        saveReadGlobalIds(next);
        return next;
      });
    }
    const personalUnread = notifications
      .filter((n) => n.scope === 'personal' && !n.read)
      .map((n) => n.id);
    if (personalUnread.length > 0) {
      setNotifications((prev) =>
        prev.map((n) => (n.scope === 'personal' ? { ...n, read: true } : n))
      );
      void markMultiplePersonalNotificationsRead(personalUnread).catch(() => {
        // Ignore transient failure
      });
    }
  }, [notifications, readGlobalIds]);

  const handleDeleteNotification = useCallback(async (id: string) => {
    try {
      await deleteNotificationAdmin(id);
      setNotifications((prev) => prev.filter((n) => n.id !== id));
    } catch {
      // AdminPanel displays explicit errors when managing announcements
    }
  }, []);

  const handleSignIn = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (code === 'auth/popup-blocked') {
        setAuthError(
          isRu
            ? 'Браузер заблокировал окно входа Google. Разрешите всплывающие окна и попробуйте снова.'
            : 'Browser blocked the Google sign-in popup. Allow popups and try again.'
        );
      } else if (code === 'auth/unauthorized-domain') {
        setAuthError(
          isRu
            ? `Домен ${window.location.hostname} не добавлен в Firebase Authentication → Authorized domains.`
            : `Domain ${window.location.hostname} is not listed in Firebase Authentication → Authorized domains.`
        );
      } else {
        setAuthError(
          isRu
            ? 'Не удалось войти через Google. Попробуйте ещё раз.'
            : 'Failed to sign in with Google. Please try again.'
        );
      }
    } finally {
      setSigningIn(false);
    }
  }, [isRu]);

  const handleSignInDiscord = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const response = await fetch('/api/auth/url', { credentials: 'include' });
      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          isRu
            ? 'Сервер входа через Discord недоступен на этом адресе. Используйте вход через Google или откройте сайт на Vercel.'
            : 'Discord login server is unavailable on this host. Use Google Sign-In or open the site on Vercel.'
        );
      }
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        const callbackUrl = `${window.location.origin}/auth/callback`;
        throw new Error(
          data.error ||
            (isRu
              ? `Discord OAuth не настроен. Добавьте Redirect URI: ${callbackUrl}`
              : `Discord OAuth is not configured. Add Redirect URI: ${callbackUrl}`)
        );
      }

      const popup = window.open(data.url, 'discord_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setSigningIn(false);
        setAuthError(
          isRu
            ? 'Браузер заблокировал окно входа Discord. Разрешите всплывающие окна и попробуйте снова.'
            : 'Browser blocked the Discord popup. Allow popups and try again.'
        );
        return;
      }

      popupRef.current = popup;
      stopPopupPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPopupPolling();
        popupRef.current = null;
        try {
          const statusRes = await fetch('/api/auth/status', { credentials: 'include' });
          if (statusRes.ok) {
            const st = (await statusRes.json()) as {
              connected?: boolean;
              user?: DiscordSessionUser | null;
            };
            if (st.connected && st.user) {
              await completeDiscordBridge();
              return;
            }
          }
        } catch {
          // Ignore transient status check errors
        }
        setSigningIn(false);
      }, 500);
    } catch (err) {
      setSigningIn(false);
      setAuthError(
        err instanceof Error
          ? err.message
          : isRu
            ? 'Не удалось запустить вход через Discord.'
            : 'Could not start Discord sign-in.'
      );
    }
  }, [isRu, stopPopupPolling, completeDiscordBridge]);

  const handleSignOut = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
      }).catch(() => {});
      await signOut(auth);
      setDiscordUser(null);
      setTokenClaims(null);
      setProfile(null);
      setMyRecords([]);
      setMySubmissions([]);
      autoLinkAttemptedRef.current.clear();
      setGateDismissedForSession(false);
      setActiveTab((prev) => (prev === 'admin' ? 'list' : prev));
    } catch {
      setAuthError(isRu ? 'Не удалось выйти из аккаунта.' : 'Failed to sign out.');
    }
  }, [isRu]);

  const isDiscordAuthUser = useMemo(
    () =>
      Boolean(
        authUser &&
          (authUser.uid.startsWith('discord_') || tokenClaims?.['provider'] === 'discord')
      ),
    [authUser, tokenClaims]
  );

  const discordFallbackHandle = useMemo(() => {
    if (discordUser?.discordHandle) return discordUser.discordHandle;
    if (typeof tokenClaims?.['discordHandle'] === 'string' && tokenClaims['discordHandle'].trim()) {
      const h = tokenClaims['discordHandle'].trim();
      return h.startsWith('@') ? h : `@${h}`;
    }
    return null;
  }, [discordUser, tokenClaims]);

  const handleSignInAction = useCallback(() => {
    if (!authUser) {
      setActiveTab('profile');
    } else if (!profile && !isDiscordAuthUser) {
      setGateDismissedForSession(false);
    } else {
      setActiveTab('profile');
    }
  }, [authUser, profile, isDiscordAuthUser]);

  const handleOpenSubmitRecord = useCallback((levelId?: string) => {
    setSubmitLevelId(levelId);
    setSubmitModalOpen(true);
  }, []);

  const handleProfileLinked = useCallback(
    (created: UserProfile) => {
      setProfile(created);
      setActiveTab('profile');
      void loadLeaderboard();
      void loadMyRecords(created.uid);
      void loadMySubmissions(created.uid);
    },
    [loadLeaderboard, loadMyRecords, loadMySubmissions]
  );

  const handleProfileUpdated = useCallback(
    (updated: UserProfile) => {
      setProfile(updated);
      void loadLeaderboard();
    },
    [loadLeaderboard]
  );

  const mustShowDiscordGate =
    authReady &&
    profileLoaded &&
    Boolean(authUser) &&
    !profile &&
    !isDiscordAuthUser &&
    !gateDismissedForSession;

  return (
    <div className="min-h-screen flex flex-col bg-transparent text-[#f5f5f5]">
      <TopNav
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        authUser={authUser}
        profile={profile}
        authReady={authReady}
        isAdmin={isAdmin}
        onSignIn={() => setActiveTab('profile')}
        signingIn={signingIn}
        notifications={notifications}
        readGlobalIds={readGlobalIds}
        notificationsLoading={notificationsLoading}
        onRefreshNotifications={() => {
          void loadNotifications(
            authUser?.uid ?? null,
            authUser ? isTokenVerified(authUser, tokenClaims) : false
          );
        }}
        onMarkNotificationRead={handleMarkNotificationRead}
        onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
        onDeleteNotification={handleDeleteNotification}
        isDiscordAuthUser={isDiscordAuthUser}
        discordFallbackHandle={discordFallbackHandle}
      />

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {authError && activeTab !== 'profile' && (
          <div
            role="alert"
            className="mb-6 border border-white/30 bg-[#121212] px-4 py-3 flex items-start justify-between gap-4 text-xs sm:text-sm text-[#f5f5f5]"
          >
            <p className="leading-relaxed break-words">{authError}</p>
            <button
              type="button"
              onClick={() => setAuthError(null)}
              className="text-neutral-400 hover:text-[#f5f5f5] transition-colors cursor-pointer shrink-0 text-xs font-mono"
              aria-label={isRu ? 'Закрыть сообщение об ошибке' : 'Dismiss error'}
            >
              {isRu ? 'Закрыть' : 'Close'}
            </button>
          </div>
        )}

        {activeTab === 'list' && (
          <ListPanel
            levels={levels}
            loading={levelsLoading}
            error={levelsError}
            onRetry={loadLevels}
            onGoToLeaderboard={() => setActiveTab('leaderboard')}
            onSignInAction={handleSignInAction}
            onSubmitRecord={handleOpenSubmitRecord}
            onSubmitLevel={() => {
              setSubmitLevelCategory('main');
              setSubmitLevelModalOpen(true);
            }}
            isSignedInAndLinked={Boolean(authUser && profile)}
          />
        )}

        {activeTab === 'open_ver' && (
          <OpenVerPanel
            items={openVerifications}
            loading={openVerLoading}
            error={openVerError}
            onRefresh={loadOpenVerifications}
            onGoToList={() => setActiveTab('list')}
            isAdmin={isAdmin}
            onOpenAdmin={() => setActiveTab('admin')}
            isSignedInAndLinked={Boolean(authUser && profile)}
            onSubmitOpenVer={() => {
              setSubmitLevelCategory('open_ver');
              setSubmitLevelModalOpen(true);
            }}
            onSignInAction={handleSignInAction}
          />
        )}

        {activeTab === 'leaderboard' && (
          <LeaderboardPanel
            entries={leaderboard}
            loading={leaderboardLoading}
            error={leaderboardError}
            onRefresh={loadLeaderboard}
            currentUid={authUser?.uid}
            onSignInAction={handleSignInAction}
            isSignedInAndLinked={Boolean(authUser && profile)}
          />
        )}

        {activeTab === 'profile' && (
          <ProfilePanel
            authUser={authUser}
            profile={profile}
            authReady={authReady && profileLoaded}
            rank={myRank}
            myRecords={myRecords}
            mySubmissions={mySubmissions}
            hasLevels={levels.length > 0}
            onSubmitRecord={() => handleOpenSubmitRecord()}
            onSubmitLevel={() => {
              setSubmitLevelCategory('main');
              setSubmitLevelModalOpen(true);
            }}
            onSignIn={handleSignIn}
            onSignInDiscord={handleSignInDiscord}
            signingIn={signingIn}
            authError={authError}
            onSignOut={handleSignOut}
            onProfileUpdated={handleProfileUpdated}
            onOpenGate={() => setGateDismissedForSession(false)}
            discordAvatarUrl={discordUser?.photoURL}
            isDiscordAuthUser={isDiscordAuthUser}
            discordFallbackHandle={discordFallbackHandle}
          />
        )}

        {activeTab === 'admin' && isAdmin && authUser && (
          <AdminPanel
            adminUid={authUser.uid}
            onDataChanged={refreshAfterAdminChange}
          />
        )}
      </main>

      <footer className="border-t border-white/10 mt-12">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <span>Monolith List · Geometry Dash Challenge List</span>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('list')}
              className="hover:text-[#f5f5f5] transition-colors cursor-pointer"
            >
              Main List
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('open_ver')}
              className="hover:text-[#f5f5f5] transition-colors cursor-pointer"
            >
              Open ver
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('leaderboard')}
              className="hover:text-[#f5f5f5] transition-colors cursor-pointer"
            >
              {isRu ? 'Лидерборд' : 'Leaderboard'}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('admin')}
                className="hover:text-[#f5f5f5] transition-colors cursor-pointer"
              >
                Admin
              </button>
            )}
          </div>
        </div>
      </footer>

      {mustShowDiscordGate && authUser && (
        <DiscordGateModal
          authUser={authUser}
          defaultEmail={
            discordUser?.email ||
            (typeof tokenClaims?.['email'] === 'string' ? tokenClaims['email'] : null)
          }
          defaultDisplayName={discordUser?.displayName}
          defaultPhotoURL={discordUser?.photoURL}
          defaultDiscordHandle={
            discordUser?.discordHandle ||
            (typeof tokenClaims?.['discordHandle'] === 'string'
              ? tokenClaims['discordHandle']
              : null)
          }
          onLinked={handleProfileLinked}
          onSignOut={handleSignOut}
        />
      )}

      {submitModalOpen && profile && levels.length > 0 && (
        <SubmitRecordModal
          profile={profile}
          levels={levels}
          initialLevelId={submitLevelId}
          onClose={() => setSubmitModalOpen(false)}
          onSubmitted={() => {
            if (authUser) {
              void loadMyRecords(authUser.uid);
            }
          }}
        />
      )}

      {submitLevelModalOpen && profile && (
        <SubmitLevelModal
          profile={profile}
          initialCategory={submitLevelCategory}
          onClose={() => setSubmitLevelModalOpen(false)}
          onSubmitted={() => {
            if (authUser) {
              void loadMySubmissions(authUser.uid);
            }
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <MonolithApp />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
