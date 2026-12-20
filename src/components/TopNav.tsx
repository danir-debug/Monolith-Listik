import type { User } from 'firebase/auth';
import { useI18n } from '../lib/i18n';
import type { AppNotification, PanelTab, UserProfile } from '../types/models';
import { DiscordIcon } from './DiscordIcon';
import { LogoMark } from './LogoMark';
import { NotificationBell } from './NotificationBell';

interface TopNavProps {
  activeTab: PanelTab;
  onSelectTab: (tab: PanelTab) => void;
  authUser: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isAdmin: boolean;
  onSignIn: () => void;
  signingIn: boolean;
  notifications: AppNotification[];
  readGlobalIds: Set<string>;
  notificationsLoading: boolean;
  onRefreshNotifications: () => void;
  onMarkNotificationRead: (item: AppNotification) => void;
  onMarkAllNotificationsRead: () => void;
  onDeleteNotification: (id: string) => void;
  isDiscordAuthUser?: boolean;
  discordFallbackHandle?: string | null;
}

export function TopNav({
  activeTab,
  onSelectTab,
  authUser,
  profile,
  authReady,
  isAdmin,
  onSignIn,
  signingIn,
  notifications,
  readGlobalIds,
  notificationsLoading,
  onRefreshNotifications,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onDeleteNotification,
  isDiscordAuthUser = false,
  discordFallbackHandle,
}: TopNavProps) {
  const { lang, setLang, toggleLang, isRu } = useI18n();

  const navItems: { id: PanelTab; label: string }[] = [
    { id: 'list', label: 'Main List' },
    { id: 'open_ver', label: 'Open ver' },
    { id: 'leaderboard', label: isRu ? 'Лидерборд' : 'Leaderboard' },
    ...(isAdmin ? [{ id: 'admin' as PanelTab, label: 'Admin' }] : []),
  ];

  const isProfileActive = activeTab === 'profile';

  return (
    <header className="sticky top-0 z-40 bg-[#090909]/92 backdrop-blur-md border-b border-white/12">
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="h-16 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => onSelectTab('list')}
            className="flex items-center gap-2.5 text-[#f5f5f5] hover:opacity-80 transition-opacity cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white focus-visible:outline-offset-4"
          >
            <LogoMark className="w-5 h-5 shrink-0" />
            <span className="font-display text-sm sm:text-[15px] font-semibold tracking-tight">
              Monolith List
            </span>
          </button>

          {/* Zone 2: Single-line nav links (desktop) — Profile opens via handle button */}
          <nav
            aria-label={isRu ? 'Основная навигация' : 'Main navigation'}
            className="hidden md:flex items-center gap-8"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`relative py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white focus-visible:outline-offset-4 ${
                    isActive
                      ? 'text-[#f5f5f5]'
                      : 'text-neutral-400 hover:text-[#f5f5f5]'
                  }`}
                >
                  {item.label}
                  <span
                    className={`absolute left-0 right-0 -bottom-[17px] h-[2px] bg-[#f5f5f5] transition-opacity duration-200 ${
                      isActive ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Language switcher + Announcements bell + Account handle button (opens Profile) */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Compact mobile toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="sm:hidden h-[34px] px-2.5 border border-white/20 text-[11px] font-mono font-medium text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909] transition-colors cursor-pointer whitespace-nowrap"
              title={isRu ? 'Switch to English' : 'Переключить на русский'}
              aria-label={isRu ? 'Switch to English' : 'Переключить на русский'}
            >
              {lang === 'ru' ? 'RU' : 'EN'}
            </button>
            {/* Desktop segmented RU / EN toggle */}
            <div
              className="hidden sm:inline-flex items-center h-[34px] border border-white/20 bg-[#0d0d0d] shrink-0"
              role="group"
              aria-label={isRu ? 'Язык интерфейса' : 'Interface language'}
            >
              <button
                type="button"
                onClick={() => setLang('ru')}
                aria-pressed={lang === 'ru'}
                className={`h-full px-2 text-[11px] font-mono font-medium transition-colors cursor-pointer ${
                  lang === 'ru'
                    ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                    : 'text-neutral-400 hover:text-[#f5f5f5]'
                }`}
              >
                RU
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`h-full px-2 text-[11px] font-mono font-medium transition-colors cursor-pointer border-l border-white/15 ${
                  lang === 'en'
                    ? 'bg-[#f5f5f5] text-[#090909] font-semibold'
                    : 'text-neutral-400 hover:text-[#f5f5f5]'
                }`}
              >
                EN
              </button>
            </div>

            <NotificationBell
              notifications={notifications}
              readGlobalIds={readGlobalIds}
              isSignedIn={Boolean(authUser)}
              isAdmin={isAdmin}
              loading={notificationsLoading}
              onRefresh={onRefreshNotifications}
              onMarkOneRead={onMarkNotificationRead}
              onMarkAllRead={onMarkAllNotificationsRead}
              onDeleteNotification={onDeleteNotification}
            />
            {!authReady ? (
              <div className="h-9 w-24 bg-white/5 border border-white/10" />
            ) : !authUser ? (
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="h-[34px] px-3.5 sm:px-4 text-xs font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white disabled:opacity-60 transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white focus-visible:outline-offset-2"
              >
                <DiscordIcon className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {signingIn
                    ? isRu ? 'Вход...' : 'Signing in...'
                    : isRu ? 'Войти' : 'Sign in'}
                </span>
              </button>
            ) : profile ? (
              <button
                type="button"
                onClick={() => onSelectTab('profile')}
                aria-current={isProfileActive ? 'page' : undefined}
                className={`px-3 sm:px-3.5 py-2 text-xs font-mono font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 max-w-[140px] sm:max-w-[180px] truncate focus-visible:outline-1 focus-visible:outline-white focus-visible:outline-offset-2 ${
                  isProfileActive
                    ? 'bg-[#f5f5f5] text-[#090909] border-[#f5f5f5]'
                    : 'border-white/25 text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909]'
                }`}
                title={isRu ? 'Открыть профиль' : 'Open profile'}
              >
                {profile.discordHandle}
              </button>
            ) : isDiscordAuthUser ? (
              <button
                type="button"
                onClick={() => onSelectTab('profile')}
                aria-current={isProfileActive ? 'page' : undefined}
                className={`px-3 sm:px-3.5 py-2 text-xs font-mono font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 max-w-[140px] sm:max-w-[180px] truncate focus-visible:outline-1 focus-visible:outline-white focus-visible:outline-offset-2 ${
                  isProfileActive
                    ? 'bg-[#f5f5f5] text-[#090909] border-[#f5f5f5]'
                    : 'border-white/25 text-[#f5f5f5] hover:bg-[#f5f5f5] hover:text-[#090909]'
                }`}
                title={isRu ? 'Открыть профиль' : 'Open profile'}
              >
                {discordFallbackHandle || 'Discord'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSelectTab('profile')}
                className="px-3 sm:px-4 py-2 text-xs font-semibold bg-[#f5f5f5] text-[#090909] hover:bg-white transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-1 focus-visible:outline-white focus-visible:outline-offset-2"
              >
                {isRu ? 'Привязать Discord' : 'Link Discord'}
              </button>
            )}
          </div>
        </div>

        {/* Compact mobile panel selector inside header */}
        <nav
          aria-label={isRu ? 'Мобильная навигация' : 'Mobile navigation'}
          className={`md:hidden grid border-t border-white/10 ${
            isAdmin ? 'grid-cols-4' : 'grid-cols-3'
          }`}
        >
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`h-11 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap border-b-2 ${
                  isActive
                    ? 'text-[#f5f5f5] border-[#f5f5f5]'
                    : 'text-neutral-400 border-transparent hover:text-[#f5f5f5]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
