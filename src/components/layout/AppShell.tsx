import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Calculator,
  CalendarRange,
  Cloud,
  CloudOff,
  Command,
  Flame,
  History,
  LayoutDashboard,
  Loader2,
  Menu,
  MoonStar,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Timer,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCBE } from '../../context/CBEContext';
import type { NavRoute } from '../../types/cbe';
import { cn } from '../../lib/cn';
import { formatFullDate } from '../../lib/dates';
import { formatBrandName } from '../../lib/defaults';
import { Button } from '../ui/Button';

interface NavItem {
  id: NavRoute;
  label: string;
  shortLabel: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
  subtitle: string;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    shortcut: '1',
    icon: LayoutDashboard,
    subtitle: 'Daily snapshot & weekly momentum',
  },
  {
    id: 'tracker',
    label: 'Daily Tracker',
    shortLabel: 'Tracker',
    shortcut: '2',
    icon: Calculator,
    subtitle: 'Log activities & compute one CBE score',
  },
  {
    id: 'history',
    label: 'History',
    shortLabel: 'History',
    shortcut: '3',
    icon: History,
    subtitle: 'Browse, edit, search & manage saved days',
  },
  {
    id: 'analytics',
    label: 'Analytics',
    shortLabel: 'Analytics',
    shortcut: '4',
    icon: BarChart3,
    subtitle: 'Trends, breakdowns & consistency heatmap',
  },
  {
    id: 'reports',
    label: 'Weekly Reports',
    shortLabel: 'Reports',
    shortcut: '5',
    icon: CalendarRange,
    subtitle: 'Weekly scorecard & 1–5% next target',
  },
  {
    id: 'activities',
    label: 'Activities & Point Settings',
    shortLabel: 'Activities',
    shortcut: '6',
    icon: SlidersHorizontal,
    subtitle: 'Customize positive & negative point values',
  },
  {
    id: 'settings',
    label: 'Settings',
    shortLabel: 'Settings',
    shortcut: '7',
    icon: Settings,
    subtitle: 'Goals, backups, import/export & preferences',
  },
];

interface AppShellProps {
  children: React.ReactNode;
  onOpenCommandPalette?: () => void;
  onOpenFocusTimer?: () => void;
  onOpenShutdown?: () => void;
}

export function AppShell({
  children,
  onOpenCommandPalette,
  onOpenFocusTimer,
  onOpenShutdown,
}: AppShellProps) {
  const {
    configured: cloudConfigured,
    user,
    syncStatus,
    openAuthModal,
  } = useAuth();
  const {
    todayKey,
    route,
    setRoute,
    settings,
    streakStats,
    openTrackerForDate,
  } = useCBE();
  const brandName = formatBrandName(settings.userName);
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((n) => n.id === route) ?? NAV_ITEMS[0];

  // Lock body scroll while mobile drawer is open & close on Escape
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen]);

  // Global single-key navigation shortcuts (1-7)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        const tag = target.tagName;
        if (
          tag === 'INPUT' ||
          tag === 'TEXTAREA' ||
          tag === 'SELECT' ||
          target.isContentEditable
        ) {
          return;
        }
        // Don't switch pages while a modal dialog is open
        if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
          return;
        }
      }

      const num = Number(e.key);
      if (num >= 1 && num <= NAV_ITEMS.length) {
        e.preventDefault();
        setRoute(NAV_ITEMS[num - 1].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setRoute]);

  const handleNav = (id: NavRoute) => {
    setRoute(id);
    setMobileOpen(false);
  };

  const SidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="flex items-center justify-between px-4 py-5 border-b border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-3 text-left cursor-pointer group"
        >
          <div className="w-9 h-9 rounded-xl bg-black border border-white/10 flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(48,209,88,0.16)] group-hover:border-white/25 transition-colors">
            <svg width="24" height="24" viewBox="0 0 28 28" fill="none" aria-hidden="true">
              <circle cx="14" cy="14" r="10.5" stroke="rgba(48,209,88,0.2)" strokeWidth="2.4" />
              <circle cx="14" cy="14" r="10.5" stroke="#30d158" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="50 18" transform="rotate(-90 14 14)" />
              <circle cx="14" cy="14" r="7.2" stroke="rgba(50,173,230,0.2)" strokeWidth="2.2" />
              <circle cx="14" cy="14" r="7.2" stroke="#32ade6" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="34 12" transform="rotate(-90 14 14)" />
              <circle cx="14" cy="14" r="4.1" stroke="rgba(191,90,242,0.22)" strokeWidth="2" />
              <circle cx="14" cy="14" r="4.1" stroke="#bf5af2" strokeWidth="2" strokeLinecap="round" strokeDasharray="19 8" transform="rotate(-90 14 14)" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-[var(--text-primary)] leading-tight truncate">
              {brandName}
            </div>
            <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
              Performance Tracker
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden w-10 h-10 -mr-1.5 flex items-center justify-center rounded-xl text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 min-h-[42px] rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer text-left',
                active
                  ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] border border-[var(--border-strong)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/60 border border-transparent'
              )}
            >
              <Icon
                className={cn(
                  'w-4 h-4 shrink-0 transition-colors',
                  active ? 'text-[var(--positive)]' : 'text-[var(--text-muted)]'
                )}
              />
              <span className="truncate flex-1">{item.label}</span>
              <span className="hidden lg:inline-flex items-center justify-center text-[10px] font-medium text-[var(--text-muted)] bg-[var(--bg-card)] border border-[var(--border-subtle)] rounded px-1.5 py-0.5 tabular-nums">
                {item.shortcut}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Bottom Quick Ritual, Cloud Sync Account & Storage Status */}
      <div className="p-3 border-t border-[var(--border-subtle)] space-y-2 pb-safe">
        {cloudConfigured && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              if (user) {
                handleNav('settings');
              } else {
                openAuthModal();
              }
            }}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[42px] rounded-xl text-xs font-medium bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-2 min-w-0">
              {syncStatus === 'syncing' ? (
                <Loader2 className="w-4 h-4 text-[var(--cat-study)] animate-spin shrink-0" />
              ) : syncStatus === 'offline' || syncStatus === 'error' ? (
                <CloudOff className="w-4 h-4 text-[var(--amber)] shrink-0" />
              ) : (
                <Cloud
                  className={cn(
                    'w-4 h-4 shrink-0',
                    user ? 'text-[var(--positive)]' : 'text-[var(--cat-study)]'
                  )}
                />
              )}
              <div className="min-w-0">
                <div className="text-[var(--text-primary)] truncate">
                  {user ? user.email : 'Sign in to sync'}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  {user
                    ? syncStatus === 'syncing'
                      ? 'Syncing devices…'
                      : syncStatus === 'offline'
                        ? 'Offline • cached locally'
                        : syncStatus === 'error'
                          ? 'Sync retry needed'
                          : 'Cloud synced'
                    : 'Phone + laptop account'}
                </div>
              </div>
            </div>
            {user && (
              <span
                className={cn(
                  'w-2 h-2 rounded-full shrink-0',
                  syncStatus === 'synced'
                    ? 'bg-[var(--positive)]'
                    : syncStatus === 'syncing'
                      ? 'bg-[var(--cat-study)]'
                      : 'bg-[var(--amber)]'
                )}
              />
            )}
          </button>
        )}
        {onOpenShutdown && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onOpenShutdown();
            }}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 min-h-[42px] rounded-xl text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <MoonStar className="w-4 h-4 text-[var(--amber)] shrink-0" />
            <span className="truncate">Nightly Shutdown</span>
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Skip to main content link for keyboard/screen-reader users */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:px-4 focus:py-2 focus:rounded-xl focus:bg-[var(--text-primary)] focus:text-[var(--bg-canvas)] focus:text-sm focus:font-semibold focus:shadow-lg"
      >
        Skip to main content
      </a>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 lg:left-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] z-30">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-[var(--bg-sidebar)] border-r border-[var(--border-strong)] h-full shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-72">
        {/* Sticky Frosted Glass Top Header */}
        <header className="sticky top-0 z-20 h-16 glass-chrome border-b border-[var(--border-subtle)] px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-10 h-10 -ml-1 flex items-center justify-center shrink-0 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold tracking-tight truncate">
                <span className="sm:hidden">{activeNav.shortLabel}</span>
                <span className="hidden sm:inline">{activeNav.label}</span>
              </h1>
              <p className="hidden sm:block text-xs text-[var(--text-muted)] truncate">
                {route === 'dashboard'
                  ? formatFullDate(todayKey)
                  : activeNav.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div
              className={cn(
                'hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border tabular-nums',
                streakStats.currentStreak > 0
                  ? 'bg-[var(--positive-soft)] text-[var(--positive)] border-[var(--positive-border)]'
                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
              )}
              title={`Current streak: ${streakStats.currentStreak} day(s). Longest: ${streakStats.longestStreak} day(s).`}
            >
              <Flame className="w-3.5 h-3.5" />
              {streakStats.currentStreak}d streak
            </div>

            {onOpenCommandPalette && (
              <>
                {/* Desktop Command Palette Trigger */}
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  aria-label="Open command palette"
                  title="Command Palette (Ctrl/Cmd + K)"
                  className="hidden sm:inline-flex items-center gap-2 h-9 px-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">Commands</span>
                  <kbd className="inline-flex items-center gap-0.5 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                    <Command className="w-2.5 h-2.5" />K
                  </kbd>
                </button>
                {/* Mobile Command Palette Icon */}
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  aria-label="Open command palette"
                  className="sm:hidden w-10 h-10 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                </button>
              </>
            )}

            {onOpenFocusTimer && (
              <button
                type="button"
                onClick={onOpenFocusTimer}
                aria-label="Open focus timer"
                title="Focus Timer"
                className="w-10 h-10 sm:w-9 sm:h-9 flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-card)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <Timer className="w-4 h-4" />
              </button>
            )}

            <Button
              variant="positive"
              size="sm"
              onClick={() => openTrackerForDate(todayKey)}
              className="px-2.5 sm:px-3"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="sm:hidden">Log</span>
              <span className="hidden sm:inline">Log Today</span>
            </Button>
          </div>
        </header>

        {/* Page Content */}
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            'flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 focus:outline-none',
            route === 'tracker' ? 'pb-14' : 'pb-28 lg:pb-14'
          )}
        >
          <div key={route} className="animate-page">
            {children}
          </div>
        </main>

        {/* Apple Health / Fitbit-style Frosted Mobile Bottom Tab Bar */}
        {route !== 'tracker' && (
          <nav
            aria-label="Mobile quick navigation"
            className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-chrome border-t border-[var(--border-subtle)] pb-safe"
          >
            <div className="grid grid-cols-5 h-16 max-w-lg mx-auto px-1">
              {(
                [
                  { id: 'dashboard' as NavRoute, label: 'Summary', icon: LayoutDashboard },
                  { id: 'tracker' as NavRoute, label: 'Log', icon: Calculator },
                  { id: 'analytics' as NavRoute, label: 'Trends', icon: BarChart3 },
                  { id: 'reports' as NavRoute, label: 'Reports', icon: CalendarRange },
                ] as const
              ).map((tab) => {
                const TabIcon = tab.icon;
                const active = route === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleNav(tab.id)}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold tracking-tight transition-colors cursor-pointer',
                      active
                        ? 'text-[var(--positive)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    )}
                  >
                    <TabIcon className="w-5 h-5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                aria-label="More navigation options"
                className={cn(
                  'flex flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-semibold tracking-tight transition-colors cursor-pointer',
                  route === 'history' || route === 'activities' || route === 'settings'
                    ? 'text-[var(--positive)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                )}
              >
                <Menu className="w-5 h-5" />
                <span>More</span>
              </button>
            </div>
          </nav>
        )}
      </div>
    </div>
  );
}
