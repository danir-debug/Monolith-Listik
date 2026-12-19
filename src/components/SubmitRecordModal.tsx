import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { submitCompletionRecord } from '../lib/firestoreApi';
import { useI18n } from '../lib/i18n';
import type { ListLevel, UserProfile } from '../types/models';

interface SubmitRecordModalProps {
  profile: UserProfile;
  levels: ListLevel[];
  initialLevelId?: string;
  onClose: () => void;
  onSubmitted: () => void;
}

export function SubmitRecordModal({
  profile,
  levels,
  initialLevelId,
  onClose,
  onSubmitted,
}: SubmitRecordModalProps) {
  const { isRu } = useI18n();
  const initialLevel =
    levels.find((l) => l.id === initialLevelId) || levels[0] || null;
  const [levelId, setLevelId] = useState(initialLevel?.id || '');
  const [videoUrl, setVideoUrl] = useState('');
  const [enjoyment, setEnjoyment] = useState('7');
  const [suggestedPosition, setSuggestedPosition] = useState(
    initialLevel ? String(initialLevel.position) : '1'
  );
  const [proofConfirmed, setProofConfirmed] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedLevel = levels.find((l) => l.id === levelId) || null;

  function handleLevelChange(nextId: string) {
    setLevelId(nextId);
    const found = levels.find((l) => l.id === nextId);
    if (found) {
      setSuggestedPosition(String(found.position));
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!selectedLevel) {
      setError(isRu ? 'Выберите челлендж из листа.' : 'Select a challenge from the list.');
      return;
    }

    const parsedEnjoyment = Number(enjoyment);
    const parsedPosition = Number(suggestedPosition);

    if (!proofConfirmed) {
      setError(
        isRu
          ? 'Подтвердите, что на видео видны FPS, CPS, время и слышны клики.'
          : 'Confirm that FPS, CPS, timer, and audible clicks are present in the video.'
      );
      return;
    }

    setSubmitting(true);
    try {
      await submitCompletionRecord({
        profile,
        level: selectedLevel,
        videoUrl,
        enjoyment: parsedEnjoyment,
        suggestedPosition: parsedPosition,
        proofChecklistConfirmed: proofConfirmed,
        notes,
      });
      onSubmitted();
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isRu ? 'Не удалось отправить прохождение.' : 'Failed to submit record.'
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
      aria-labelledby="submit-record-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto bg-[#0e0e0e] border border-white/20 p-6 sm:p-8 space-y-6 animate-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <p className="text-xs font-mono text-neutral-400">
              {profile.discordHandle}
            </p>
            <h2
              id="submit-record-title"
              className="font-display text-lg sm:text-xl font-semibold text-[#f5f5f5]"
            >
              {isRu ? 'Отправить рекорд' : 'Submit Record'}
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

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="space-y-2">
            <label
              htmlFor="record-level"
              className="block text-xs font-medium text-neutral-300"
            >
              {isRu ? 'Челлендж *' : 'Challenge *'}
            </label>
            <select
              id="record-level"
              value={levelId}
              onChange={(e) => handleLevelChange(e.target.value)}
              className="w-full h-11 px-3.5 bg-[#090909] border border-white/20 text-sm text-[#f5f5f5] focus:outline-none focus:border-[#f5f5f5]"
            >
              {levels.map((lvl) => (
                <option key={lvl.id} value={lvl.id}>
                  #{String(lvl.position).padStart(2, '0')} — {lvl.name} ({lvl.points.toFixed(2)} pts)
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="record-video"
              className="block text-xs font-medium text-neutral-300"
            >
              {isRu ? 'Ссылка на прохождение *' : 'Completion video URL *'}
            </label>
            <input
              id="record-video"
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=..."
              maxLength={500}
              required
              className="w-full h-11 px-3.5 bg-[#090909] border border-white/20 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-[#f5f5f5]"
            />
            <p className="text-[11px] text-neutral-400">
              {isRu
                ? 'На видео обязательно должны быть видны FPS, CPS, время и слышны клики.'
                : 'Video must show FPS, CPS, timer, and include audible clicks.'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label
                htmlFor="record-enjoyment"
                className="flex items-center justify-between text-xs font-medium text-neutral-300"
              >
                <span>Enjoyment (1–10) *</span>
                <span className="font-mono text-[#f5f5f5] tabular-nums">
                  {enjoyment}/10
                </span>
              </label>
              <input
                id="record-enjoyment"
                type="number"
                min={1}
                max={10}
                value={enjoyment}
                onChange={(e) => setEnjoyment(e.target.value)}
                required
                className="w-full h-11 px-3.5 bg-[#090909] border border-white/20 text-sm font-mono text-[#f5f5f5] focus:outline-none focus:border-[#f5f5f5]"
              />
            </div>

            <div className="space-y-2">
              <label
                htmlFor="record-position"
                className="block text-xs font-medium text-neutral-300"
              >
                {isRu ? 'Примерная позиция *' : 'Estimated position *'}
              </label>
              <input
                id="record-position"
                type="number"
                min={1}
                max={5000}
                value={suggestedPosition}
                onChange={(e) => setSuggestedPosition(e.target.value)}
                placeholder={isRu ? 'Например: 5' : 'e.g. 5'}
                required
                className="w-full h-11 px-3.5 bg-[#090909] border border-white/20 text-sm font-mono text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-[#f5f5f5]"
              />
            </div>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer border border-white/12 bg-[#090909] p-3.5">
            <input
              type="checkbox"
              checked={proofConfirmed}
              onChange={(e) => setProofConfirmed(e.target.checked)}
              className="accent-white w-4 h-4 mt-0.5 shrink-0"
            />
            <span className="text-xs text-neutral-300 leading-relaxed">
              {isRu
                ? 'Подтверждаю: на видео видны FPS, CPS, время прохождения и отчётливо слышны клики.'
                : 'I confirm that FPS, CPS, completion time, and clear audible clicks are included in the video.'}
            </span>
          </label>

          <div className="space-y-2">
            <label
              htmlFor="record-notes"
              className="flex items-center justify-between text-xs font-medium text-neutral-300"
            >
              <span>{isRu ? 'Комментарий' : 'Notes'}</span>
              <span className="font-mono text-neutral-500 tabular-nums">
                {notes.length}/300
              </span>
            </label>
            <textarea
              id="record-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={isRu ? 'Попытки, девайс или впечатления...' : 'Attempts, device, or thoughts...'}
              maxLength={300}
              rows={2}
              className="w-full p-3.5 bg-[#090909] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-600 focus:outline-none focus:border-[#f5f5f5] resize-none"
            />
          </div>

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
              className="h-10 px-4 text-xs font-medium border border-white/15 text-neutral-300 hover:text-[#f5f5f5] hover:border-white/40 transition-colors cursor-pointer"
            >
              {isRu ? 'Отмена' : 'Cancel'}
            </button>
            <button
              type="submit"
              disabled={submitting || !selectedLevel}
              className="h-10 px-6 text-xs sm:text-sm font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting
                ? isRu ? 'Отправка...' : 'Submitting...'
                : isRu ? 'Отправить на проверку' : 'Submit for review'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
