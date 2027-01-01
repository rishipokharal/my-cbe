import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { CBEProvider, useCBE } from './context/CBEContext';
import { AppShell } from './components/layout/AppShell';
import { AuthModal } from './components/ui/AuthModal';
import { GooFilterDefs } from './components/ui/LiquidSwitch';
import { ToastViewport } from './components/ui/Toast';
import { DashboardPage } from './pages/DashboardPage';
import { formatBrandName, normalizeEnabledModules } from './lib/defaults';
import { readReduceMotion } from './lib/motion';
import type { NavRoute } from './types/cbe';

// Keep Dashboard eager for instant first paint; code-split all secondary pages & overlays
const DailyTrackerPage = lazy(() =>
  import('./pages/DailyTrackerPage').then((m) => ({
    default: m.DailyTrackerPage,
  }))
);
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then((m) => ({ default: m.HistoryPage }))
);
const ProgressPage = lazy(() =>
  import('./pages/ProgressPage').then((m) => ({ default: m.ProgressPage }))
);
const ActivitiesPage = lazy(() =>
  import('./pages/ActivitiesPage').then((m) => ({ default: m.ActivitiesPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);

const CommandPalette = lazy(() =>
  import('./components/ui/CommandPalette').then((m) => ({
    default: m.CommandPalette,
  }))
);
const FocusTimerModal = lazy(() =>
  import('./components/ui/FocusTimerModal').then((m) => ({
    default: m.FocusTimerModal,
  }))
);
const NightlyShutdownModal = lazy(() =>
  import('./components/ui/NightlyShutdownModal').then((m) => ({
    default: m.NightlyShutdownModal,
  }))
);
const PersonalizeModal = lazy(() =>
  import('./components/ui/PersonalizeModal').then((m) => ({
    default: m.PersonalizeModal,
  }))
);

const VALID_ROUTES = new Set<NavRoute>([
  'dashboard',
  'tracker',
  'history',
  'analytics',
  'reports',
  'activities',
  'settings',
]);

function PageLoadingFallback() {
  return (
    <div className="space-y-4" role="status" aria-live="polite">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="surface-card p-5">
          <div className="skeleton-shimmer h-40 w-full" />
        </div>
        <div className="surface-card p-5">
          <div className="skeleton-shimmer h-40 w-full" />
        </div>
      </div>
      <div className="surface-card p-5">
        <div className="skeleton-shimmer h-28 w-full" />
      </div>
      <span className="sr-only">Loading view…</span>
    </div>
  );
}

function AppRouter() {
  const { ready, route, setRoute, settings, entriesMap, todayKey } = useCBE();
  const modules = normalizeEnabledModules(
    settings.enabledModules,
    settings.lichessUsername
  );
  const [commandOpen, setCommandOpen] = useState(false);
  const [timerOpen, setTimerOpen] = useState(false);
  const [shutdownOpen, setShutdownOpen] = useState(false);
  const [personalizeOpen, setPersonalizeOpen] = useState(false);

  const openCommandPalette = useCallback(() => setCommandOpen(true), []);
  const closeCommandPalette = useCallback(() => setCommandOpen(false), []);
  const openFocusTimer = useCallback(() => setTimerOpen(true), []);
  const closeFocusTimer = useCallback(() => setTimerOpen(false), []);
  const openShutdown = useCallback(() => setShutdownOpen(true), []);
  const closeShutdown = useCallback(() => setShutdownOpen(false), []);
  const openPersonalize = useCallback(() => setPersonalizeOpen(true), []);
  const closePersonalize = useCallback(() => setPersonalizeOpen(false), []);

  // Apply saved Reduce Motion preference before first interaction
  useEffect(() => {
    document.documentElement.dataset.motion = readReduceMotion()
      ? 'reduced'
      : 'full';
  }, []);

  // Support PWA manifest shortcut URLs like /?route=tracker
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('route') as NavRoute | null;
    if (requested && VALID_ROUTES.has(requested)) {
      setRoute(requested);
      const url = new URL(window.location.href);
      url.searchParams.delete('route');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  }, [setRoute]);

  // Gentle once-per-day browser reminder when today isn't logged yet
  useEffect(() => {
    if (!ready || !settings.reminderEnabled) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }
    const targetTime = settings.reminderTime || '22:00';
    const check = () => {
      if (entriesMap.has(todayKey)) return;
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      if (hhmm < targetTime) return;
      const storageKey = `rishi_cbe_reminded_${todayKey}`;
      try {
        if (localStorage.getItem(storageKey)) return;
        localStorage.setItem(storageKey, '1');
      } catch {
        return;
      }
      new Notification(`${formatBrandName(settings.userName)} — Nightly Check-in`, {
        body: 'Ready to log today and close your rings?',
        icon: '/icons/icon-192.png',
      });
    };
    check();
    const id = window.setInterval(check, 60_000);
    return () => window.clearInterval(id);
  }, [ready, settings.reminderEnabled, settings.reminderTime, settings.userName, entriesMap, todayKey]);

  // Global Cmd/Ctrl + K command palette shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--text-secondary)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-9 h-9 rounded-full border-2 border-[var(--border-subtle)] border-t-[#22c55e] animate-spin" />
          <span className="text-xs tracking-wide">
            Loading {formatBrandName(settings.userName)}…
          </span>
        </div>
      </div>
    );
  }

  const focusTimerAction = modules.focusTimer ? openFocusTimer : undefined;
  const shutdownAction = modules.nightlyCheckin ? openShutdown : undefined;

  const page = (() => {
    switch (route) {
      case 'dashboard':
        return (
          <DashboardPage
            onOpenFocusTimer={focusTimerAction}
            onOpenShutdown={shutdownAction}
            onOpenPersonalize={openPersonalize}
          />
        );
      case 'tracker':
        return <DailyTrackerPage />;
      case 'history':
        return <HistoryPage />;
      case 'analytics':
        return <ProgressPage activeTab="trends" />;
      case 'reports':
        return <ProgressPage activeTab="week" />;
      case 'activities':
        return <ActivitiesPage onOpenPersonalize={openPersonalize} />;
      case 'settings':
        return <SettingsPage onOpenPersonalize={openPersonalize} />;
      default:
        return (
          <DashboardPage
            onOpenFocusTimer={focusTimerAction}
            onOpenShutdown={shutdownAction}
            onOpenPersonalize={openPersonalize}
          />
        );
    }
  })();

  return (
    <>
      <AppShell
        onOpenCommandPalette={openCommandPalette}
        onOpenFocusTimer={focusTimerAction}
        onOpenShutdown={shutdownAction}
      >
        <Suspense fallback={<PageLoadingFallback />}>{page}</Suspense>
      </AppShell>

      {commandOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            open={commandOpen}
            onClose={closeCommandPalette}
            onOpenFocusTimer={focusTimerAction}
            onOpenShutdown={shutdownAction}
          />
        </Suspense>
      )}
      {timerOpen && (
        <Suspense fallback={null}>
          <FocusTimerModal open={timerOpen} onClose={closeFocusTimer} />
        </Suspense>
      )}
      {shutdownOpen && (
        <Suspense fallback={null}>
          <NightlyShutdownModal open={shutdownOpen} onClose={closeShutdown} />
        </Suspense>
      )}
      {personalizeOpen && (
        <Suspense fallback={null}>
          <PersonalizeModal open={personalizeOpen} onClose={closePersonalize} />
        </Suspense>
      )}
    </>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <CBEProvider>
          <GooFilterDefs />
          <AppRouter />
          <AuthModal />
          <ToastViewport />
        </CBEProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
