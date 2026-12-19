import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  Megaphone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import type { AppNotification, NotificationKind } from '../types/models';

type FeedFilter = 'all' | 'personal' | 'global';

interface NotificationBellProps {
  notifications: AppNotification[];
  readGlobalIds: Set<string>;
  isSignedIn: boolean;
  isAdmin: boolean;
  loading: boolean;
  onRefresh: () => void;
  onMarkOneRead: (item: AppNotification) => void;
  onMarkAllRead: () => void;
  onDeleteNotification: (id: string) => void;
}

function formatRelativeTime(item: AppNotification, isRu: boolean): string {
  const millis = item.createdAt?.toMillis?.();
  if (!millis) return isRu ? 'сейчас' : 'now';
  const diffSec = Math.max(0, Math.floor((Date.now() - millis) / 1000));
  if (diffSec < 60) return isRu ? 'только что' : 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isRu ? `${diffMin} мин назад` : `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return isRu ? `${diffHr} ч назад` : `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return isRu ? `${diffDays} дн назад` : `${diffDays}d ago`;
  try {
    return new Date(millis).toLocaleDateString(isRu ? 'ru-RU' : 'en-US', {
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return '';
  }
}

function NotificationIcon({ kind }: { kind: NotificationKind }) {
  switch (kind) {
    case 'level_added':
    case 'submission_approved':
      return <Plus className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'level_deleted':
    case 'submission_deleted':
      return <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'record_approved':
      return <Check className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'record_rejected':
    case 'submission_rejected':
      return <X className="w-3.5 h-3.5" aria-hidden="true" />;
    case 'announcement':
    default:
      return <Megaphone className="w-3.5 h-3.5" aria-hidden="true" />;
  }
}

export function NotificationBell({
  notifications,
  readGlobalIds,
  isSignedIn,
  isAdmin,
  loading,
  onRefresh,
  onMarkOneRead,
  onMarkAllRead,
  onDeleteNotification,
}: NotificationBellProps) {
  const { isRu } = useI18n();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<FeedFilter>('all');
  const rootRef = useRef<HTMLDivElement | null>(null);

  const isItemRead = (item: AppNotification) =>
    item.scope === 'personal' ? item.read : readGlobalIds.has(item.id);

  const unreadCount = useMemo(
    () =>
      notifications.reduce((acc, item) => (isItemRead(item) ? acc : acc + 1), 0),
    [notifications, readGlobalIds]
  );

  const filtered = useMemo(() => {
    if (filter === 'all') return notifications;
    return notifications.filter((item) => item.scope === filter);
  }, [notifications, filter]);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  function handleToggle() {
    const next = !open;
    setOpen(next);
    if (next) {
      onRefresh();
    }
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          unreadCount > 0
            ? isRu
              ? `Анонсы и уведомления (${unreadCount} новых)`
              : `Announcements & notifications (${unreadCount} new)`
            : isRu
              ? 'Анонсы и уведомления'
              : 'Announcements & notifications'
        }
        title={isRu ? 'Анонсы и уведомления' : 'Announcements'}
        className={`relative h-[34px] w-[34px] border inline-flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-1 focus-visible:outline-white focus-visible:outline-offset-2 ${
          open
            ? 'bg-[#f5f5f5] text-[#090909] border-[#f5f5f5]'
            : 'border-white/25 text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909]'
        }`}
      >
        <Bell className="w-4 h-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            className={`absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 text-[10px] font-mono font-bold leading-none inline-flex items-center justify-center tabular-nums border ${
              open
                ? 'bg-[#090909] text-[#f5f5f5] border-[#f5f5f5]'
                : 'bg-[#f5f5f5] text-[#090909] border-[#090909]'
            }`}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={isRu ? 'Анонсы и уведомления' : 'Announcements & notifications'}
          className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-[68px] sm:top-[calc(100%+10px)] sm:w-[380px] bg-[#0c0c0c] border border-white/25 shadow-2xl z-50 animate-panel-enter flex flex-col max-h-[min(520px,calc(100vh-96px))]"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-white/12 flex items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-[#f5f5f5]">
                {isRu ? 'Анонсы' : 'Announcements'}
              </h2>
              <p className="text-[11px] font-mono text-neutral-400 tabular-nums">
                {unreadCount > 0
                  ? isRu ? `Новых: ${unreadCount}` : `Unread: ${unreadCount}`
                  : isRu ? 'Всё прочитано' : 'All caught up'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="text-[11px] text-neutral-300 hover:text-[#f5f5f5] underline underline-offset-4 cursor-pointer whitespace-nowrap"
                >
                  {isRu ? 'Прочитать все' : 'Mark all read'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 text-neutral-400 hover:text-[#f5f5f5] cursor-pointer"
                aria-label={isRu ? 'Закрыть анонсы' : 'Close announcements'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Filter Strip (shown for signed-in players who have both feeds) */}
          {isSignedIn && (
            <div className="grid grid-cols-3 border-b border-white/10 shrink-0 text-xs">
              {(
                [
                  { id: 'all', label: isRu ? 'Все' : 'All' },
                  { id: 'personal', label: isRu ? 'Личные' : 'Personal' },
                  { id: 'global', label: isRu ? 'Общие' : 'Global' },
                ] as { id: FeedFilter; label: string }[]
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`h-9 transition-colors cursor-pointer border-b-2 ${
                      active
                        ? 'text-[#f5f5f5] border-[#f5f5f5] font-medium bg-white/[0.03]'
                        : 'text-neutral-400 border-transparent hover:text-[#f5f5f5]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Body */}
          <div className="overflow-y-auto divide-y divide-white/10 flex-1">
            {loading && notifications.length === 0 ? (
              <div className="p-6 space-y-3">
                <div className="h-10 bg-white/5 animate-pulse" />
                <div className="h-10 bg-white/5 animate-pulse" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-6 py-12 text-center space-y-1.5">
                <p className="text-sm text-neutral-300">
                  {isRu ? 'Пока нет анонсов' : 'No announcements yet'}
                </p>
                <p className="text-xs text-neutral-500">
                  {isSignedIn
                    ? isRu
                      ? 'Здесь появятся новости листа и статусы ваших заявок.'
                      : 'List updates and your submission statuses will appear here.'
                    : isRu
                      ? 'Войдите через Discord или Google, чтобы получать и личные уведомления.'
                      : 'Sign in with Discord or Google to receive personal notifications too.'}
                </p>
              </div>
            ) : (
              filtered.map((item) => {
                const isRead = isItemRead(item);
                return (
                  <div
                    key={item.id}
                    onClick={() => {
                      if (!isRead) onMarkOneRead(item);
                    }}
                    className={`p-4 flex items-start gap-3 transition-colors cursor-pointer ${
                      isRead
                        ? 'hover:bg-white/[0.03] border-l-2 border-transparent'
                        : 'bg-white/[0.045] hover:bg-white/[0.07] border-l-2 border-[#f5f5f5]'
                    }`}
                  >
                    <div
                      className={`w-7 h-7 border shrink-0 flex items-center justify-center mt-0.5 ${
                        isRead
                          ? 'border-white/12 text-neutral-400 bg-[#090909]'
                          : 'border-white/35 text-[#f5f5f5] bg-[#141414]'
                      }`}
                    >
                      <NotificationIcon kind={item.kind} />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-neutral-500">
                        <span>
                          {item.scope === 'personal'
                            ? isRu ? 'Личное' : 'Personal'
                            : isRu ? 'Анонс' : 'Announcement'}
                        </span>
                        <span className="tabular-nums shrink-0">
                          {formatRelativeTime(item, isRu)}
                        </span>
                      </div>
                      <div
                        className={`text-xs leading-snug break-words ${
                          isRead ? 'text-neutral-300 font-medium' : 'text-[#f5f5f5] font-semibold'
                        }`}
                      >
                        {item.title}
                      </div>
                      {item.body && (
                        <p className="text-[11px] text-neutral-400 leading-relaxed break-words">
                          {item.body}
                        </p>
                      )}
                    </div>

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteNotification(item.id);
                        }}
                        title={isRu ? 'Удалить уведомление' : 'Delete notification'}
                        aria-label={isRu ? 'Удалить уведомление' : 'Delete notification'}
                        className="p-1.5 text-neutral-500 hover:text-[#f5f5f5] transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
