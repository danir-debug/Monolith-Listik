import { useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import { AtSign, LogOut } from 'lucide-react';
import { createLinkedProfile } from '../lib/firestoreApi';
import { useI18n } from '../lib/i18n';
import {
  validateDiscordHandle,
  validateDisplayName,
  validateGdUsername,
} from '../lib/validation';
import type { UserProfile } from '../types/models';
import { LogoMark } from './LogoMark';

interface DiscordGateModalProps {
  authUser: User;
  defaultEmail?: string | null;
  defaultDisplayName?: string | null;
  defaultPhotoURL?: string | null;
  defaultDiscordHandle?: string | null;
  onLinked: (profile: UserProfile) => void;
  onSignOut: () => void;
}

export function DiscordGateModal({
  authUser,
  defaultEmail,
  defaultDisplayName,
  defaultPhotoURL,
  defaultDiscordHandle,
  onLinked,
  onSignOut,
}: DiscordGateModalProps) {
  const { isRu } = useI18n();
  const effectiveEmail = defaultEmail || authUser.email || '';
  const defaultName = (
    defaultDisplayName ||
    authUser.displayName ||
    effectiveEmail.split('@')[0] ||
    'Player'
  ).slice(0, 60);
  const [discordInput, setDiscordInput] = useState(defaultDiscordHandle || '@');
  const [displayName, setDisplayName] = useState(defaultName);
  const [gdUsername, setGdUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleCheck = validateDiscordHandle(discordInput);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const checkedHandle = validateDiscordHandle(discordInput);
    if (!checkedHandle.valid) {
      setError(checkedHandle.error || 'Укажите корректный Discord @username');
      return;
    }

    const checkedName = validateDisplayName(displayName);
    if (!checkedName.valid) {
      setError(checkedName.error || 'Укажите имя игрока');
      return;
    }

    const checkedGd = validateGdUsername(gdUsername);
    if (!checkedGd.valid) {
      setError(checkedGd.error || 'Некорректный ник в Geometry Dash');
      return;
    }

    if (!effectiveEmail) {
      setError('Не удалось получить email аккаунта.');
      return;
    }

    setSubmitting(true);
    try {
      const profile = await createLinkedProfile({
        uid: authUser.uid,
        email: effectiveEmail,
        displayName: checkedName.normalized,
        photoURL: defaultPhotoURL ?? authUser.photoURL,
        discordHandle: checkedHandle.normalized,
        gdUsername: checkedGd.normalized,
      });
      onLinked(profile);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Не удалось привязать Discord. Попробуйте ещё раз.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="discord-gate-title"
    >
      <div className="w-full max-w-lg bg-[#0e0e0e] border border-white/20 p-6 sm:p-8 space-y-6 animate-panel-enter">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-[#f5f5f5]">
              <LogoMark className="w-4 h-4" />
              <span className="text-xs font-mono text-neutral-400">
                {isRu ? 'Шаг 2 из 2 · Привязка профиля' : 'Step 2 of 2 · Profile link'}
              </span>
            </div>
            <h2
              id="discord-gate-title"
              className="font-display text-lg sm:text-xl font-semibold tracking-tight text-[#f5f5f5]"
            >
              {isRu ? 'Привяжите ваш Discord' : 'Link your Discord'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="p-2 text-neutral-400 hover:text-[#f5f5f5] border border-white/10 hover:border-white/30 transition-colors cursor-pointer shrink-0"
            title={isRu ? 'Выйти из аккаунта' : 'Sign out'}
            aria-label={isRu ? 'Выйти из аккаунта' : 'Sign out'}
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-neutral-300 leading-relaxed">
          {isRu ? (
            <>
              Подтвердите ваш Discord юзернейм с символом{' '}
              <span className="font-mono text-[#f5f5f5]">@</span>, чтобы завершить
              создание профиля и появиться в лидерборде.
            </>
          ) : (
            <>
              Confirm your Discord handle starting with{' '}
              <span className="font-mono text-[#f5f5f5]">@</span> to finish creating your
              profile and join the leaderboard.
            </>
          )}
        </p>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="space-y-2">
            <label
              htmlFor="gate-discord-input"
              className="flex items-center justify-between text-xs font-medium text-neutral-300"
            >
              <span>Discord @username *</span>
              <span className="font-mono text-neutral-500">
                {isRu ? 'например @darkcube' : 'e.g. @darkcube'}
              </span>
            </label>
            <div className="relative">
              <AtSign
                className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="gate-discord-input"
                type="text"
                value={discordInput}
                onChange={(e) => {
                  setDiscordInput(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="@your_discord"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={33}
                required
                className="w-full h-11 pl-10 pr-4 bg-[#090909] border border-white/25 text-[#f5f5f5] placeholder:text-neutral-600 font-mono text-sm focus:outline-none focus:border-[#f5f5f5] transition-colors"
              />
            </div>
            {discordInput.trim().length > 1 && !handleCheck.valid && (
              <p className="text-xs text-neutral-300">{handleCheck.error}</p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label
                htmlFor="gate-name-input"
                className="block text-xs font-medium text-neutral-300"
              >
                {isRu ? 'Имя в профиле *' : 'Display name *'}
              </label>
              <input
                id="gate-name-input"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={60}
                required
                className="w-full h-11 px-3.5 bg-[#090909] border border-white/15 text-[#f5f5f5] placeholder:text-neutral-600 text-sm focus:outline-none focus:border-[#f5f5f5] transition-colors"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="gate-gd-input"
                className="block text-xs font-medium text-neutral-300"
              >
                {isRu ? 'Ник в Geometry Dash' : 'Geometry Dash nick'}
              </label>
              <input
                id="gate-gd-input"
                type="text"
                value={gdUsername}
                onChange={(e) => setGdUsername(e.target.value)}
                placeholder={isRu ? 'Необязательно' : 'Optional'}
                maxLength={32}
                className="w-full h-11 px-3.5 bg-[#090909] border border-white/15 text-[#f5f5f5] placeholder:text-neutral-600 text-sm focus:outline-none focus:border-[#f5f5f5] transition-colors"
              />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3.5 border border-white/35 bg-white/6 text-xs text-[#f5f5f5] leading-relaxed"
            >
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onSignOut}
              disabled={submitting}
              className="h-11 px-4 text-xs font-medium text-neutral-400 hover:text-[#f5f5f5] border border-white/12 hover:border-white/30 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isRu ? 'Выйти' : 'Sign out'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-11 px-6 text-sm font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              {submitting
                ? isRu ? 'Сохранение...' : 'Saving...'
                : isRu ? 'Привязать Discord и войти' : 'Link Discord & continue'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
