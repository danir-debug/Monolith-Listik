import { useMemo, useState } from 'react';
import { Check, Copy, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import type { OpenVerification } from '../types/models';

interface OpenVerPanelProps {
  items: OpenVerification[];
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  onGoToList: () => void;
  isAdmin: boolean;
  onOpenAdmin: () => void;
  isSignedInAndLinked: boolean;
  onSubmitOpenVer: () => void;
  onSignInAction: () => void;
}

export function OpenVerPanel({
  items,
  loading,
  error,
  onRefresh,
  onGoToList,
  isAdmin,
  onOpenAdmin,
  isSignedInAndLinked,
  onSubmitOpenVer,
  onSignInAction,
}: OpenVerPanelProps) {
  const { isRu } = useI18n();
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.creator.toLowerCase().includes(q) ||
        item.gdLevelId.includes(q)
    );
  }, [items, searchQuery]);

  async function handleCopyLevelId(gdLevelId: string, key: string) {
    try {
      await navigator.clipboard.writeText(gdLevelId);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard API may be unavailable
    }
  }

  return (
    <section
      className="space-y-8 animate-panel-enter"
      aria-label={isRu ? 'Уровни на открытой верификации' : 'Open verification levels'}
    >
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/12 pb-6">
        <div className="space-y-2">
          <p className="text-xs font-mono text-neutral-400">
            {isRu
              ? `Открытая верификация · ${items.length} уровней`
              : `Open verification · ${items.length} levels`}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#f5f5f5]">
            Open ver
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
              placeholder={isRu ? 'Название, создатель или ID' : 'Level, creator or ID'}
              aria-label={isRu ? 'Поиск уровня на верификации' : 'Search open verification level'}
              className="w-full h-10 pl-10 pr-4 bg-[#0e0e0e] border border-white/15 text-sm text-[#f5f5f5] placeholder:text-neutral-500 focus:outline-none focus:border-[#f5f5f5] transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={isSignedInAndLinked ? onSubmitOpenVer : onSignInAction}
            className="h-10 px-4 bg-[#f5f5f5] text-[#090909] text-xs font-semibold hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isRu ? 'Предложить уровень' : 'Submit level'}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="h-10 px-4 border border-white/25 text-xs font-medium text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isRu ? 'Управлять в Admin' : 'Manage in Admin'}
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="h-10 px-3.5 border border-white/15 bg-[#0e0e0e] text-[#f5f5f5] hover:border-white disabled:opacity-50 transition-colors cursor-pointer shrink-0 inline-flex items-center gap-2 text-xs font-medium"
            aria-label={isRu ? 'Обновить список Open ver' : 'Refresh Open ver list'}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isRu ? 'Обновить' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="space-y-3" aria-label={isRu ? 'Загрузка Open ver' : 'Loading Open ver'}>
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
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2 max-w-md">
            <h2 className="font-display text-xl font-semibold text-[#f5f5f5]">
              {items.length === 0
                ? isRu
                  ? 'Пока нет уровней на открытой верификации'
                  : 'No open verifications yet'
                : isRu
                  ? 'Ничего не найдено'
                  : 'No matching levels'}
            </h2>
            <p className="text-sm text-neutral-400 leading-relaxed">
              {items.length === 0
                ? isRu
                  ? 'Администратор может добавить сюда уровни, которые открыты для прохождения и верификации.'
                  : 'Admins can list levels currently open for verification here.'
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
                <button
                  type="button"
                  onClick={isSignedInAndLinked ? onSubmitOpenVer : onSignInAction}
                  className="h-10 px-5 text-xs font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer"
                >
                  {isRu ? 'Предложить уровень' : 'Submit level'}
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="h-10 px-5 text-xs font-medium border border-white/25 text-[#f5f5f5] hover:border-white transition-colors cursor-pointer"
                  >
                    {isRu ? 'Добавить в Admin' : 'Add in Admin'}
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
          {filtered.map((item, idx) => (
            <article
              key={item.id}
              className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-start sm:items-center gap-5 min-w-0">
                <div className="font-mono text-lg sm:text-xl font-medium text-neutral-400 tabular-nums w-12 shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </div>
                <div className="min-w-0 space-y-1.5">
                  <h2 className="font-display text-base sm:text-lg font-semibold text-[#f5f5f5] truncate">
                    {item.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                    <span>
                      {isRu ? `Создатель: ${item.creator}` : `Creator: ${item.creator}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums text-neutral-300">
                      ID {item.gdLevelId}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 pl-[68px] sm:pl-0">
                <button
                  type="button"
                  onClick={() => handleCopyLevelId(item.gdLevelId, item.id)}
                  className="h-9 px-3.5 border border-white/25 text-xs font-mono font-medium text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedId === item.id ? (
                    <>
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isRu ? 'ID скопирован' : 'ID copied'}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isRu ? 'Копировать ID' : 'Copy ID'}</span>
                    </>
                  )}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
