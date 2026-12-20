import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { submitLevelForReview } from '../lib/firestoreApi';
import { useI18n } from '../lib/i18n';
import type { UserProfile } from '../types/models';

interface SubmitLevelModalProps {
  profile: UserProfile;
  initialCategory?: 'main' | 'open_ver';
  onClose: () => void;
  onSubmitted: () => void;
}

export function SubmitLevelModal({
  profile,
  initialCategory = 'main',
  onClose,
  onSubmitted,
}: SubmitLevelModalProps) {
  const { isRu } = useI18n();
  const [category, setCategory] = useState<'main' | 'open_ver'>(initialCategory);
  const [name, setName] = useState('');
  const [creator, setCreator] = useState('');
  const [verifier, setVerifier] = useState('');
  const [gdLevelId, setGdLevelId] = useState('');
  const [suggestedPosition, setSuggestedPosition] = useState('1');
  const [verificationUrl, setVerificationUrl] = useState('');
  const [lengthSeconds, setLengthSeconds] = useState('8');
  const [hasEndArt, setHasEndArt] = useState(false);
  const [endArtSafe, setEndArtSafe] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isOpenVer = category === 'open_ver';
  const parsedLength = Number(lengthSeconds.replace(',', '.'));
  const needsEndArt = !isOpenVer && Number.isFinite(parsedLength) && parsedLength > 8;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    if (!isOpenVer) {
      if (needsEndArt && !hasEndArt) {
        setError(
          isRu
            ? 'Правило 2: уровень длиннее 8 сек разрешён только если после 8-й секунды идёт end art.'
            : 'Rule 2: levels longer than 8 sec are allowed only if end art follows after 8 sec.'
        );
        return;
      }
      if (hasEndArt && !endArtSafe) {
        setError(
          isRu
            ? 'Правило 3: в end art запрещается любое убийство игрока.'
            : 'Rule 3: any player kill in end art is forbidden.'
        );
        return;
      }
    }

    setSubmitting(true);
    try {
      await submitLevelForReview(
        isOpenVer
          ? {
              profile,
              category: 'open_ver',
              name,
              creator,
              gdLevelId,
            }
          : {
              profile,
              category: 'main',
              name,
              creator,
              verifier,
              gdLevelId,
              suggestedPosition: Number(suggestedPosition),
              showcaseUrl: '',
              verificationUrl,
              lengthSeconds: parsedLength,
              hasEndArt,
              endArtSafe: hasEndArt ? endArtSafe : true,
            }
      );
      onSubmitted();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu ? 'Не удалось отправить уровень.' : 'Failed to submit level.'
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
      aria-labelledby="submit-level-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#0e0e0e] border border-white/20 p-6 sm:p-8 space-y-6 animate-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <p className="text-xs font-mono text-neutral-400">
              {isOpenVer ? 'Open Ver' : 'Submit Level'} · {profile.discordHandle}
            </p>
            <h2
              id="submit-level-title"
              className="font-display text-lg sm:text-xl font-semibold text-[#f5f5f5]"
            >
              {isOpenVer
                ? isRu
                  ? 'Предложить на Open Ver'
                  : 'Submit for Open Ver'
                : isRu
                  ? 'Предложить челлендж'
                  : 'Submit Challenge'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-neutral-400 hover:text-[#f5f5f5] border border-white/10 hover:border-white/30 transition-colors cursor-pointer"
            aria-label={isRu ? 'Закрыть' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <span className="block text-xs text-neutral-300">
              {isRu ? 'Категория *' : 'Category *'}
            </span>
            <div
              className="grid grid-cols-2 border border-white/20 bg-[#090909] p-1"
              role="radiogroup"
              aria-label={isRu ? 'Категория заявки' : 'Submission category'}
            >
              <button
                type="button"
                role="radio"
                aria-checked={category === 'main'}
                onClick={() => {
                  setCategory('main');
                  setError(null);
                }}
                className={`h-9 text-xs font-medium transition-colors cursor-pointer ${
                  category === 'main'
                    ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                    : 'text-neutral-400 hover:text-[#f5f5f5]'
                }`}
              >
                Main List
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={category === 'open_ver'}
                onClick={() => {
                  setCategory('open_ver');
                  setError(null);
                }}
                className={`h-9 text-xs font-medium transition-colors cursor-pointer ${
                  category === 'open_ver'
                    ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                    : 'text-neutral-400 hover:text-[#f5f5f5]'
                }`}
              >
                Open Ver
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="sub-name" className="block text-xs text-neutral-300">
                {isRu ? 'Название уровня *' : 'Level name *'}
              </label>
              <input
                id="sub-name"
                type="text"
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={isRu ? 'Название уровня' : 'Level name'}
                required
                className="w-full h-10 px-3.5 bg-[#090909] border border-white/20 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sub-creator" className="block text-xs text-neutral-300">
                {isRu ? 'Создатель (Creator) *' : 'Creator *'}
              </label>
              <input
                id="sub-creator"
                type="text"
                maxLength={50}
                value={creator}
                onChange={(e) => setCreator(e.target.value)}
                required
                className="w-full h-10 px-3.5 bg-[#090909] border border-white/20 text-sm text-[#f5f5f5] focus:outline-none focus:border-white"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sub-id" className="block text-xs text-neutral-300">
                {isRu ? 'ID уровня *' : 'Level ID *'}
              </label>
              <input
                id="sub-id"
                type="text"
                inputMode="numeric"
                maxLength={20}
                value={gdLevelId}
                onChange={(e) => setGdLevelId(e.target.value)}
                placeholder="12345678"
                required
                className="w-full h-10 px-3.5 bg-[#090909] border border-white/20 text-sm font-mono text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
              />
            </div>

            {!isOpenVer && (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="sub-verifier" className="block text-xs text-neutral-300">
                    {isRu ? 'Кто прошёл (Verifier) *' : 'Verifier *'}
                  </label>
                  <input
                    id="sub-verifier"
                    type="text"
                    maxLength={50}
                    value={verifier}
                    onChange={(e) => setVerifier(e.target.value)}
                    required
                    className="w-full h-10 px-3.5 bg-[#090909] border border-white/20 text-sm text-[#f5f5f5] focus:outline-none focus:border-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="sub-pos" className="block text-xs text-neutral-300">
                      {isRu ? 'Позиция *' : 'Position *'}
                    </label>
                    <input
                      id="sub-pos"
                      type="number"
                      min={1}
                      max={5000}
                      value={suggestedPosition}
                      onChange={(e) => setSuggestedPosition(e.target.value)}
                      required
                      className="w-full h-10 px-3 bg-[#090909] border border-white/20 text-sm font-mono text-[#f5f5f5] focus:outline-none focus:border-white"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="sub-len" className="block text-xs text-neutral-300">
                      {isRu ? 'Длина (с) *' : 'Length (s) *'}
                    </label>
                    <input
                      id="sub-len"
                      type="number"
                      step="0.1"
                      min={0.1}
                      max={600}
                      value={lengthSeconds}
                      onChange={(e) => setLengthSeconds(e.target.value)}
                      required
                      className="w-full h-10 px-3 bg-[#090909] border border-white/20 text-sm font-mono text-[#f5f5f5] focus:outline-none focus:border-white"
                    />
                  </div>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label htmlFor="sub-verif" className="block text-xs text-neutral-300">
                    {isRu ? 'Ссылка на верификацию *' : 'Verification URL *'}
                  </label>
                  <input
                    id="sub-verif"
                    type="url"
                    maxLength={500}
                    value={verificationUrl}
                    onChange={(e) => setVerificationUrl(e.target.value)}
                    placeholder="https://youtube.com/watch?v=..."
                    required
                    className="w-full h-10 px-3.5 bg-[#090909] border border-white/20 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-white"
                  />
                </div>
              </>
            )}
          </div>

          {!isOpenVer ? (
            <div className="border-t border-white/10 pt-3 space-y-2 text-xs text-neutral-300">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasEndArt}
                  onChange={(e) => setHasEndArt(e.target.checked)}
                  className="accent-white w-4 h-4"
                />
                <span>
                  {isRu ? 'После 8-й секунды идёт End Art' : 'End Art follows after 8 seconds'}
                  {needsEndArt && (
                    <span className="ml-1 text-[#f5f5f5] font-medium">
                      {isRu ? '(обязательно)' : '(required)'}
                    </span>
                  )}
                </span>
              </label>

              {hasEndArt && (
                <label className="flex items-center gap-2.5 cursor-pointer pl-6">
                  <input
                    type="checkbox"
                    checked={endArtSafe}
                    onChange={(e) => setEndArtSafe(e.target.checked)}
                    className="accent-white w-4 h-4"
                  />
                  <span>
                    {isRu
                      ? 'Подтверждаю: в End Art нет убийства игрока'
                      : 'I confirm: no player kills in End Art'}
                  </span>
                </label>
              )}
            </div>
          ) : (
            <p className="text-xs text-neutral-400 border-t border-white/10 pt-3 leading-relaxed">
              {isRu
                ? 'Заявка уйдёт на проверку администратору. После одобрения уровень появится во вкладке Open ver (без верификатора).'
                : 'Your proposal will be sent to admins. Once approved, it will appear in the Open ver tab (no verifier required).'}
            </p>
          )}

          {error && (
            <div
              role="alert"
              className="p-3 border border-white/35 bg-white/5 text-xs text-[#f5f5f5]"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 text-xs border border-white/15 text-neutral-300 hover:text-[#f5f5f5] cursor-pointer"
            >
              {isRu ? 'Отмена' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-6 bg-[#f5f5f5] text-[#090909] text-xs sm:text-sm font-semibold hover:bg-white disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? isRu ? 'Отправка...' : 'Submitting...'
                : isOpenVer
                  ? isRu
                    ? 'Отправить в Open Ver'
                    : 'Submit for Open Ver'
                  : isRu
                    ? 'Отправить уровень'
                    : 'Submit Level'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
