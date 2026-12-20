import { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Clock, RefreshCw, Search } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { sanitizeHttpUrl } from '../lib/validation';
import type { LevelSubmission, ListLevel } from '../types/models';

interface SoonPanelProps {
  drafts: ListLevel[];
  submissions: LevelSubmission[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onSubmitLevel: () => void;
  onGoToList: () => void;
  isSignedInAndLinked: boolean;
}

interface SoonEntry {
  key: string;
  source: 'draft' | 'submission';
  expectedPosition: number;
  name: string;
  creator: string;
  verifier: string;
  gdLevelId: string;
  lengthSeconds: number;
  hasEndArt: boolean;
  showcaseUrl: string;
  verificationUrl: string;
  submitterDiscord?: string;
}

export function SoonPanel({
  drafts,
  submissions,
  loading,
  error,
  onRefresh,
  onSubmitLevel,
  onGoToList,
  isSignedInAndLinked,
}: SoonPanelProps) {
  const { isRu } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');

  const items = useMemo<SoonEntry[]>(() => {
    const draftItems: SoonEntry[] = drafts.map((d) => ({
      key: `draft_${d.id}`,
      source: 'draft',
      expectedPosition: d.position,
      name: d.name,
      creator: d.creator,
      verifier: d.verifier,
      gdLevelId: d.gdLevelId,
      lengthSeconds: d.lengthSeconds,
      hasEndArt: Boolean(d.hasEndArt),
      showcaseUrl: sanitizeHttpUrl(d.showcaseUrl),
      verificationUrl: sanitizeHttpUrl(d.videoUrl),
    }));

    const submissionItems: SoonEntry[] = submissions.map((s) => ({
      key: `sub_${s.id}`,
      source: 'submission',
      expectedPosition: s.suggestedPosition,
      name: s.name,
      creator: s.creator,
      verifier: s.verifier,
      gdLevelId: s.gdLevelId,
      lengthSeconds: s.lengthSeconds,
      hasEndArt: Boolean(s.hasEndArt),
      showcaseUrl: sanitizeHttpUrl(s.showcaseUrl),
      verificationUrl: sanitizeHttpUrl(s.verificationUrl),
      submitterDiscord: s.discordHandle,
    }));

    return [...draftItems, ...submissionItems].sort(
      (a, b) => a.expectedPosition - b.expectedPosition
    );
  }, [drafts, submissions]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.creator.toLowerCase().includes(q) ||
        item.verifier.toLowerCase().includes(q) ||
        item.gdLevelId.includes(q) ||
        (item.submitterDiscord ?? '').toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  return (
    <section
      className="space-y-8 animate-panel-enter"
      aria-label={isRu ? 'Уровни на проверке и верификации' : 'Levels pending verification'}
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/12 pb-6">
        <div className="space-y-2">
          <p className="text-xs font-mono text-neutral-400">
            {isRu
              ? `На проверке и верификации · ${items.length} уровней`
              : `Pending verification · ${items.length} levels`}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#f5f5f5]">
            Soon
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64 min-w-[180px]">
            <Search
              className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                isRu ? 'Название, автор или ID' : 'Level, creator or ID'
              }
              aria-label={isRu ? 'Поиск уровня на проверке' : 'Search pending level'}
              className="w-full h-10 pl-10 pr-4 bg-[#0e0e0e] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-500 focus:outline-none focus:border-[#f5f5f5] transition-colors"
            />
          </div>
          {isSignedInAndLinked && (
            <button
              type="button"
              onClick={onSubmitLevel}
              className="h-10 px-4 border border-white/25 text-xs font-medium text-[#f5f5f5] hover:border-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isRu ? 'Предложить уровень' : 'Submit Level'}
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="h-10 px-3.5 border border-white/15 bg-[#0e0e0e] text-[#f5f5f5] hover:border-white disabled:opacity-50 transition-colors cursor-pointer shrink-0 inline-flex items-center gap-2 text-xs font-medium"
            aria-label={isRu ? 'Обновить список Soon' : 'Refresh Soon list'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isRu ? 'Обновить' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3" aria-label={isRu ? 'Загрузка уровней Soon' : 'Loading Soon levels'}>
          {[1, 2, 3].map((row) => (
            <div
              key={row}
              className="h-20 border border-white/10 bg-[#0e0e0e] animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="border border-white/20 bg-[#0e0e0e] p-8 sm:p-10 text-center space-y-4">
          <p className="text-sm text-neutral-300">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="px-5 py-2.5 text-xs font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer"
          >
            {isRu ? 'Повторить' : 'Retry'}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="border border-white/12 bg-[#0c0c0c] px-6 py-16 sm:py-24 flex flex-col items-center text-center space-y-5">
          <div className="w-14 h-14 border border-white/20 bg-[#121212] flex items-center justify-center text-neutral-300">
            <Clock className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2 max-w-md">
            <h2 className="font-display text-xl font-semibold text-[#f5f5f5]">
              {items.length === 0
                ? isRu
                  ? 'Пока нет уровней на проверке'
                  : 'No levels pending verification'
                : isRu
                  ? 'Ничего не найдено'
                  : 'No matching levels'}
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              {items.length === 0
                ? isRu
                  ? 'Здесь появятся челленджи, которые сейчас проходят верификацию или проверку администратором.'
                  : 'Challenges currently in verification or awaiting admin review will appear here.'
                : isRu
                  ? 'Попробуйте изменить поисковый запрос.'
                  : 'Try adjusting your search query.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {items.length > 0 ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="h-10 px-5 text-xs font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer"
              >
                {isRu ? 'Сбросить поиск' : 'Clear search'}
              </button>
            ) : (
              <>
                {isSignedInAndLinked && (
                  <button
                    type="button"
                    onClick={onSubmitLevel}
                    className="h-10 px-5 text-xs font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer"
                  >
                    {isRu ? 'Предложить уровень' : 'Submit Level'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onGoToList}
                  className="h-10 px-5 text-xs font-medium border border-white/25 text-[#f5f5f5] hover:border-white transition-colors cursor-pointer"
                >
                  Main List
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="border border-white/12 divide-y divide-white/10 bg-[#0d0d0d]">
          {filtered.map((item) => (
            <article
              key={item.key}
              className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-start sm:items-center gap-5 min-w-0">
                <div className="font-mono text-lg sm:text-xl font-medium text-neutral-300 tabular-nums w-16 shrink-0">
                  ~#{String(item.expectedPosition).padStart(2, '0')}
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-base sm:text-lg font-semibold text-[#f5f5f5] truncate">
                      {item.name}
                    </h2>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-white/25 text-[10px] font-mono uppercase tracking-wider text-neutral-300 whitespace-nowrap shrink-0">
                      <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                      {item.source === 'draft'
                        ? isRu
                          ? 'Верификация'
                          : 'Verifying'
                        : isRu
                          ? 'На проверке'
                          : 'In review'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                    <span>{item.creator}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isRu
                        ? `Верификатор: ${item.verifier}`
                        : `Verifier: ${item.verifier}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {item.lengthSeconds} {isRu ? 'сек' : 'sec'}
                    </span>
                    {item.hasEndArt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>End Art</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">ID {item.gdLevelId}</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 pl-[84px] sm:pl-0">
                {item.showcaseUrl && (
                  <a
                    href={item.showcaseUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="h-9 px-3 border border-white/20 text-xs font-medium text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Showcase</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
                {item.verificationUrl && (
                  <a
                    href={item.verificationUrl}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="h-9 px-3 border border-white/30 bg-white/[0.06] text-xs font-semibold text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                    title={isRu ? 'Открыть прохождение (верификацию)' : 'Open verification playthrough'}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Verified</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
