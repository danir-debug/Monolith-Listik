import { useMemo, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw, Search, X, Youtube } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { sanitizeYoutubeUrl } from '../lib/validation';
import type { LeaderboardEntry } from '../types/models';
import { PlayerTitleBadge } from './PlayerTitleBadge';

const FALLBACK_AVATAR = '/src/assets/images/gd_profile_cube_1797689375645.jpg';

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  currentUid?: string | null;
  onSignInAction: () => void;
  isSignedInAndLinked: boolean;
}

export function LeaderboardPanel({
  entries,
  loading,
  error,
  onRefresh,
  currentUid,
  onSignInAction,
  isSignedInAndLinked,
}: LeaderboardPanelProps) {
  const { isRu } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [selected, setSelected] = useState<(LeaderboardEntry & { rank: number }) | null>(
    null
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});

  const ranked = useMemo(
    () => entries.map((entry, idx) => ({ ...entry, rank: idx + 1 })),
    [entries]
  );

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return ranked;
    return ranked.filter(
      (item) =>
        item.displayName.toLowerCase().includes(q) ||
        item.discordHandle.toLowerCase().includes(q) ||
        item.gdUsername.toLowerCase().includes(q)
    );
  }, [ranked, searchQuery]);

  async function handleCopyDiscord(handle: string, key: string) {
    try {
      await navigator.clipboard.writeText(handle);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard API may be blocked in restricted contexts
    }
  }

  return (
    <section
      className="space-y-8 animate-panel-enter"
      aria-label={isRu ? 'Лидерборд игроков' : 'Player leaderboard'}
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/12 pb-6">
        <div className="space-y-2">
          <p className="text-xs font-mono text-neutral-400">
            {isRu
              ? `Рейтинг участников · ${entries.length} игроков`
              : `Player rankings · ${entries.length} players`}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#f5f5f5]">
            {isRu ? 'Лидерборд' : 'Leaderboard'}
          </h1>
        </div>

        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search
              className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isRu ? 'Имя, GD ник или @discord' : 'Name, GD nick or @discord'}
              aria-label={isRu ? 'Поиск игрока' : 'Search player'}
              className="w-full h-10 pl-10 pr-4 bg-[#0e0e0e] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-500 focus:outline-none focus:border-[#f5f5f5] transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="h-10 px-3.5 border border-white/15 bg-[#0e0e0e] text-[#f5f5f5] hover:border-white disabled:opacity-50 transition-colors cursor-pointer shrink-0 inline-flex items-center gap-2 text-xs font-medium"
            aria-label={isRu ? 'Обновить лидерборд' : 'Refresh leaderboard'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isRu ? 'Обновить' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Table or States */}
      {loading ? (
        <div className="border border-white/12 divide-y divide-white/10 bg-[#0d0d0d]">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 px-6 flex items-center gap-4 animate-pulse">
              <div className="w-10 h-6 bg-white/8" />
              <div className="w-9 h-9 bg-white/8" />
              <div className="flex-1 h-4 bg-white/8 max-w-xs" />
              <div className="w-16 h-4 bg-white/8" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="border border-white/20 bg-[#0e0e0e] p-10 text-center space-y-4">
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
          <div className="space-y-2 max-w-md">
            <h2 className="font-display text-xl font-semibold text-[#f5f5f5]">
              {entries.length === 0
                ? isRu ? 'Лидерборд пока пуст' : 'Leaderboard is empty'
                : isRu ? 'Игроки не найдены' : 'No players found'}
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              {entries.length === 0
                ? isRu
                  ? 'Станьте первым: войдите через Discord или Google, чтобы появиться в таблице рейтинга.'
                  : 'Be the first: sign in with Discord or Google to appear in the rankings.'
                : isRu
                  ? 'Попробуйте ввести другой ник или @discord.'
                  : 'Try searching a different name or @discord.'}
            </p>
          </div>
          {entries.length === 0 && !isSignedInAndLinked ? (
            <button
              type="button"
              onClick={onSignInAction}
              className="h-11 px-6 text-xs sm:text-sm font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {isRu ? 'Войти' : 'Sign in'}
            </button>
          ) : entries.length > 0 ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="h-10 px-5 text-xs font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer"
            >
              {isRu ? 'Сбросить поиск' : 'Clear search'}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="border border-white/12 bg-[#0d0d0d] overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <thead>
              <tr className="border-b border-white/12 text-xs text-neutral-400 font-medium">
                <th className="py-3.5 pl-6 pr-3 w-20 font-medium">{isRu ? 'Место' : 'Rank'}</th>
                <th className="py-3.5 px-3 font-medium">{isRu ? 'Игрок' : 'Player'}</th>
                <th className="py-3.5 px-3 font-medium">Discord</th>
                <th className="py-3.5 px-3 text-right font-medium">{isRu ? 'Пройдено' : 'Beaten'}</th>
                <th className="py-3.5 pl-3 pr-6 text-right font-medium">{isRu ? 'Очки' : 'Points'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filtered.map((entry) => {
                const isMe = currentUid && entry.uid === currentUid;
                const avatarSrc =
                  !brokenAvatars[entry.uid] && entry.photoURL
                    ? entry.photoURL
                    : FALLBACK_AVATAR;
                const safeYt = sanitizeYoutubeUrl(entry.youtubeUrl);
                return (
                  <tr
                    key={entry.uid}
                    onClick={() => setSelected(entry)}
                    className={`cursor-pointer transition-colors ${
                      isMe
                        ? 'bg-white/[0.06] hover:bg-white/[0.09]'
                        : 'hover:bg-white/[0.035]'
                    }`}
                  >
                    <td className="py-4 pl-6 pr-3">
                      <span
                        className={`inline-flex items-center justify-center w-9 h-7 font-mono text-xs font-semibold tabular-nums ${
                          entry.rank === 1
                            ? 'bg-[#f5f5f5] text-[#090909]'
                            : entry.rank <= 3
                              ? 'border border-white/40 text-[#f5f5f5]'
                              : 'text-neutral-400'
                        }`}
                      >
                        #{String(entry.rank).padStart(2, '0')}
                      </span>
                    </td>
                    <td className="py-4 px-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={avatarSrc}
                          alt={entry.displayName}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setBrokenAvatars((prev) => ({ ...prev, [entry.uid]: true }))
                          }
                          className="w-9 h-9 object-cover grayscale border border-white/15 shrink-0 bg-[#151515]"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#f5f5f5]">
                            <span className="truncate">
                              {entry.displayName}
                              {isMe && (
                                <span className="ml-2 text-xs font-normal text-neutral-400">
                                  {isRu ? '(вы)' : '(you)'}
                                </span>
                              )}
                            </span>
                            <PlayerTitleBadge
                              title={entry.title}
                              titleColor={entry.titleColor}
                            />
                            {safeYt && (
                              <a
                                href={safeYt}
                                target="_blank"
                                rel="noreferrer noopener"
                                onClick={(e) => e.stopPropagation()}
                                title={isRu ? 'Открыть YouTube канал' : 'Open YouTube channel'}
                                aria-label={isRu ? `YouTube канал ${entry.displayName}` : `${entry.displayName}'s YouTube`}
                                className="text-neutral-400 hover:text-[#f5f5f5] transition-colors shrink-0"
                              >
                                <Youtube className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                          {entry.gdUsername && (
                            <div className="text-xs text-neutral-400 truncate">
                              GD: {entry.gdUsername}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-3">
                      <span className="font-mono text-xs sm:text-sm text-neutral-200">
                        {entry.discordHandle}
                      </span>
                    </td>
                    <td className="py-4 px-3 text-right font-mono text-sm text-neutral-300 tabular-nums">
                      {entry.completionsCount}
                    </td>
                    <td className="py-4 pl-3 pr-6 text-right font-mono text-sm font-medium text-[#f5f5f5] tabular-nums">
                      {entry.points.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Player Detail Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label={isRu ? `Профиль игрока ${selected.displayName}` : `Player profile ${selected.displayName}`}
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-md bg-[#0e0e0e] border border-white/20 p-6 sm:p-7 space-y-6 animate-panel-enter"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <img
                  src={
                    !brokenAvatars[selected.uid] && selected.photoURL
                      ? selected.photoURL
                      : FALLBACK_AVATAR
                  }
                  alt={selected.displayName}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setBrokenAvatars((prev) => ({ ...prev, [selected.uid]: true }))
                  }
                  className="w-16 h-16 object-cover grayscale border border-white/20 shrink-0 bg-[#151515]"
                />
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-mono text-neutral-400 tabular-nums">
                    {isRu ? `Место #${String(selected.rank).padStart(2, '0')}` : `Rank #${String(selected.rank).padStart(2, '0')}`}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-lg font-semibold text-[#f5f5f5] truncate">
                      {selected.displayName}
                    </h3>
                    <PlayerTitleBadge
                      title={selected.title}
                      titleColor={selected.titleColor}
                      size="sm"
                    />
                  </div>
                  {selected.gdUsername && (
                    <div className="text-xs text-neutral-400 truncate">
                      GD: {selected.gdUsername}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-2 text-neutral-400 hover:text-[#f5f5f5] border border-white/10 hover:border-white/30 transition-colors cursor-pointer shrink-0"
                aria-label={isRu ? 'Закрыть' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 border border-white/15 bg-[#090909] px-4 py-3">
              <div className="min-w-0">
                <div className="text-[11px] text-neutral-500">Discord</div>
                <div className="font-mono text-sm text-[#f5f5f5] truncate">
                  {selected.discordHandle}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleCopyDiscord(selected.discordHandle, selected.uid)}
                className="px-3 py-1.5 text-xs font-medium border border-white/20 text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              >
                {copiedId === selected.uid ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>{isRu ? 'Скопировано' : 'Copied'}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{isRu ? 'Копировать' : 'Copy'}</span>
                  </>
                )}
              </button>
            </div>

            {(() => {
              const modalYt = sanitizeYoutubeUrl(selected.youtubeUrl);
              if (!modalYt) return null;
              return (
                <a
                  href={modalYt}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="flex items-center justify-between gap-3 border border-white/15 bg-[#090909] px-4 py-3 hover:border-white/50 transition-colors group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Youtube className="w-4 h-4 text-neutral-300 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[11px] text-neutral-500">YouTube</div>
                      <div className="text-xs font-mono text-[#f5f5f5] truncate">
                        {modalYt.replace(/^https?:\/\//i, '')}
                      </div>
                    </div>
                  </div>
                  <ExternalLink
                    className="w-3.5 h-3.5 text-neutral-500 group-hover:text-[#f5f5f5] shrink-0 transition-colors"
                    aria-hidden="true"
                  />
                </a>
              );
            })()}

            {selected.bio && (
              <p className="text-sm text-neutral-300 leading-relaxed whitespace-pre-wrap break-words">
                {selected.bio}
              </p>
            )}

            <div className="grid grid-cols-2 border-t border-white/12 pt-5 gap-4">
              <div>
                <div className="font-mono text-2xl font-medium text-[#f5f5f5] tabular-nums">
                  {selected.points.toFixed(2)}
                </div>
                <div className="text-xs text-neutral-400">{isRu ? 'Очки' : 'Points'}</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-medium text-[#f5f5f5] tabular-nums">
                  {selected.completionsCount}
                </div>
                <div className="text-xs text-neutral-400">
                  {isRu ? 'Пройдено челленджей' : 'Challenges beaten'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
