import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  AtSign,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  LogOut,
  RotateCcw,
  Upload,
  Youtube,
} from 'lucide-react';
import { updateLinkedProfile } from '../lib/firestoreApi';
import { useI18n } from '../lib/i18n';
import { DiscordIcon } from './DiscordIcon';
import { GoogleIcon } from './GoogleIcon';
import { PlayerTitleBadge } from './PlayerTitleBadge';
import {
  PHOTO_URL_MAX,
  YOUTUBE_URL_MAX,
  sanitizeYoutubeUrl,
  validateBio,
  validateDiscordHandle,
  validateDisplayName,
  validateGdUsername,
  validatePhotoUrl,
  validateYoutubeUrl,
} from '../lib/validation';
import type {
  CompletionRecord,
  LevelSubmission,
  RecordStatus,
  UserProfile,
} from '../types/models';

const PROFILE_CUBE_SRC = '/src/assets/images/gd_profile_cube_1797689375645.jpg';
const EMAIL_BLUR_STORAGE_KEY = 'monolith_blur_email_v1';

function loadEmailBlurred(): boolean {
  try {
    return window.localStorage.getItem(EMAIL_BLUR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

const RECORD_STATUS_LABEL: Record<RecordStatus, string> = {
  pending: 'На проверке',
  approved: 'Принято',
  rejected: 'Отклонено',
};

function compressImageToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Выберите файл изображения (PNG, JPG или WebP).'));
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      reject(new Error('Размер исходного файла не должен превышать 10 МБ.'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Не удалось загрузить изображение.'));
      img.onload = () => {
        const srcSize = Math.min(img.width, img.height);
        const sx = (img.width - srcSize) / 2;
        const sy = (img.height - srcSize) / 2;

        const attempts: { size: number; quality: number }[] = [
          { size: 160, quality: 0.8 },
          { size: 160, quality: 0.62 },
          { size: 128, quality: 0.65 },
          { size: 96, quality: 0.58 },
        ];

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Не удалось обработать изображение в браузере.'));
          return;
        }

        for (const attempt of attempts) {
          canvas.width = attempt.size;
          canvas.height = attempt.size;
          ctx.clearRect(0, 0, attempt.size, attempt.size);
          ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, attempt.size, attempt.size);
          const dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
          if (dataUrl.length <= PHOTO_URL_MAX) {
            resolve(dataUrl);
            return;
          }
        }
        reject(new Error('Не удалось сжать изображение до допустимого размера.'));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

interface ProfilePanelProps {
  authUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  rank: number | null;
  myRecords: CompletionRecord[];
  mySubmissions: LevelSubmission[];
  hasLevels: boolean;
  onSubmitRecord: () => void;
  onSubmitLevel: () => void;
  onSignIn: () => void;
  onSignInDiscord: () => void;
  signingIn: boolean;
  authError: string | null;
  onSignOut: () => void;
  onProfileUpdated: (profile: UserProfile) => void;
  onOpenGate: () => void;
  discordAvatarUrl?: string | null;
  isDiscordAuthUser?: boolean;
  discordFallbackHandle?: string | null;
}

export function ProfilePanel({
  authUser,
  profile,
  authReady,
  rank,
  myRecords,
  mySubmissions,
  hasLevels,
  onSubmitRecord,
  onSubmitLevel,
  onSignIn,
  onSignInDiscord,
  signingIn,
  authError,
  onSignOut,
  onProfileUpdated,
  onOpenGate,
  discordAvatarUrl,
  isDiscordAuthUser = false,
  discordFallbackHandle,
}: ProfilePanelProps) {
  const { isRu } = useI18n();
  const [displayName, setDisplayName] = useState('');
  const [discordHandle, setDiscordHandle] = useState('');
  const [gdUsername, setGdUsername] = useState('');
  const [youtubeUrl, setYoutubeUrl] = useState('');
  const [bio, setBio] = useState('');
  const [photoDraft, setPhotoDraft] = useState('');
  const [photoInputText, setPhotoInputText] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(
    null
  );
  const [copied, setCopied] = useState(false);
  const [copiedUid, setCopiedUid] = useState(false);
  const [avatarBroken, setAvatarBroken] = useState(false);
  const [emailBlurred, setEmailBlurred] = useState<boolean>(() => loadEmailBlurred());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  function toggleEmailBlur() {
    setEmailBlurred((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(EMAIL_BLUR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setDiscordHandle(profile.discordHandle);
      setGdUsername(profile.gdUsername);
      setYoutubeUrl(profile.youtubeUrl ?? '');
      setBio(profile.bio);
      setPhotoDraft(profile.photoURL || '');
      setPhotoInputText(
        profile.photoURL && !profile.photoURL.startsWith('data:image/')
          ? profile.photoURL
          : ''
      );
      setAvatarBroken(false);
    }
  }, [profile]);

  if (!authReady) {
    return (
      <section className="space-y-6 animate-panel-enter">
        <div className="h-64 border border-white/12 bg-[#0e0e0e] animate-pulse" />
      </section>
    );
  }

  // Signed-out view
  if (!authUser) {
    return (
      <section
        className="animate-panel-enter"
        aria-label={isRu ? 'Вход в профиль' : 'Profile sign in'}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 border border-white/12 bg-[#0c0c0c] items-stretch overflow-hidden">
          <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-[420px] border-b lg:border-b-0 lg:border-r border-white/12 bg-[#111111]">
            <img
              src={PROFILE_CUBE_SRC}
              alt={isRu ? 'Минималистичный чёрно-белый куб на сетке' : 'Minimalist monochrome cube on a grid'}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover grayscale contrast-115"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#090909]/80 via-transparent to-transparent"
              aria-hidden="true"
            />
          </div>

          <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-center space-y-8">
            <div className="space-y-3">
              <p className="text-xs font-mono text-neutral-400">
                {isRu ? 'Профиль игрока' : 'Player profile'}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#f5f5f5] [text-wrap:balance]">
                {isRu ? 'Вход в профиль' : 'Sign in'}
              </h1>
              <p className="text-sm sm:text-[15px] text-neutral-300 leading-relaxed max-w-lg">
                {isRu ? (
                  <>
                    Войдите через <span className="text-[#f5f5f5] font-medium">Discord</span>{' '}
                    (автопривязка <span className="font-mono text-[#f5f5f5]">@username</span> и
                    аватара) или через <span className="text-[#f5f5f5] font-medium">Google</span>{' '}
                    с ручной привязкой Discord.
                  </>
                ) : (
                  <>
                    Sign in with <span className="text-[#f5f5f5] font-medium">Discord</span>{' '}
                    (auto-links your <span className="font-mono text-[#f5f5f5]">@username</span>{' '}
                    and avatar) or with <span className="text-[#f5f5f5] font-medium">Google</span>{' '}
                    and link your Discord handle.
                  </>
                )}
              </p>
            </div>

            <div className="space-y-4 pt-1">
              <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
                <button
                  type="button"
                  onClick={onSignInDiscord}
                  disabled={signingIn}
                  className="h-12 px-7 text-sm font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-3 whitespace-nowrap"
                >
                  <DiscordIcon className="w-4 h-4" />
                  <span>
                    {signingIn
                      ? isRu ? 'Вход...' : 'Signing in...'
                      : isRu ? 'Войти через Discord' : 'Continue with Discord'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="h-12 px-7 text-sm font-medium border border-white/25 bg-[#090909] text-[#f5f5f5] hover:border-white hover:bg-white/[0.06] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-3 whitespace-nowrap"
                >
                  <GoogleIcon className="w-4 h-4" />
                  <span>
                    {isRu ? 'Войти через Google' : 'Continue with Google'}
                  </span>
                </button>
              </div>

              {authError && (
                <p
                  role="alert"
                  className="text-xs text-[#f5f5f5] border border-white/30 bg-white/5 p-3 max-w-md whitespace-pre-line break-words"
                >
                  {authError}
                </p>
              )}
            </div>

            <div className="border-t border-white/10 pt-5 flex flex-wrap gap-x-6 gap-y-2 text-xs text-neutral-400">
              <span>{isRu ? '01. Discord или Google' : '01. Discord or Google'}</span>
              <span>{isRu ? '02. Привязка @username' : '02. Link @username'}</span>
              <span>{isRu ? '03. Появление в лидерборде' : '03. Join the leaderboard'}</span>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Signed-in via Discord while profile finishes syncing (no "Link Discord" banner)
  if (!profile && isDiscordAuthUser) {
    return (
      <section className="animate-panel-enter">
        <div className="max-w-xl mx-auto border border-white/20 bg-[#0e0e0e] p-8 sm:p-10 space-y-6 text-center">
          <div className="space-y-2">
            <p className="text-xs font-mono text-neutral-400">
              {discordFallbackHandle || 'Discord'}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#f5f5f5]">
              {authError
                ? isRu
                  ? 'Не удалось загрузить профиль'
                  : 'Could not load profile'
                : isRu
                  ? 'Настройка профиля…'
                  : 'Setting up profile…'}
            </h1>
            <p className="text-sm text-neutral-300 leading-relaxed">
              {authError
                ? authError
                : isRu
                  ? 'Вы вошли через Discord. Данные профиля синхронизируются.'
                  : 'You are signed in with Discord. Syncing your profile data.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onSignOut}
              className="h-11 px-5 text-xs font-medium border border-white/20 text-neutral-300 hover:text-[#f5f5f5] hover:border-white transition-colors cursor-pointer"
            >
              {isRu ? 'Выйти' : 'Sign out'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Signed-in via Google, Discord not linked yet
  if (!profile) {
    return (
      <section className="animate-panel-enter">
        <div className="max-w-xl mx-auto border border-white/20 bg-[#0e0e0e] p-8 sm:p-10 space-y-6 text-center">
          <div className="space-y-2">
            <p className="text-xs font-mono text-neutral-400">
              {isRu ? 'Почти готово' : 'Almost ready'}
            </p>
            <h1 className="font-display text-2xl font-semibold text-[#f5f5f5]">
              {isRu ? 'Требуется привязка Discord' : 'Discord link required'}
            </h1>
            <p className="text-sm text-neutral-300 leading-relaxed">
              {isRu ? (
                <>
                  Аккаунт подключён
                  {authUser.email ? (
                    <>
                      {' '}(
                      <span
                        className={
                          emailBlurred ? 'blur-[5px] select-none transition-[filter]' : 'transition-[filter]'
                        }
                      >
                        {authUser.email}
                      </span>
                      )
                    </>
                  ) : null}
                  , но без привязанного Discord{' '}
                  <span className="font-mono text-[#f5f5f5]">@username</span> профиль не
                  активируется.
                </>
              ) : (
                <>
                  Account connected
                  {authUser.email ? (
                    <>
                      {' '}(
                      <span
                        className={
                          emailBlurred ? 'blur-[5px] select-none transition-[filter]' : 'transition-[filter]'
                        }
                      >
                        {authUser.email}
                      </span>
                      )
                    </>
                  ) : null}
                  , but your profile requires a linked Discord{' '}
                  <span className="font-mono text-[#f5f5f5]">@username</span>.
                </>
              )}
            </p>
            {authUser.email && (
              <div className="pt-1 flex justify-center">
                <button
                  type="button"
                  onClick={toggleEmailBlur}
                  aria-pressed={emailBlurred}
                  className="h-7 px-2.5 border border-white/20 text-[11px] font-mono text-neutral-300 hover:text-[#f5f5f5] hover:border-white/50 transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  {emailBlurred ? (
                    <>
                      <Eye className="w-3 h-3" aria-hidden="true" />
                      <span>Show email</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3 h-3" aria-hidden="true" />
                      <span>Close email</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenGate}
              className="h-11 px-6 text-sm font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer"
            >
              {isRu ? 'Привязать Discord' : 'Link Discord'}
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="h-11 px-5 text-xs font-medium border border-white/20 text-neutral-300 hover:text-[#f5f5f5] hover:border-white transition-colors cursor-pointer"
            >
              {isRu ? 'Выйти' : 'Sign out'}
            </button>
          </div>
        </div>
      </section>
    );
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    if (!profile || !authUser) return;
    setFeedback(null);

    const checkName = validateDisplayName(displayName);
    if (!checkName.valid) {
      setFeedback({ type: 'error', text: checkName.error || 'Некорректное имя' });
      return;
    }
    const checkHandle = validateDiscordHandle(discordHandle);
    if (!checkHandle.valid) {
      setFeedback({
        type: 'error',
        text: checkHandle.error || 'Некорректный Discord @username',
      });
      return;
    }
    const checkGd = validateGdUsername(gdUsername);
    if (!checkGd.valid) {
      setFeedback({ type: 'error', text: checkGd.error || 'Некорректный GD ник' });
      return;
    }
    const checkYoutube = validateYoutubeUrl(youtubeUrl);
    if (!checkYoutube.valid) {
      setFeedback({
        type: 'error',
        text: checkYoutube.error || 'Некорректная ссылка на YouTube',
      });
      return;
    }
    const checkBio = validateBio(bio);
    if (!checkBio.valid) {
      setFeedback({ type: 'error', text: checkBio.error || 'Некорректное описание' });
      return;
    }
    const candidatePhoto = photoInputText.trim() ? photoInputText.trim() : photoDraft;
    const checkPhoto = validatePhotoUrl(candidatePhoto);
    if (!checkPhoto.valid) {
      setFeedback({ type: 'error', text: checkPhoto.error || 'Некорректная картинка' });
      return;
    }

    const noChanges =
      checkName.normalized === profile.displayName &&
      checkHandle.normalized === profile.discordHandle &&
      checkGd.normalized === profile.gdUsername &&
      checkYoutube.normalized === (profile.youtubeUrl ?? '') &&
      checkBio.normalized === profile.bio &&
      checkPhoto.normalized === (profile.photoURL || '');

    if (noChanges) {
      setFeedback({ type: 'ok', text: isRu ? 'Изменений нет.' : 'No changes to save.' });
      return;
    }

    setSaving(true);
    try {
      const updated = await updateLinkedProfile({
        current: profile,
        displayName: checkName.normalized,
        discordHandle: checkHandle.normalized,
        gdUsername: checkGd.normalized,
        youtubeUrl: checkYoutube.normalized,
        bio: checkBio.normalized,
        photoURL: checkPhoto.normalized,
      });
      onProfileUpdated(updated);
      setFeedback({
        type: 'ok',
        text: isRu
          ? 'Профиль сохранён и обновлён в лидерборде.'
          : 'Profile saved and updated on the leaderboard.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : isRu ? 'Ошибка при сохранении профиля.' : 'Failed to save profile.',
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setFeedback(null);
    setUploadingPhoto(true);
    try {
      const dataUrl = await compressImageToAvatarDataUrl(file);
      setPhotoDraft(dataUrl);
      setPhotoInputText('');
      setAvatarBroken(false);
      setFeedback({
        type: 'ok',
        text: isRu
          ? 'Фото загружено — нажмите «Сохранить изменения», чтобы применить.'
          : 'Photo loaded — click "Save changes" to apply.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : isRu ? 'Не удалось загрузить картинку.' : 'Failed to load image.',
      });
    } finally {
      setUploadingPhoto(false);
    }
  }

  function handleResetAvatar() {
    const defaultUrl = discordAvatarUrl || authUser?.photoURL || '';
    setPhotoDraft(defaultUrl);
    setPhotoInputText(defaultUrl);
    setAvatarBroken(false);
    setFeedback({
      type: 'ok',
      text: isRu
        ? 'Подставлен аватар аккаунта — нажмите «Сохранить изменения».'
        : 'Account avatar restored — click "Save changes".',
    });
  }

  async function handleCopy() {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(profile.discordHandle);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  }

  async function handleCopyUid() {
    if (!profile) return;
    try {
      await navigator.clipboard.writeText(profile.uid);
      setCopiedUid(true);
      window.setTimeout(() => setCopiedUid(false), 1800);
    } catch {
      // Clipboard may be unavailable
    }
  }

  const livePreviewPhoto = photoInputText.trim() || photoDraft;
  const avatarSrc = !avatarBroken && livePreviewPhoto ? livePreviewPhoto : PROFILE_CUBE_SRC;
  const discordCheck = validateDiscordHandle(discordHandle);
  const youtubeCheck = validateYoutubeUrl(youtubeUrl);
  const savedYoutubeUrl = sanitizeYoutubeUrl(profile.youtubeUrl);

  const statusLabel: Record<RecordStatus, string> = isRu
    ? RECORD_STATUS_LABEL
    : { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };

  return (
    <section className="space-y-8 animate-panel-enter" aria-label={isRu ? 'Профиль игрока' : 'Player profile'}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />

      {/* Top Profile Header */}
      <div className="border border-white/12 bg-[#0d0d0d] p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="flex items-center gap-5 min-w-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="group relative w-20 h-20 sm:w-24 sm:h-24 shrink-0 border border-white/20 bg-[#151515] overflow-hidden cursor-pointer focus-visible:outline-1 focus-visible:outline-white"
            title={isRu ? 'Нажмите, чтобы загрузить свою картинку' : 'Click to upload a custom avatar'}
          >
            <img
              src={avatarSrc}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarBroken(true)}
              className="w-full h-full object-cover grayscale"
            />
            <span className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[#f5f5f5]">
              <Upload className="w-5 h-5" />
            </span>
          </button>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#f5f5f5] truncate">
                {profile.displayName}
              </h1>
              <PlayerTitleBadge
                title={profile.title}
                titleColor={profile.titleColor}
                size="sm"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-sm">
              <button
                type="button"
                onClick={handleCopy}
                className="font-mono text-[#f5f5f5] hover:opacity-80 transition-opacity cursor-pointer inline-flex items-center gap-1.5"
                title="Скопировать Discord"
              >
                <span>{profile.discordHandle}</span>
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-neutral-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5 text-neutral-500" />
                )}
              </button>
              {profile.gdUsername && (
                <>
                  <span className="text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-neutral-400">GD: {profile.gdUsername}</span>
                </>
              )}
              {savedYoutubeUrl && (
                <>
                  <span className="text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <a
                    href={savedYoutubeUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-neutral-200 hover:text-white underline underline-offset-4 inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Youtube className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>YouTube</span>
                    <ExternalLink className="w-3 h-3 text-neutral-500" aria-hidden="true" />
                  </a>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
              <span
                className={`truncate transition-[filter] duration-150 ${
                  emailBlurred ? 'blur-[5px] select-none' : ''
                }`}
                aria-label={emailBlurred ? 'Email hidden' : undefined}
              >
                {profile.email}
              </span>
              <button
                type="button"
                onClick={toggleEmailBlur}
                aria-pressed={emailBlurred}
                className="h-6 px-2 border border-white/20 text-[11px] font-mono text-neutral-300 hover:text-[#f5f5f5] hover:border-white/50 transition-colors cursor-pointer inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                title={
                  emailBlurred
                    ? isRu ? 'Показать email' : 'Show email'
                    : isRu ? 'Заблюрить email' : 'Blur email'
                }
              >
                {emailBlurred ? (
                  <>
                    <Eye className="w-3 h-3" aria-hidden="true" />
                    <span>Show email</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3 h-3" aria-hidden="true" />
                    <span>Close email</span>
                  </>
                )}
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={handleCopyUid}
                className="font-mono text-neutral-400 hover:text-[#f5f5f5] transition-colors cursor-pointer inline-flex items-center gap-1"
                title="Скопировать Firebase UID"
              >
                <span>UID: {profile.uid.slice(0, 8)}…</span>
                {copiedUid ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="h-10 px-4 border border-white/20 text-xs font-medium text-neutral-300 hover:text-[#f5f5f5] hover:border-white transition-colors cursor-pointer inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{isRu ? 'Выйти' : 'Sign out'}</span>
        </button>
      </div>

      {/* Stats Strip (Tabular Numerals) */}
      <div className="grid grid-cols-3 border border-white/12 divide-x divide-white/12 bg-[#0c0c0c]">
        <div className="p-5 sm:p-6">
          <div className="font-mono text-2xl sm:text-3xl font-medium text-[#f5f5f5] tabular-nums">
            {rank ? `#${String(rank).padStart(2, '0')}` : '—'}
          </div>
          <div className="text-xs text-neutral-400 mt-1">
            {isRu ? 'Место в рейтинге' : 'Rank'}
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <div className="font-mono text-2xl sm:text-3xl font-medium text-[#f5f5f5] tabular-nums">
            {profile.points.toFixed(2)}
          </div>
          <div className="text-xs text-neutral-400 mt-1">
            {isRu ? 'Очки' : 'Points'}
          </div>
        </div>
        <div className="p-5 sm:p-6">
          <div className="font-mono text-2xl sm:text-3xl font-medium text-[#f5f5f5] tabular-nums">
            {profile.completionsCount}
          </div>
          <div className="text-xs text-neutral-400 mt-1">
            {isRu ? 'Пройдено' : 'Beaten'}
          </div>
        </div>
      </div>

      {/* Settings Form */}
      <form
        onSubmit={handleSave}
        className="border border-white/12 bg-[#0d0d0d] p-6 sm:p-8 space-y-6"
        noValidate
      >
        <div className="border-b border-white/10 pb-4">
          <h2 className="font-display text-lg font-semibold text-[#f5f5f5]">
            {isRu ? 'Настройки профиля' : 'Profile settings'}
          </h2>
          <p className="text-xs text-neutral-400 mt-1">
            {isRu
              ? 'Почта видна только вам. В лидерборде отображаются имя, @discord, GD ник и очки.'
              : 'Your email is private. The leaderboard shows your name, @discord, GD username, YouTube, and points.'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label
              htmlFor="profile-name"
              className="block text-xs font-medium text-neutral-300"
            >
              {isRu ? 'Имя в профиле *' : 'Display name *'}
            </label>
            <input
              id="profile-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={60}
              required
              className="w-full h-11 px-3.5 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] focus:outline-none focus:border-[#f5f5f5] transition-colors"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="profile-discord"
              className="flex items-center justify-between text-xs font-medium text-neutral-300"
            >
              <span>Discord @username *</span>
              <span className="font-mono text-neutral-500">
                {isRu ? 'обязательно с @' : 'must start with @'}
              </span>
            </label>
            <div className="relative">
              <AtSign
                className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="profile-discord"
                type="text"
                value={discordHandle}
                onChange={(e) => setDiscordHandle(e.target.value)}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={33}
                required
                className="w-full h-11 pl-10 pr-4 bg-[#090909] border border-white/25 text-sm font-mono text-[#f5f5f5] focus:outline-none focus:border-[#f5f5f5] transition-colors"
              />
            </div>
            {discordHandle.trim().length > 0 && !discordCheck.valid && (
              <p className="text-xs text-neutral-300">{discordCheck.error}</p>
            )}
          </div>

          <div className="space-y-2">
            <label
              htmlFor="profile-gd"
              className="block text-xs font-medium text-neutral-300"
            >
              {isRu ? 'Ник в Geometry Dash' : 'Geometry Dash username'}
            </label>
            <input
              id="profile-gd"
              type="text"
              value={gdUsername}
              onChange={(e) => setGdUsername(e.target.value)}
              placeholder={isRu ? 'Например: MyGDNick' : 'e.g. MyGDNick'}
              maxLength={32}
              className="w-full h-11 px-3.5 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-[#f5f5f5] transition-colors"
            />
          </div>

          <div className="space-y-2">
            <label
              htmlFor="profile-youtube"
              className="flex items-center justify-between text-xs font-medium text-neutral-300"
            >
              <span>{isRu ? 'YouTube канал' : 'YouTube channel'}</span>
              <span className="font-mono text-neutral-500">
                {isRu ? 'необязательно' : 'optional'}
              </span>
            </label>
            <div className="relative">
              <Youtube
                className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="profile-youtube"
                type="url"
                value={youtubeUrl}
                onChange={(e) => setYoutubeUrl(e.target.value)}
                placeholder="https://youtube.com/@yourchannel"
                maxLength={YOUTUBE_URL_MAX}
                className="w-full h-11 pl-10 pr-4 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-[#f5f5f5] transition-colors"
              />
            </div>
            {youtubeUrl.trim().length > 0 && !youtubeCheck.valid && (
              <p className="text-xs text-neutral-300">{youtubeCheck.error}</p>
            )}
          </div>

          <div className="space-y-2 md:col-span-2">
            <label
              htmlFor="profile-avatar-url"
              className="block text-xs font-medium text-neutral-300"
            >
              {isRu ? 'Аватар профиля' : 'Profile avatar'}
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingPhoto}
                className="h-11 px-4 border border-white/25 bg-[#121212] text-xs font-medium text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {uploadingPhoto
                    ? isRu ? 'Загрузка...' : 'Loading...'
                    : isRu ? 'Загрузить фото' : 'Upload photo'}
                </span>
              </button>
              <input
                id="profile-avatar-url"
                type="url"
                value={photoInputText}
                onChange={(e) => {
                  setPhotoInputText(e.target.value);
                  setAvatarBroken(false);
                }}
                placeholder={
                  isRu
                    ? 'Или вставьте ссылку на картинку (https://...)'
                    : 'Or paste an image URL (https://...)'
                }
                maxLength={500}
                className="flex-1 h-11 px-3.5 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-[#f5f5f5] transition-colors"
              />
              <button
                type="button"
                onClick={handleResetAvatar}
                className="h-11 px-3.5 border border-white/15 text-xs text-neutral-400 hover:text-[#f5f5f5] hover:border-white/40 transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                title={isRu ? 'Сбросить к аватару Google' : 'Reset to Google avatar'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isRu ? 'Сбросить' : 'Reset'}</span>
              </button>
            </div>
            <p className="text-[11px] text-neutral-500">
              {isRu
                ? 'Загруженное фото автоматически обрезается в квадрат и сохраняется для профиля и лидерборда.'
                : 'Uploaded images are cropped to a square and saved for your profile and leaderboard.'}
            </p>
          </div>

          <div className="space-y-2 md:col-span-2">
            <label
              htmlFor="profile-bio"
              className="flex items-center justify-between text-xs font-medium text-neutral-300"
            >
              <span>{isRu ? 'О себе' : 'Bio'}</span>
              <span className="font-mono text-neutral-500 tabular-nums">
                {bio.length}/240
              </span>
            </label>
            <textarea
              id="profile-bio"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={240}
              rows={3}
              placeholder={
                isRu
                  ? 'Любимый уровень, герцовка монитора или цель...'
                  : 'Favorite level, refresh rate, or current goal...'
              }
              className="w-full p-3.5 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-[#f5f5f5] transition-colors resize-none"
            />
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`p-3.5 border text-xs leading-relaxed ${
              feedback.type === 'ok'
                ? 'border-white/25 bg-white/5 text-[#f5f5f5]'
                : 'border-white/45 bg-white/8 text-[#f5f5f5]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="h-11 px-7 text-sm font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
          >
            {saving
              ? isRu ? 'Сохранение...' : 'Saving...'
              : isRu ? 'Сохранить изменения' : 'Save changes'}
          </button>
        </div>
      </form>

      {/* Player's submitted records */}
      <div className="border border-white/12 bg-[#0d0d0d]">
        <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#f5f5f5]">
              {isRu ? 'Мои прохождения' : 'My completions'}
            </h2>
            <p className="text-xs text-neutral-400 mt-1">
              {isRu
                ? 'Статус заявок, отправленных на проверку администратору.'
                : 'Status of completion records submitted for review.'}
            </p>
          </div>
          {hasLevels && (
            <button
              type="button"
              onClick={onSubmitRecord}
              className="h-10 px-4 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isRu ? 'Отправить рекорд' : 'Submit Record'}
            </button>
          )}
        </div>

        {myRecords.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-400">
            {hasLevels
              ? isRu
                ? 'Вы ещё не отправляли прохождения.'
                : 'You have not submitted any completions yet.'
              : isRu
                ? 'Челленджи пока не добавлены — отправка прохождений станет доступна после наполнения листа.'
                : 'No challenges have been added yet — record submissions open once the list is populated.'}
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {myRecords.map((rec) => (
              <div
                key={rec.id}
                className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-semibold text-[#f5f5f5] truncate">
                    {rec.levelName}{' '}
                    <span className="font-mono text-xs font-normal text-neutral-400 tabular-nums">
                      +{rec.levelPoints.toFixed(2)} pts
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                    {typeof rec.enjoyment === 'number' && (
                      <span className="font-mono tabular-nums">
                        Enjoyment {rec.enjoyment}/10
                      </span>
                    )}
                    {typeof rec.suggestedPosition === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          ~#{rec.suggestedPosition}
                        </span>
                      </>
                    )}
                  </div>
                  {rec.reviewerNote && (
                    <p className="text-xs text-neutral-400">
                      {isRu ? 'Модератор:' : 'Moderator:'} {rec.reviewerNote}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-4 shrink-0 text-xs">
                  <span
                    className={
                      rec.status === 'approved'
                        ? 'text-[#f5f5f5] font-semibold'
                        : 'text-neutral-400'
                    }
                  >
                    {statusLabel[rec.status]}
                  </span>
                  <a
                    href={rec.videoUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="text-neutral-300 hover:text-[#f5f5f5] underline underline-offset-4"
                  >
                    {isRu ? 'Видео' : 'Video'}
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Player's submitted levels */}
      <div className="border border-white/12 bg-[#0d0d0d]">
        <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#f5f5f5]">
              {isRu ? 'Предложенные уровни' : 'Submitted levels'}
            </h2>
            <p className="text-xs text-neutral-400 mt-1">
              {isRu
                ? 'Заявки на добавление челленджей в лист.'
                : 'Your challenge proposals waiting for review.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onSubmitLevel}
            className="h-10 px-4 border border-white/25 text-xs font-medium text-[#f5f5f5] hover:border-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isRu ? 'Предложить уровень' : 'Submit Level'}
          </button>
        </div>

        {mySubmissions.length === 0 ? (
          <div className="p-8 text-center text-sm text-neutral-400">
            {isRu
              ? 'Вы ещё не отправляли уровни в лист.'
              : 'You have not submitted any levels yet.'}
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {mySubmissions.map((sub) => {
              const isOpenVerSub = sub.category === 'open_ver';
              return (
                <div
                  key={sub.id}
                  className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#f5f5f5]">
                      <span className="truncate">{sub.name}</span>
                      {isOpenVerSub ? (
                        <span className="font-mono text-[11px] font-normal text-neutral-300 border border-white/20 px-1.5 py-0.5 shrink-0">
                          Open Ver
                        </span>
                      ) : (
                        <span className="font-mono text-xs font-normal text-neutral-400 tabular-nums shrink-0">
                          ~#{sub.suggestedPosition}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                      <span>{sub.creator}</span>
                      {!isOpenVerSub && sub.verifier && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Verifier: {sub.verifier}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">ID {sub.gdLevelId}</span>
                    </div>
                    {sub.reviewerNote && (
                      <p className="text-xs text-neutral-400">
                        {isRu ? 'Модератор:' : 'Moderator:'} {sub.reviewerNote}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-4 shrink-0 text-xs">
                    <span
                      className={
                        sub.status === 'approved'
                          ? 'text-[#f5f5f5] font-semibold'
                          : 'text-neutral-400'
                      }
                    >
                      {statusLabel[sub.status]}
                    </span>
                    {!isOpenVerSub && sub.showcaseUrl && (
                      <a
                        href={sub.showcaseUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-neutral-300 hover:text-[#f5f5f5] underline underline-offset-4"
                      >
                        Showcase
                      </a>
                    )}
                    {!isOpenVerSub && sub.verificationUrl && (
                      <a
                        href={sub.verificationUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-neutral-300 hover:text-[#f5f5f5] underline underline-offset-4"
                      >
                        {isRu ? 'Верификация' : 'Verification'}
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
