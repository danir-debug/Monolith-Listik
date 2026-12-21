import { useMemo, useState } from 'react';
import { ArrowUpRight, Check, CheckCircle2, Copy, Search } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { sanitizeHttpUrl } from '../lib/validation';
import type { ListLevel } from '../types/models';
import { LogoMark } from './LogoMark';

const BANNER_SRC = '/src/assets/images/gd_monolith_banner_1797689375769.jpg';

interface ListPanelProps {
  levels: ListLevel[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onGoToLeaderboard: () => void;
  onSignInAction: () => void;
  onSubmitRecord: (levelId?: string) => void;
  onSubmitLevel: () => void;
  isSignedInAndLinked: boolean;
}

export function ListPanel({
  levels,
  loading,
  error,
  onRetry,
  onGoToLeaderboard,
  onSignInAction,
  onSubmitRecord,
  onSubmitLevel,
  isSignedInAndLinked,
}: ListPanelProps) {
  const { isRu } = useI18n();
  const [queryText, setQueryText] = useState('');
  const [bannerFailed, setBannerFailed] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleCopyLevelId(gdLevelId: string, key: string) {
    try {
      await navigator.clipboard.writeText(gdLevelId);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard API may be unavailable
    }
  }

  const filteredLevels = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return levels;
    return levels.filter(
      (lvl) =>
        lvl.name.toLowerCase().includes(q) ||
        lvl.creator.toLowerCase().includes(q) ||
        lvl.verifier.toLowerCase().includes(q) ||
        lvl.gdLevelId.includes(q)
    );
  }, [levels, queryText]);

  return (
    <section className="space-y-8 animate-panel-enter" aria-label={isRu ? 'Лист челленджей' : 'Challenge List'}>
      {/* Editorial Monochrome Banner */}
      <div className="relative overflow-hidden border border-white/12 bg-[#101010] min-h-[260px] sm:min-h-[300px] flex items-end">
        {!bannerFailed ? (
          <img
            src={BANNER_SRC}
            alt={
              isRu
                ? 'Чёрно-белая геометрическая композиция из кубов и шипов Geometry Dash'
                : 'Monochrome geometric composition of Geometry Dash cubes and spikes'
            }
            referrerPolicy="no-referrer"
            onError={() => setBannerFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center grayscale contrast-125 opacity-65"
          />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(255,255,255,0.12),transparent_60%)]" />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#090909] via-[#090909]/65 to-[#090909]/25"
          aria-hidden="true"
        />
        <div className="relative z-10 w-full p-6 sm:p-10 flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <p className="text-xs font-mono text-neutral-300">
              {isRu ? 'Geometry Dash · Лист челленджей' : 'Geometry Dash · Challenge List'}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-[#f5f5f5] [text-wrap:balance]">
              {isRu ? 'Лист челленджей' : 'Challenge List'}
            </h1>
            <p className="text-sm sm:text-[15px] text-neutral-300 leading-relaxed max-w-xl">
              {isRu
                ? 'Строгий чёрно-белый лист челленджей длиной до 8 секунд с рейтингом игроков и верификацией через Discord.'
                : 'A strict monochrome Geometry Dash challenge list under 8 seconds with player rankings and Discord verification.'}
            </p>
          </div>
          <div className="flex items-center gap-6 shrink-0 border-t md:border-t-0 md:border-l border-white/15 pt-4 md:pt-0 md:pl-8">
            <div>
              <div className="font-mono text-2xl sm:text-3xl font-medium text-[#f5f5f5] tabular-nums">
                {levels.length}
              </div>
              <div className="text-xs text-neutral-400">
                {isRu ? 'челленджей' : 'challenges'}
              </div>
            </div>
            <div>
              <div className="font-mono text-2xl sm:text-3xl font-medium text-[#f5f5f5] tabular-nums">
                {isRu ? '8 сек' : '8 sec'}
              </div>
              <div className="text-xs text-neutral-400">
                {isRu ? 'лимит длины' : 'max length'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Challenge List Rules & Rejection Reasons */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div
          className="lg:col-span-8 border border-white/12 bg-[#0c0c0c] flex flex-col"
          aria-label={isRu ? 'Правила челлендж листа' : 'Challenge list rules'}
        >
          <div className="px-6 py-3.5 border-b border-white/10 flex items-center justify-between gap-4">
            <h2 className="font-display text-sm font-semibold tracking-tight text-[#f5f5f5]">
              {isRu ? 'Правила челленджей' : 'Challenge Rules'}
            </h2>
            <span className="text-xs font-mono text-neutral-500">
              {isRu ? '3 требования' : '3 rules'}
            </span>
          </div>
          <div className="flex-1 grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/10">
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-xs text-neutral-500 tabular-nums">
                01.
              </div>
              <h3 className="text-sm font-semibold text-[#f5f5f5]">
                {isRu ? 'Не длиннее 8 секунд' : 'Max 8 seconds'}
              </h3>
              <p className="text-xs sm:text-[13px] text-neutral-400 leading-relaxed">
                {isRu
                  ? 'Уровень не должен превышать длину 8-ми секунд.'
                  : 'A challenge level must not exceed 8 seconds in length.'}
              </p>
            </div>
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-xs text-neutral-500 tabular-nums">
                02.
              </div>
              <h3 className="text-sm font-semibold text-[#f5f5f5]">
                {isRu ? 'Допуск для End Art' : 'End Art exception'}
              </h3>
              <p className="text-xs sm:text-[13px] text-neutral-400 leading-relaxed">
                {isRu
                  ? 'Уровень может превышать 8 секунд при условии, что после 8-ми секунд идёт end art.'
                  : 'A level may exceed 8 seconds only if end art follows after the 8-second mark.'}
              </p>
            </div>
            <div className="p-5 sm:p-6 space-y-2">
              <div className="font-mono text-xs text-neutral-500 tabular-nums">
                03.
              </div>
              <h3 className="text-sm font-semibold text-[#f5f5f5]">
                {isRu ? 'Без смертей в End Art' : 'No kills in End Art'}
              </h3>
              <p className="text-xs sm:text-[13px] text-neutral-400 leading-relaxed">
                {isRu
                  ? 'Запрещается любое убийство игрока в end art.'
                  : 'Any player kill inside the end art section is strictly forbidden.'}
              </p>
            </div>
          </div>
        </div>

        <div
          className="lg:col-span-4 border border-white/12 bg-[#0c0c0c] flex flex-col"
          aria-label={
            isRu
              ? 'Почему уровень не могут принять в лист'
              : 'Why a level may not be accepted'
          }
        >
          <div className="px-6 py-3.5 border-b border-white/10 flex items-center justify-between gap-4">
            <h2 className="font-display text-sm font-semibold tracking-tight text-[#f5f5f5]">
              {isRu
                ? 'Почему уровень не могут принять в лист?'
                : 'Why can a level be rejected?'}
            </h2>
          </div>
          <div className="flex-1 p-5 sm:p-6 space-y-2">
            <div className="font-mono text-xs text-neutral-500 tabular-nums">
              2.5
            </div>
            <h3 className="text-sm font-semibold text-[#f5f5f5]">
              {isRu ? 'Нехватка пруфов' : 'Insufficient proof'}
            </h3>
            <p className="text-xs sm:text-[13px] text-neutral-400 leading-relaxed">
              {isRu
                ? 'Нету чит-индикатора, кликов, CPS.'
                : 'Missing cheat indicator, clicks, or CPS.'}
            </p>
          </div>
        </div>
      </div>

      {/* Toolbar: Search + Actions */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-white/12 pb-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder={isRu ? 'Поиск по челленджу или ID' : 'Search challenge or ID'}
            aria-label={isRu ? 'Поиск по челленджу или ID' : 'Search challenge or ID'}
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
        {levels.length > 0 && isSignedInAndLinked && (
          <button
            type="button"
            onClick={() => onSubmitRecord()}
            className="h-10 px-4 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isRu ? 'Отправить рекорд' : 'Submit Record'}
          </button>
        )}
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="space-y-3" aria-label={isRu ? 'Загрузка челленджей' : 'Loading challenges'}>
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
            onClick={onRetry}
            className="px-5 py-2.5 text-xs font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer"
          >
            {isRu ? 'Повторить загрузку' : 'Retry'}
          </button>
        </div>
      ) : filteredLevels.length === 0 ? (
        <div className="border border-white/12 bg-[#0c0c0c] px-6 py-16 sm:py-24 flex flex-col items-center text-center space-y-6">
          <div className="w-14 h-14 border border-white/20 bg-[#121212] flex items-center justify-center text-[#f5f5f5]">
            <LogoMark className="w-7 h-7" />
          </div>
          <div className="space-y-2.5 max-w-md">
            <h2 className="font-display text-xl sm:text-2xl font-semibold tracking-tight text-[#f5f5f5]">
              {levels.length === 0
                ? isRu ? 'Лист пока пуст' : 'The list is empty'
                : isRu ? 'Ничего не найдено' : 'No results found'}
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              {levels.length === 0
                ? isRu
                  ? 'Челленджи ещё не добавлены. Войдите через Discord или Google, чтобы занять место в лидерборде.'
                  : 'No challenges have been added yet. Sign in with Discord or Google to join the leaderboard.'
                : isRu
                  ? 'Попробуйте очистить поисковый запрос.'
                  : 'Try clearing your search.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            {levels.length === 0 ? (
              <>
                {isSignedInAndLinked ? (
                  <button
                    type="button"
                    onClick={onSubmitLevel}
                    className="h-11 px-6 text-xs sm:text-sm font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isRu ? 'Предложить уровень' : 'Submit Level'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onSignInAction}
                    className="h-11 px-6 text-xs sm:text-sm font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isRu ? 'Войти' : 'Sign in'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onGoToLeaderboard}
                  className="h-11 px-6 text-xs sm:text-sm font-medium border border-white/25 text-[#f5f5f5] hover:border-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  {isRu ? 'Открыть лидерборд' : 'Open Leaderboard'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setQueryText('')}
                className="h-10 px-5 text-xs font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer"
              >
                {isRu ? 'Сбросить поиск' : 'Clear search'}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="border border-white/12 divide-y divide-white/10 bg-[#0d0d0d]">
          {filteredLevels.map((level) => (
            <article
              key={level.id}
              className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-start sm:items-center gap-5 min-w-0">
                <div className="font-mono text-xl sm:text-2xl font-medium text-[#f5f5f5] tabular-nums w-14 shrink-0">
                  #{String(level.position).padStart(2, '0')}
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="font-display text-base sm:text-lg font-semibold text-[#f5f5f5] truncate">
                    {level.name}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                    <span>{level.creator}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {isRu ? `Верификатор: ${level.verifier}` : `Verifier: ${level.verifier}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Main List</span>
                    {typeof level.lengthSeconds === 'number' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {level.lengthSeconds} {isRu ? 'сек' : 'sec'}
                        </span>
                      </>
                    )}
                    {level.hasEndArt && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>End Art</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => handleCopyLevelId(level.gdLevelId, level.id)}
                      title={isRu ? 'Скопировать ID уровня' : 'Copy level ID'}
                      aria-label={
                        isRu
                          ? `Скопировать ID уровня ${level.gdLevelId}`
                          : `Copy level ID ${level.gdLevelId}`
                      }
                      className="inline-flex items-center gap-1.5 border border-white/15 bg-white/[0.03] px-2 py-0.5 font-mono tabular-nums text-neutral-300 hover:bg-[#f5f5f5] hover:text-[#090909] hover:border-[#f5f5f5] transition-colors cursor-pointer"
                    >
                      {copiedId === level.id ? (
                        <>
                          <Check className="w-3 h-3" aria-hidden="true" />
                          <span>{isRu ? 'Скопировано' : 'Copied'}</span>
                        </>
                      ) : (
                        <>
                          <span>ID {level.gdLevelId}</span>
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-5 shrink-0 pl-[76px] sm:pl-0">
                <div className="text-right">
                  <div className="font-mono text-base font-medium text-[#f5f5f5] tabular-nums">
                    {level.points.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-neutral-500">
                    {isRu ? 'очков' : 'pts'}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(() => {
                    const safeShowcase = sanitizeHttpUrl(level.showcaseUrl);
                    const safeVerified = sanitizeHttpUrl(level.videoUrl);
                    return (
                      <>
                        {safeShowcase && (
                          <a
                            href={safeShowcase}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="h-9 px-3 border border-white/20 text-xs font-medium text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <span>Showcase</span>
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        )}
                        {safeVerified && (
                          <a
                            href={safeVerified}
                            target="_blank"
                            rel="noreferrer noopener"
                            title={
                              isRu
                                ? 'Открыть прохождение (верификацию)'
                                : 'Open verification playthrough'
                            }
                            className="h-9 px-3 border border-white/30 bg-white/[0.06] text-xs font-semibold text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Verified</span>
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </a>
                        )}
                      </>
                    );
                  })()}
                  {isSignedInAndLinked && (
                    <button
                      type="button"
                      onClick={() => onSubmitRecord(level.id)}
                      className="h-9 px-3.5 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isRu ? 'Отправить' : 'Submit'}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
