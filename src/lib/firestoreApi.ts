import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AppNotification,
  CompletionRecord,
  LeaderboardEntry,
  LevelSubmission,
  ListLevel,
  NotificationKind,
  OpenVerification,
  RecordStatus,
  UserProfile,
} from '../types/models';
import {
  encodeDiscordHandleKey,
  sanitizePhotoUrl,
  validateBio,
  validateDiscordHandle,
  validateDisplayName,
  validateGdUsername,
  validatePlayerTitle,
  validateTitleColor,
  validateYoutubeUrl,
} from './validation';

function isValidHttpUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return false;
  try {
    const u = new URL(trimmed);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function makeNotifId(): string {
  return `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function addNotificationToBatch(
  batch: ReturnType<typeof writeBatch>,
  opts: {
    scope: 'global' | 'personal';
    recipientUid: string;
    kind: NotificationKind;
    title: string;
    body: string;
    adminUid: string;
  }
) {
  const title = opts.title.trim().slice(0, 120);
  const body = opts.body.trim().slice(0, 400);
  if (!title) return;
  const id = makeNotifId();
  batch.set(doc(db, 'notifications', id), {
    scope: opts.scope,
    recipientUid: opts.scope === 'global' ? 'all' : opts.recipientUid,
    kind: opts.kind,
    title,
    body,
    read: false,
    createdBy: opts.adminUid,
    createdAt: serverTimestamp(),
  });
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function isDiscordHandleTaken(
  normalizedHandle: string,
  excludeUid?: string
): Promise<boolean> {
  const key = encodeDiscordHandleKey(normalizedHandle);
  const path = `discord_handles/${key}`;
  try {
    const snap = await getDoc(doc(db, 'discord_handles', key));
    if (!snap.exists()) return false;
    const data = snap.data() as { uid?: string };
    if (excludeUid && data.uid === excludeUid) return false;
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface CreateLinkedProfileInput {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null | undefined;
  discordHandle: string;
  gdUsername: string;
}

export async function createLinkedProfile(
  input: CreateLinkedProfileInput
): Promise<UserProfile> {
  const handleCheck = validateDiscordHandle(input.discordHandle);
  if (!handleCheck.valid) {
    throw new Error(handleCheck.error || 'Некорректный Discord @username');
  }
  const nameCheck = validateDisplayName(input.displayName);
  if (!nameCheck.valid) {
    throw new Error(nameCheck.error || 'Некорректное имя');
  }
  const gdCheck = validateGdUsername(input.gdUsername);
  if (!gdCheck.valid) {
    throw new Error(gdCheck.error || 'Некорректный GD ник');
  }

  const normalizedHandle = handleCheck.normalized;
  const handleKey = encodeDiscordHandleKey(normalizedHandle);
  const taken = await isDiscordHandleTaken(normalizedHandle, input.uid);
  if (taken) {
    throw new Error(`Discord ${normalizedHandle} уже привязан к другому игроку`);
  }

  const safePhoto = sanitizePhotoUrl(input.photoURL);
  const batch = writeBatch(db);

  const userRef = doc(db, 'users', input.uid);
  const leaderboardRef = doc(db, 'leaderboard_public', input.uid);
  const handleRef = doc(db, 'discord_handles', handleKey);

  batch.set(handleRef, {
    uid: input.uid,
    discordHandle: normalizedHandle,
    createdAt: serverTimestamp(),
  });

  batch.set(userRef, {
    uid: input.uid,
    email: input.email,
    displayName: nameCheck.normalized,
    photoURL: safePhoto,
    discordHandle: normalizedHandle,
    discordHandleKey: handleKey,
    gdUsername: gdCheck.normalized,
    bio: '',
    youtubeUrl: '',
    points: 0,
    completionsCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(leaderboardRef, {
    uid: input.uid,
    displayName: nameCheck.normalized,
    photoURL: safePhoto,
    discordHandle: normalizedHandle,
    gdUsername: gdCheck.normalized,
    bio: '',
    youtubeUrl: '',
    points: 0,
    completionsCount: 0,
    isPublic: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission') || msg.includes('already exists')) {
      const stillTaken = await isDiscordHandleTaken(normalizedHandle, input.uid);
      if (stillTaken) {
        throw new Error(`Discord ${normalizedHandle} уже занят другим игроком`);
      }
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${input.uid}`);
  }

  const fresh = await getUserProfile(input.uid);
  if (!fresh) {
    throw new Error('Не удалось загрузить профиль после привязки');
  }
  return fresh;
}

export interface UpdateLinkedProfileInput {
  current: UserProfile;
  displayName: string;
  discordHandle: string;
  gdUsername: string;
  bio: string;
  youtubeUrl?: string;
  photoURL: string | null | undefined;
}

export async function updateLinkedProfile(
  input: UpdateLinkedProfileInput
): Promise<UserProfile> {
  const handleCheck = validateDiscordHandle(input.discordHandle);
  if (!handleCheck.valid) {
    throw new Error(handleCheck.error || 'Некорректный Discord @username');
  }
  const nameCheck = validateDisplayName(input.displayName);
  if (!nameCheck.valid) {
    throw new Error(nameCheck.error || 'Некорректное имя');
  }
  const gdCheck = validateGdUsername(input.gdUsername);
  if (!gdCheck.valid) {
    throw new Error(gdCheck.error || 'Некорректный GD ник');
  }
  const bioCheck = validateBio(input.bio);
  if (!bioCheck.valid) {
    throw new Error(bioCheck.error || 'Некорректное описание');
  }
  const ytCheck = validateYoutubeUrl(input.youtubeUrl ?? input.current.youtubeUrl ?? '');
  if (!ytCheck.valid) {
    throw new Error(ytCheck.error || 'Некорректная ссылка на YouTube');
  }

  const nextHandle = handleCheck.normalized;
  const nextHandleKey = encodeDiscordHandleKey(nextHandle);
  const handleChanged = nextHandleKey !== input.current.discordHandleKey;

  if (handleChanged) {
    const taken = await isDiscordHandleTaken(nextHandle, input.current.uid);
    if (taken) {
      throw new Error(`Discord ${nextHandle} уже привязан к другому игроку`);
    }
  }

  const safePhoto = sanitizePhotoUrl(input.photoURL ?? input.current.photoURL);
  const batch = writeBatch(db);

  const userRef = doc(db, 'users', input.current.uid);
  const leaderboardRef = doc(db, 'leaderboard_public', input.current.uid);

  if (handleChanged) {
    const oldHandleRef = doc(db, 'discord_handles', input.current.discordHandleKey);
    const newHandleRef = doc(db, 'discord_handles', nextHandleKey);
    batch.delete(oldHandleRef);
    batch.set(newHandleRef, {
      uid: input.current.uid,
      discordHandle: nextHandle,
      createdAt: serverTimestamp(),
    });
  }

  batch.update(userRef, {
    displayName: nameCheck.normalized,
    photoURL: safePhoto,
    discordHandle: nextHandle,
    discordHandleKey: nextHandleKey,
    gdUsername: gdCheck.normalized,
    bio: bioCheck.normalized,
    youtubeUrl: ytCheck.normalized,
    updatedAt: serverTimestamp(),
  });

  batch.update(leaderboardRef, {
    displayName: nameCheck.normalized,
    photoURL: safePhoto,
    discordHandle: nextHandle,
    gdUsername: gdCheck.normalized,
    bio: bioCheck.normalized,
    youtubeUrl: ytCheck.normalized,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    if (handleChanged) {
      const stillTaken = await isDiscordHandleTaken(nextHandle, input.current.uid);
      if (stillTaken) {
        throw new Error(`Discord ${nextHandle} уже занят другим игроком`);
      }
    }
    handleFirestoreError(error, OperationType.UPDATE, `users/${input.current.uid}`);
  }

  const fresh = await getUserProfile(input.current.uid);
  if (!fresh) {
    throw new Error('Не удалось обновить данные профиля');
  }
  return fresh;
}

export async function fetchLeaderboardEntries(): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard_public';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      limit(100)
    );
    const snapshot = await getDocs(q);
    const rows = snapshot.docs.map((d) => d.data() as LeaderboardEntry);
    rows.sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.completionsCount !== a.completionsCount) {
        return b.completionsCount - a.completionsCount;
      }
      const aTime = a.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
      const bTime = b.createdAt?.toMillis?.() ?? Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getLeaderboardEntryAdmin(
  uid: string
): Promise<LeaderboardEntry | null> {
  const path = `leaderboard_public/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'leaderboard_public', uid));
    if (!snap.exists()) return null;
    return snap.data() as LeaderboardEntry;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function setLeaderboardVisibilityAdmin(
  uid: string,
  isPublic: boolean
): Promise<boolean> {
  const cleanUid = uid.trim();
  if (!cleanUid || !/^[a-zA-Z0-9_\-]+$/.test(cleanUid)) {
    throw new Error('Некорректный ID профиля.');
  }
  const path = `leaderboard_public/${cleanUid}`;
  try {
    await updateDoc(doc(db, 'leaderboard_public', cleanUid), {
      isPublic,
      updatedAt: serverTimestamp(),
    });
    return isPublic;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchPublishedLevels(): Promise<ListLevel[]> {
  const path = 'levels';
  try {
    const q = query(
      collection(db, path),
      where('isPublished', '==', true),
      limit(200)
    );
    const snapshot = await getDocs(q);
    const rows = snapshot.docs.map((d) => {
      const data = d.data() as Partial<ListLevel>;
      return {
        id: d.id,
        position: data.position ?? 1,
        name: data.name ?? '',
        creator: data.creator ?? '',
        verifier: data.verifier ?? '',
        gdLevelId: data.gdLevelId ?? '',
        videoUrl: data.videoUrl ?? '',
        showcaseUrl: data.showcaseUrl ?? '',
        tier: data.tier ?? 'main',
        points: data.points ?? 0,
        lengthSeconds: data.lengthSeconds ?? 8,
        hasEndArt: Boolean(data.hasEndArt),
        endArtSafe: data.endArtSafe !== false,
        isPublished: Boolean(data.isPublished),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      } satisfies ListLevel;
    });
    rows.sort((a, b) => a.position - b.position);
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOpenVerifications(): Promise<OpenVerification[]> {
  const path = 'open_verifications';
  try {
    const q = query(
      collection(db, path),
      where('isOpen', '==', true),
      limit(100)
    );
    const snapshot = await getDocs(q);
    const rows = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OpenVerification, 'id'>),
    }));
    rows.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SaveOpenVerificationInput {
  name: string;
  gdLevelId: string;
  creator: string;
}

export async function saveOpenVerificationAdmin(
  input: SaveOpenVerificationInput,
  adminUid: string,
  existingId?: string
): Promise<string> {
  const name = input.name.trim();
  const gdLevelId = input.gdLevelId.trim();
  const creator = input.creator.trim();

  if (!name || name.length > 80) {
    throw new Error('Название: от 1 до 80 символов');
  }
  if (!/^[0-9]{1,20}$/.test(gdLevelId)) {
    throw new Error('ID уровня должен содержать только цифры (1–20)');
  }
  if (!creator || creator.length > 50) {
    throw new Error('Ник создателя: от 1 до 50 символов');
  }

  const docId = existingId || `ovr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `open_verifications/${docId}`;

  try {
    if (existingId) {
      await updateDoc(doc(db, 'open_verifications', existingId), {
        name,
        gdLevelId,
        creator,
        isOpen: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'open_verifications', docId), {
        name,
        gdLevelId,
        creator,
        isOpen: true,
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return docId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteOpenVerificationAdmin(id: string): Promise<void> {
  const path = `open_verifications/${id}`;
  try {
    await deleteDoc(doc(db, 'open_verifications', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function moveLevelToOpenVerAdmin(
  levelId: string,
  input: SaveOpenVerificationInput,
  adminUid: string
): Promise<string> {
  const name = input.name.trim();
  const gdLevelId = input.gdLevelId.trim();
  const creator = input.creator.trim();

  if (!name || name.length > 80) {
    throw new Error('Название: от 1 до 80 символов');
  }
  if (!/^[0-9]{1,20}$/.test(gdLevelId)) {
    throw new Error('ID уровня должен содержать только цифры (1–20)');
  }
  if (!creator || creator.length > 50) {
    throw new Error('Ник создателя: от 1 до 50 символов');
  }

  const openVerId = `ovr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'open_verifications', openVerId), {
    name,
    gdLevelId,
    creator,
    isOpen: true,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.delete(doc(db, 'levels', levelId));

  try {
    await batch.commit();
    return openVerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `open_verifications/${openVerId}`);
  }
}

export async function fetchAllLevelsAdmin(): Promise<ListLevel[]> {
  const path = 'levels';
  try {
    const q = query(collection(db, path), limit(200));
    const snapshot = await getDocs(q);
    const rows = snapshot.docs.map((d) => {
      const data = d.data() as Partial<ListLevel>;
      return {
        id: d.id,
        position: data.position ?? 1,
        name: data.name ?? '',
        creator: data.creator ?? '',
        verifier: data.verifier ?? '',
        gdLevelId: data.gdLevelId ?? '',
        videoUrl: data.videoUrl ?? '',
        showcaseUrl: data.showcaseUrl ?? '',
        tier: data.tier ?? 'main',
        points: data.points ?? 0,
        lengthSeconds: data.lengthSeconds ?? 8,
        hasEndArt: Boolean(data.hasEndArt),
        endArtSafe: data.endArtSafe !== false,
        isPublished: Boolean(data.isPublished),
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      } satisfies ListLevel;
    });
    rows.sort((a, b) => a.position - b.position);
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface SaveLevelInput {
  position: number;
  name: string;
  creator: string;
  verifier: string;
  gdLevelId: string;
  videoUrl: string;
  showcaseUrl: string;
  tier: 'main' | 'extended' | 'legacy';
  points: number;
  lengthSeconds: number;
  hasEndArt: boolean;
  endArtSafe: boolean;
  isPublished: boolean;
}

export async function saveLevelAdmin(
  input: SaveLevelInput,
  existingId?: string,
  approveSubmission?: { id: string; adminUid: string; submitterUid?: string },
  adminUid?: string
): Promise<string> {
  const name = input.name.trim();
  const creator = input.creator.trim();
  const verifier = input.verifier.trim();
  const gdLevelId = input.gdLevelId.trim();
  const videoUrl = input.videoUrl.trim();
  const showcaseUrl = input.showcaseUrl.trim();

  if (!name || name.length > 80) throw new Error('Название: от 1 до 80 символов');
  if (!creator || creator.length > 50) throw new Error('Создатель (Creator): от 1 до 50 символов');
  if (!verifier || verifier.length > 50) throw new Error('Кто прошёл (Verifier): от 1 до 50 символов');
  if (!/^[0-9]{1,20}$/.test(gdLevelId)) {
    throw new Error('GD Level ID должен содержать только цифры (1–20)');
  }
  if (videoUrl && !isValidHttpUrl(videoUrl)) {
    throw new Error('Ссылка на верификацию должна начинаться с http:// или https://');
  }
  if (showcaseUrl && !isValidHttpUrl(showcaseUrl)) {
    throw new Error('Ссылка на showcase должна начинаться с http:// или https://');
  }
  if (!Number.isFinite(input.position) || input.position < 1 || input.position > 5000) {
    throw new Error('Позиция должна быть от 1 до 5000');
  }
  if (!Number.isFinite(input.points) || input.points < 0 || input.points > 10000) {
    throw new Error('Очки должны быть от 0 до 10000');
  }
  if (!Number.isFinite(input.lengthSeconds) || input.lengthSeconds <= 0 || input.lengthSeconds > 600) {
    throw new Error('Укажите длину уровня в секундах (больше 0)');
  }
  if (input.lengthSeconds > 8 && !input.hasEndArt) {
    throw new Error('Правило 2: уровень длиннее 8 сек разрешён только с end art после 8-й секунды.');
  }
  if (input.hasEndArt && !input.endArtSafe) {
    throw new Error('Правило 3: подтвердите, что в end art нет убийства игрока.');
  }

  const levelId = existingId || `lvl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `levels/${levelId}`;

  const payload = {
    position: Math.round(input.position),
    name,
    creator,
    verifier,
    gdLevelId,
    videoUrl,
    showcaseUrl,
    tier: input.tier,
    points: Math.round(input.points * 100) / 100,
    lengthSeconds: Math.round(input.lengthSeconds * 10) / 10,
    hasEndArt: input.hasEndArt,
    endArtSafe: input.hasEndArt ? input.endArtSafe : true,
    isPublished: input.isPublished,
  };

  try {
    if (approveSubmission && !existingId) {
      const batch = writeBatch(db);
      batch.set(doc(db, 'levels', levelId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.update(doc(db, 'level_submissions', approveSubmission.id), {
        status: 'approved',
        reviewerNote: `Добавлен в лист на #${payload.position}`,
        reviewedBy: approveSubmission.adminUid,
        updatedAt: serverTimestamp(),
      });
      if (approveSubmission.submitterUid) {
        addNotificationToBatch(batch, {
          scope: 'personal',
          recipientUid: approveSubmission.submitterUid,
          kind: 'submission_approved',
          title: `Ваш уровень «${name}» добавлен в лист`,
          body: `Поставлен на позицию #${payload.position} · ${payload.points.toFixed(2)} pts.`,
          adminUid: approveSubmission.adminUid,
        });
      }
      if (payload.isPublished) {
        addNotificationToBatch(batch, {
          scope: 'global',
          recipientUid: 'all',
          kind: 'level_added',
          title: `Новый уровень: «${name}» (#${payload.position})`,
          body: `Creator: ${creator} · Verifier: ${verifier} · ID ${gdLevelId}`,
          adminUid: approveSubmission.adminUid,
        });
      }
      await batch.commit();
    } else if (existingId) {
      await updateDoc(doc(db, 'levels', existingId), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    } else {
      const batch = writeBatch(db);
      batch.set(doc(db, 'levels', levelId), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (payload.isPublished && adminUid) {
        addNotificationToBatch(batch, {
          scope: 'global',
          recipientUid: 'all',
          kind: 'level_added',
          title: `Новый уровень: «${name}» (#${payload.position})`,
          body: `Creator: ${creator} · Verifier: ${verifier} · ID ${gdLevelId}`,
          adminUid,
        });
      }
      await batch.commit();
    }
    return levelId;
  } catch (error) {
    handleFirestoreError(error, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteLevelAdmin(
  levelId: string,
  meta?: { name: string; gdLevelId: string; isPublished: boolean; adminUid: string }
): Promise<void> {
  const path = `levels/${levelId}`;
  try {
    if (meta && meta.isPublished) {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'levels', levelId));
      addNotificationToBatch(batch, {
        scope: 'global',
        recipientUid: 'all',
        kind: 'level_deleted',
        title: `Уровень «${meta.name}» удалён из листа`,
        body: `GD ID ${meta.gdLevelId}`,
        adminUid: meta.adminUid,
      });
      await batch.commit();
    } else {
      await deleteDoc(doc(db, 'levels', levelId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface SubmitRecordInput {
  profile: UserProfile;
  level: ListLevel;
  videoUrl: string;
  enjoyment: number;
  suggestedPosition: number;
  proofChecklistConfirmed: boolean;
  notes: string;
}

export async function submitCompletionRecord(
  input: SubmitRecordInput
): Promise<string> {
  const videoUrl = input.videoUrl.trim();
  const notes = input.notes.trim();

  if (!isValidHttpUrl(videoUrl)) {
    throw new Error('Укажите ссылку на видео-прохождение (https://...)');
  }
  if (!input.proofChecklistConfirmed) {
    throw new Error('Подтвердите, что на видео видны FPS, CPS, время и слышны клики.');
  }
  if (!Number.isFinite(input.enjoyment) || input.enjoyment < 1 || input.enjoyment > 10) {
    throw new Error('Оценка enjoyment должна быть от 1 до 10.');
  }
  if (
    !Number.isFinite(input.suggestedPosition) ||
    input.suggestedPosition < 1 ||
    input.suggestedPosition > 5000
  ) {
    throw new Error('Укажите примерную позицию от 1 до 5000.');
  }
  if (notes.length > 300) {
    throw new Error('Комментарий не должен превышать 300 символов');
  }

  const recordId = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `records/${recordId}`;

  try {
    await setDoc(doc(db, 'records', recordId), {
      uid: input.profile.uid,
      playerName: input.profile.displayName,
      discordHandle: input.profile.discordHandle,
      levelId: input.level.id,
      levelName: input.level.name,
      levelPoints: input.level.points,
      videoUrl,
      enjoyment: Math.round(input.enjoyment),
      suggestedPosition: Math.round(input.suggestedPosition),
      proofChecklistConfirmed: true,
      notes,
      status: 'pending',
      reviewerNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return recordId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyRecords(uid: string): Promise<CompletionRecord[]> {
  const path = 'records';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(50));
    const snapshot = await getDocs(q);
    const rows = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CompletionRecord, 'id'>),
    }));
    rows.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllRecordsAdmin(): Promise<CompletionRecord[]> {
  const path = 'records';
  try {
    const q = query(collection(db, path), limit(100));
    const snapshot = await getDocs(q);
    const rows = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<CompletionRecord, 'id'>),
    }));
    rows.sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (b.status === 'pending' && a.status !== 'pending') return 1;
      return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
    });
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface ReviewRecordInput {
  record: CompletionRecord;
  decision: Extract<RecordStatus, 'approved' | 'rejected'>;
  reviewerNote: string;
  adminUid: string;
}

export async function reviewRecordAdmin(input: ReviewRecordInput): Promise<void> {
  const { record, decision, adminUid } = input;
  const note = input.reviewerNote.trim().slice(0, 300);

  if (record.status === decision) {
    return;
  }

  const batch = writeBatch(db);
  const recordRef = doc(db, 'records', record.id);

  batch.update(recordRef, {
    status: decision,
    reviewerNote: note,
    reviewedBy: adminUid,
    updatedAt: serverTimestamp(),
  });

  addNotificationToBatch(batch, {
    scope: 'personal',
    recipientUid: record.uid,
    kind: decision === 'approved' ? 'record_approved' : 'record_rejected',
    title:
      decision === 'approved'
        ? `Рекорд на «${record.levelName}» принят`
        : `Рекорд на «${record.levelName}» отклонён`,
    body:
      decision === 'approved'
        ? `Начислено +${record.levelPoints.toFixed(2)} pts${note ? ` · ${note}` : ''}`
        : note || 'Проверьте требования к видео (FPS, CPS, клики, время).',
    adminUid,
  });

  let deltaPoints = 0;
  let deltaCount = 0;
  if (record.status !== 'approved' && decision === 'approved') {
    deltaPoints = record.levelPoints;
    deltaCount = 1;
  } else if (record.status === 'approved' && decision === 'rejected') {
    deltaPoints = -record.levelPoints;
    deltaCount = -1;
  }

  if (deltaPoints !== 0 || deltaCount !== 0) {
    const userRef = doc(db, 'users', record.uid);
    const lbRef = doc(db, 'leaderboard_public', record.uid);
    try {
      const [userSnap, lbSnap] = await Promise.all([getDoc(userRef), getDoc(lbRef)]);
      if (userSnap.exists()) {
        const u = userSnap.data() as UserProfile;
        const nextPoints = Math.max(0, Math.round((u.points + deltaPoints) * 100) / 100);
        const nextCount = Math.max(0, u.completionsCount + deltaCount);
        batch.update(userRef, {
          points: nextPoints,
          completionsCount: nextCount,
          updatedAt: serverTimestamp(),
        });
      }
      if (lbSnap.exists()) {
        const l = lbSnap.data() as LeaderboardEntry;
        const nextPoints = Math.max(0, Math.round((l.points + deltaPoints) * 100) / 100);
        const nextCount = Math.max(0, l.completionsCount + deltaCount);
        batch.update(lbRef, {
          points: nextPoints,
          completionsCount: nextCount,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${record.uid}`);
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `records/${record.id}`);
  }
}

export async function deleteRecordAdmin(recordId: string): Promise<void> {
  const path = `records/${recordId}`;
  try {
    await deleteDoc(doc(db, 'records', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Level Submissions (Submit Level Queue) ----------
export interface SubmitLevelInput {
  profile: UserProfile;
  category?: 'main' | 'open_ver';
  name: string;
  creator: string;
  verifier?: string;
  gdLevelId: string;
  suggestedPosition?: number;
  showcaseUrl?: string;
  verificationUrl?: string;
  lengthSeconds?: number;
  hasEndArt?: boolean;
  endArtSafe?: boolean;
}

export async function submitLevelForReview(
  input: SubmitLevelInput
): Promise<string> {
  const category: 'main' | 'open_ver' =
    input.category === 'open_ver' ? 'open_ver' : 'main';
  const name = input.name.trim();
  const creator = input.creator.trim();
  const verifier = category === 'open_ver' ? '' : (input.verifier ?? '').trim();
  const gdLevelId = input.gdLevelId.trim();
  const showcaseUrl = category === 'open_ver' ? '' : (input.showcaseUrl ?? '').trim();
  const verificationUrl =
    category === 'open_ver' ? '' : (input.verificationUrl ?? '').trim();
  const suggestedPosition =
    category === 'open_ver' ? 1 : Number(input.suggestedPosition ?? 1);
  const lengthSeconds =
    category === 'open_ver' ? 1 : Number(input.lengthSeconds ?? 0);
  const hasEndArt = category === 'open_ver' ? false : Boolean(input.hasEndArt);
  const endArtSafe =
    category === 'open_ver' ? true : hasEndArt ? Boolean(input.endArtSafe) : true;

  if (!name || name.length > 80) throw new Error('Название: от 1 до 80 символов');
  if (!creator || creator.length > 50) throw new Error('Укажите создателя (Creator)');
  if (!/^[0-9]{1,20}$/.test(gdLevelId)) {
    throw new Error('ID уровня должен содержать только цифры (1–20)');
  }

  if (category === 'main') {
    if (!verifier || verifier.length > 50) throw new Error('Укажите кто прошёл (Verifier)');
    if (
      !Number.isFinite(suggestedPosition) ||
      suggestedPosition < 1 ||
      suggestedPosition > 5000
    ) {
      throw new Error('Укажите примерную позицию от 1 до 5000');
    }
    if (showcaseUrl && !isValidHttpUrl(showcaseUrl)) {
      throw new Error('Ссылка на showcase должна начинаться с http:// или https://');
    }
    if (!isValidHttpUrl(verificationUrl)) {
      throw new Error('Укажите ссылку на верификацию (https://...)');
    }
    if (!Number.isFinite(lengthSeconds) || lengthSeconds <= 0 || lengthSeconds > 600) {
      throw new Error('Укажите длину уровня в секундах (больше 0)');
    }
    if (lengthSeconds > 8 && !hasEndArt) {
      throw new Error('Правило 2: уровень длиннее 8 сек разрешён только с end art после 8-й секунды.');
    }
    if (hasEndArt && !endArtSafe) {
      throw new Error('Правило 3: подтвердите, что в end art нет убийства игрока.');
    }
  }

  const submissionId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `level_submissions/${submissionId}`;

  try {
    await setDoc(doc(db, 'level_submissions', submissionId), {
      uid: input.profile.uid,
      submitterName: input.profile.displayName,
      discordHandle: input.profile.discordHandle,
      category,
      name,
      creator,
      verifier,
      gdLevelId,
      suggestedPosition: Math.round(suggestedPosition),
      showcaseUrl,
      verificationUrl,
      lengthSeconds: Math.round(lengthSeconds * 10) / 10,
      hasEndArt,
      endArtSafe,
      status: 'pending',
      reviewerNote: '',
      reviewedBy: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return submissionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAllLevelSubmissionsAdmin(): Promise<LevelSubmission[]> {
  const path = 'level_submissions';
  try {
    const q = query(collection(db, path), limit(100));
    const snapshot = await getDocs(q);
    const rows = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LevelSubmission, 'id'>),
    }));
    rows.sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (b.status === 'pending' && a.status !== 'pending') return 1;
      return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
    });
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMyLevelSubmissions(uid: string): Promise<LevelSubmission[]> {
  const path = 'level_submissions';
  try {
    const q = query(collection(db, path), where('uid', '==', uid), limit(50));
    const snapshot = await getDocs(q);
    const rows = snapshot.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LevelSubmission, 'id'>),
    }));
    rows.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
    return rows;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function rejectLevelSubmissionAdmin(
  submissionId: string,
  reviewerNote: string,
  adminUid: string,
  meta?: { uid: string; name: string }
): Promise<void> {
  const path = `level_submissions/${submissionId}`;
  const cleanNote = reviewerNote.trim().slice(0, 300);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'level_submissions', submissionId), {
      status: 'rejected',
      reviewerNote: cleanNote,
      reviewedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
    if (meta) {
      addNotificationToBatch(batch, {
        scope: 'personal',
        recipientUid: meta.uid,
        kind: 'submission_rejected',
        title: `Заявка на уровень «${meta.name}» отклонена`,
        body: cleanNote || 'Уровень не прошёл модерацию.',
        adminUid,
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function approveOpenVerSubmissionAdmin(
  sub: LevelSubmission,
  reviewerNote: string,
  adminUid: string
): Promise<string> {
  const name = sub.name.trim();
  const gdLevelId = sub.gdLevelId.trim();
  const creator = sub.creator.trim();
  const cleanNote = reviewerNote.trim().slice(0, 300) || 'Добавлен в Open Ver';

  if (!name || name.length > 80) throw new Error('Название: от 1 до 80 символов');
  if (!/^[0-9]{1,20}$/.test(gdLevelId)) {
    throw new Error('ID уровня должен содержать только цифры (1–20)');
  }
  if (!creator || creator.length > 50) {
    throw new Error('Ник создателя: от 1 до 50 символов');
  }

  const openVerId = `ovr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const batch = writeBatch(db);
  batch.set(doc(db, 'open_verifications', openVerId), {
    name,
    gdLevelId,
    creator,
    isOpen: true,
    createdBy: adminUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'level_submissions', sub.id), {
    status: 'approved',
    reviewerNote: cleanNote,
    reviewedBy: adminUid,
    updatedAt: serverTimestamp(),
  });
  addNotificationToBatch(batch, {
    scope: 'personal',
    recipientUid: sub.uid,
    kind: 'submission_approved',
    title: `Ваш уровень «${name}» добавлен в Open Ver`,
    body: `Creator: ${creator} · ID ${gdLevelId}`,
    adminUid,
  });

  try {
    await batch.commit();
    return openVerId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `open_verifications/${openVerId}`);
  }
}

export async function deleteLevelSubmissionAdmin(
  submissionId: string,
  meta?: { uid: string; name: string; adminUid: string }
): Promise<void> {
  const path = `level_submissions/${submissionId}`;
  try {
    if (meta) {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'level_submissions', submissionId));
      addNotificationToBatch(batch, {
        scope: 'personal',
        recipientUid: meta.uid,
        kind: 'submission_deleted',
        title: `Ваша заявка на «${meta.name}» удалена`,
        body: 'Заявка была удалена модератором.',
        adminUid: meta.adminUid,
      });
      await batch.commit();
    } else {
      await deleteDoc(doc(db, 'level_submissions', submissionId));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Notifications & Announcements ----------
function mapNotifications(
  snapshot: Awaited<ReturnType<typeof getDocs>>
): AppNotification[] {
  const rows = snapshot.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<AppNotification, 'id'>),
  }));
  rows.sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  return rows;
}

export async function fetchGlobalAnnouncements(): Promise<AppNotification[]> {
  const path = 'notifications';
  try {
    const q = query(
      collection(db, path),
      where('scope', '==', 'global'),
      limit(30)
    );
    const snapshot = await getDocs(q);
    return mapNotifications(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchPersonalNotifications(uid: string): Promise<AppNotification[]> {
  const path = 'notifications';
  try {
    const q = query(
      collection(db, path),
      where('recipientUid', '==', uid),
      limit(30)
    );
    const snapshot = await getDocs(q);
    return mapNotifications(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllNotificationsAdmin(): Promise<AppNotification[]> {
  const path = 'notifications';
  try {
    const q = query(collection(db, path), limit(60));
    const snapshot = await getDocs(q);
    return mapNotifications(snapshot);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createGlobalAnnouncementAdmin(
  adminUid: string,
  title: string,
  body: string
): Promise<string> {
  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  if (!cleanTitle || cleanTitle.length > 120) {
    throw new Error('Заголовок анонса: от 1 до 120 символов');
  }
  if (cleanBody.length > 400) {
    throw new Error('Текст анонса не должен превышать 400 символов');
  }
  const id = makeNotifId();
  const path = `notifications/${id}`;
  try {
    await setDoc(doc(db, 'notifications', id), {
      scope: 'global',
      recipientUid: 'all',
      kind: 'announcement',
      title: cleanTitle,
      body: cleanBody,
      read: false,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markPersonalNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markMultiplePersonalNotificationsRead(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const batch = writeBatch(db);
  for (const id of ids.slice(0, 40)) {
    batch.update(doc(db, 'notifications', id), { read: true });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function deleteNotificationAdmin(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await deleteDoc(doc(db, 'notifications', notificationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface UpdatePlayerTitleInput {
  uid: string;
  title: string;
  titleColor: string;
}

export async function updatePlayerTitleAdmin(
  input: UpdatePlayerTitleInput
): Promise<{ title: string; titleColor: string }> {
  const uid = input.uid.trim();
  if (!uid || !/^[a-zA-Z0-9_\-]+$/.test(uid)) {
    throw new Error('Некорректный ID игрока.');
  }

  const titleCheck = validatePlayerTitle(input.title);
  if (!titleCheck.valid) {
    throw new Error(titleCheck.error || 'Некорректный титул.');
  }

  const colorCheck = validateTitleColor(input.titleColor);
  if (!colorCheck.valid) {
    throw new Error(colorCheck.error || 'Некорректный цвет титула.');
  }

  const nextTitle = titleCheck.normalized;
  const nextColor = nextTitle ? colorCheck.normalized || '#f5f5f5' : '';

  const userRef = doc(db, 'users', uid);
  const lbRef = doc(db, 'leaderboard_public', uid);

  let userExists = false;
  let lbExists = false;
  try {
    const [userSnap, lbSnap] = await Promise.all([getDoc(userRef), getDoc(lbRef)]);
    userExists = userSnap.exists();
    lbExists = lbSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }

  if (!userExists && !lbExists) {
    throw new Error('Профиль игрока не найден.');
  }

  const batch = writeBatch(db);
  if (userExists) {
    batch.update(userRef, {
      title: nextTitle,
      titleColor: nextColor,
      updatedAt: serverTimestamp(),
    });
  }
  if (lbExists) {
    batch.update(lbRef, {
      title: nextTitle,
      titleColor: nextColor,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leaderboard_public/${uid}`);
  }

  return { title: nextTitle, titleColor: nextColor };
}

