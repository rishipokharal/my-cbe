import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Cloud,
  CloudOff,
  Database,
  FileJson,
  FileSpreadsheet,
  Loader2,
  LogOut,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCBE } from '../context/CBEContext';
import type { EnabledModules, StreakRule } from '../types/cbe';
import {
  exportAsCSV,
  exportAsJSON,
  parseImportFile,
  type ParsedImportResult,
} from '../lib/exportImport';
import { cn } from '../lib/cn';
import { formatBrandName, normalizeEnabledModules } from '../lib/defaults';
import { useReduceMotion } from '../lib/motion';
import { getPresetLabel } from '../lib/presets';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { LiquidSwitch } from '../components/ui/LiquidSwitch';
import { Modal } from '../components/ui/Modal';

interface LichessUserStats {
  username: string;
  url: string;
  gamesCount: number;
  rapidRating?: number;
  blitzRating?: number;
  bulletRating?: number;
  puzzleRating?: number;
  puzzleGames?: number;
}

function updateThemeColorMeta(theme: 'dark' | 'light') {
  const color = theme === 'light' ? '#f2f2f7' : '#000000';
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = color;
}

export function SettingsPage({
  onOpenPersonalize,
}: {
  onOpenPersonalize?: () => void;
} = {}) {
  const {
    settings,
    activities,
    entries,
    weeklySummaries,
    monthlySummaries,
    lastUpdated,
    updateSettings,
    importData,
    clearAllEntries,
    factoryReset,
    syncNow,
    pushToast,
  } = useCBE();
  const {
    configured: cloudConfigured,
    user,
    syncStatus,
    lastCloudSync,
    openAuthModal,
    signOut,
  } = useAuth();
  const modules = normalizeEnabledModules(
    settings.enabledModules,
    settings.lichessUsername
  );
  const { reduced: motionReduced, toggle: toggleReduceMotion } =
    useReduceMotion();
  const toggleModule = (key: keyof EnabledModules) => {
    void updateSettings(
      {
        enabledModules: {
          ...modules,
          [key]: !modules[key],
        },
      },
      { silent: true }
    );
  };

  const [userName, setUserName] = useState(settings.userName);
  const [dailyMinTarget, setDailyMinTarget] = useState(
    String(settings.dailyMinTarget)
  );
  const [weeklyTarget, setWeeklyTarget] = useState(
    String(settings.weeklyTarget)
  );
  const [growthPercent, setGrowthPercent] = useState(
    settings.nextWeekGrowthPercent
  );
  const [streakRule, setStreakRule] = useState<StreakRule>(settings.streakRule);
  const [lichessUsername, setLichessUsername] = useState(
    settings.lichessUsername ?? ''
  );
  const [reminderEnabled, setReminderEnabled] = useState(
    Boolean(settings.reminderEnabled)
  );
  const [reminderTime, setReminderTime] = useState(
    settings.reminderTime || '22:00'
  );
  const [lichessLoading, setLichessLoading] = useState(false);
  const [lichessStats, setLichessStats] = useState<LichessUserStats | null>(
    null
  );
  const [lichessError, setLichessError] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmFactory, setConfirmFactory] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<ParsedImportResult | null>(
    null
  );
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');

  useEffect(() => {
    setUserName(settings.userName);
    setDailyMinTarget(String(settings.dailyMinTarget));
    setWeeklyTarget(String(settings.weeklyTarget));
    setGrowthPercent(settings.nextWeekGrowthPercent);
    setStreakRule(settings.streakRule);
    setLichessUsername(settings.lichessUsername ?? '');
    setReminderEnabled(Boolean(settings.reminderEnabled));
    setReminderTime(settings.reminderTime || '22:00');
  }, [settings]);

  useEffect(() => {
    updateThemeColorMeta(settings.theme);
  }, [settings.theme]);

  const handleToggleReminder = async (nextEnabled: boolean) => {
    if (nextEnabled && typeof Notification !== 'undefined') {
      if (Notification.permission === 'default') {
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          pushToast({
            title: 'Notifications blocked',
            description: 'Allow notifications in your browser to receive nightly nudges.',
            variant: 'error',
          });
          return;
        }
      } else if (Notification.permission === 'denied') {
        pushToast({
          title: 'Notifications blocked',
          description: 'Enable site notifications in browser settings.',
          variant: 'error',
        });
        return;
      }
    }
    setReminderEnabled(nextEnabled);
    await updateSettings({
      reminderEnabled: nextEnabled,
      reminderTime,
    });
  };

  const handleSaveProfileAndGoals = async (e: React.FormEvent) => {
    e.preventDefault();
    const dm = Math.max(1, Math.round(Number(dailyMinTarget) || 10));
    const wt = Math.max(1, Math.round(Number(weeklyTarget) || 70));
    await updateSettings({
      userName: userName.trim() || 'Rishi',
      dailyMinTarget: dm,
      weeklyTarget: wt,
      nextWeekGrowthPercent: growthPercent,
      streakRule,
      lichessUsername: lichessUsername.trim() || undefined,
    });
  };

  const handlePullLichess = async () => {
    const handle = lichessUsername.trim();
    if (!handle) {
      setLichessError('Enter a Lichess username first.');
      setLichessStats(null);
      return;
    }
    setLichessLoading(true);
    setLichessError('');
    try {
      const res = await fetch(
        `https://lichess.org/api/user/${encodeURIComponent(handle)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (res.status === 404) {
        setLichessStats(null);
        setLichessError(`Lichess user "${handle}" was not found.`);
        return;
      }
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        username?: string;
        url?: string;
        count?: { all?: number };
        perfs?: {
          rapid?: { rating?: number };
          blitz?: { rating?: number };
          bullet?: { rating?: number };
          puzzle?: { rating?: number; games?: number };
        };
      };
      setLichessStats({
        username: data.username ?? handle,
        url: data.url ?? `https://lichess.org/@/${encodeURIComponent(handle)}`,
        gamesCount: data.count?.all ?? 0,
        rapidRating: data.perfs?.rapid?.rating,
        blitzRating: data.perfs?.blitz?.rating,
        bulletRating: data.perfs?.bullet?.rating,
        puzzleRating: data.perfs?.puzzle?.rating,
        puzzleGames: data.perfs?.puzzle?.games,
      });
      if (handle !== (settings.lichessUsername ?? '')) {
        await updateSettings({ lichessUsername: handle });
      }
      pushToast({
        title: 'Lichess profile synced',
        description: `Loaded ratings for ${data.username ?? handle}.`,
        variant: 'success',
      });
    } catch {
      setLichessStats(null);
      setLichessError(
        'Could not reach Lichess (you may be offline, rate-limited, or blocked by browser/CORS policy).'
      );
    } finally {
      setLichessLoading(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseImportFile(file.name, text, activities);
      setImportPreview(parsed);
      setImportMode('merge');
    } catch (err) {
      pushToast({
        title: 'Import failed',
        description:
          err instanceof Error ? err.message : 'Invalid file format.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Cloud Account & Multi-Device Sync */}
      {cloudConfigured && (
        <section className="surface-card p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={cn(
                  'w-10 h-10 rounded-full flex items-center justify-center shrink-0',
                  user
                    ? 'bg-[var(--positive-soft)] text-[var(--positive)]'
                    : 'bg-[var(--cat-study-soft)] text-[var(--cat-study)]'
                )}
              >
                {syncStatus === 'syncing' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : syncStatus === 'offline' || syncStatus === 'error' ? (
                  <CloudOff className="w-5 h-5" />
                ) : (
                  <Cloud className="w-5 h-5" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-semibold">
                    Account &amp; Multi-Device Cloud Sync
                  </h2>
                  {user ? (
                    <Badge
                      variant={
                        syncStatus === 'synced'
                          ? 'positive'
                          : syncStatus === 'error'
                            ? 'negative'
                            : 'amber'
                      }
                    >
                      {syncStatus === 'syncing'
                        ? 'Syncing…'
                        : syncStatus === 'synced'
                          ? 'Synced'
                          : syncStatus === 'offline'
                            ? 'Offline'
                            : 'Retry needed'}
                    </Badge>
                  ) : (
                    <Badge variant="neutral">Local only</Badge>
                  )}
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">
                  {user ? (
                    <>
                      Signed in as{' '}
                      <strong className="text-[var(--text-primary)]">
                        {user.email}
                      </strong>
                      . Scores, streaks, activities, and goals sync live between your phone and laptop.
                    </>
                  ) : (
                    'Sign in with the same email & password on your phone and laptop to sync every score, streak, and goal automatically in real time.'
                  )}
                </p>
                {user && lastCloudSync && (
                  <p className="text-[11px] text-[var(--text-muted)] mt-1 tabular-nums">
                    Last cloud sync: {new Date(lastCloudSync).toLocaleString()}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {user ? (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void syncNow()}
                    disabled={syncStatus === 'syncing'}
                  >
                    <RefreshCw
                      className={cn(
                        'w-3.5 h-3.5',
                        syncStatus === 'syncing' && 'animate-spin'
                      )}
                    />
                    Sync Now
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      void signOut();
                      pushToast({
                        title: 'Signed out',
                        description: 'Your data stays safely in the cloud. Local view cleared for the next account.',
                        variant: 'info',
                      });
                    }}
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </Button>
                </>
              ) : (
                <Button variant="positive" size="sm" onClick={openAuthModal}>
                  <Cloud className="w-3.5 h-3.5" />
                  Sign In / Create Account
                </Button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Profile & Goals */}
      <form
        onSubmit={handleSaveProfileAndGoals}
        className="surface-card p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Profile, Goals & Streaks</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Customize targets and what counts as a completed day
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label
              htmlFor="settings-user-name"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Display Name
            </label>
            <input
              id="settings-user-name"
              type="text"
              maxLength={40}
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            />
          </div>
          <div>
            <label
              htmlFor="settings-daily-min"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Daily Minimum Target
            </label>
            <input
              id="settings-daily-min"
              type="number"
              min={1}
              step={1}
              value={dailyMinTarget}
              onChange={(e) => setDailyMinTarget(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="settings-weekly-target"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Weekly Score Target
            </label>
            <input
              id="settings-weekly-target"
              type="number"
              min={1}
              step={1}
              value={weeklyTarget}
              onChange={(e) => setWeeklyTarget(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label
                htmlFor="settings-growth-percent"
                className="font-medium text-[var(--text-secondary)]"
              >
                Next Week Target Increment (1–5%)
              </label>
              <span className="font-semibold text-[var(--positive)] tabular-nums">
                +{growthPercent}%
              </span>
            </div>
            <input
              id="settings-growth-percent"
              type="range"
              min={1}
              max={5}
              step={1}
              value={growthPercent}
              onChange={(e) => setGrowthPercent(Number(e.target.value))}
              className="w-full cursor-pointer"
            />
          </div>

          <div>
            <label
              htmlFor="settings-streak-rule"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Completed Day / Streak Rule
            </label>
            <select
              id="settings-streak-rule"
              value={streakRule}
              onChange={(e) => setStreakRule(e.target.value as StreakRule)}
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            >
              <option value="meets_min">
                CBE Score ≥ Daily Minimum ({Number(dailyMinTarget) || 10} pts)
              </option>
              <option value="any_entry">Any saved daily entry</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <Button type="submit" variant="positive">
            Save Preferences
          </Button>
        </div>
      </form>

      {/* Focus & Interest Presets */}
      {onOpenPersonalize && (
        <section className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--cat-study)]" />
              <h2 className="text-sm font-semibold">Focus &amp; Interest Presets</h2>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Switch your activity set for Student, Creator, Fitness, Coding, Balanced, or a custom blank tracker.
            </p>
            {settings.interestPresets && settings.interestPresets.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {settings.interestPresets.map((pid) => (
                  <Badge key={pid} variant="positive">
                    {getPresetLabel(pid)}
                  </Badge>
                ))}
              </div>
            )}
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenPersonalize}
            className="shrink-0 self-start sm:self-center"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--cat-study)]" />
            Personalize / Switch
          </Button>
        </section>
      )}

      {/* Appearance & Motion */}
      <section className="surface-card p-5 space-y-3.5">
        <div>
          <h2 className="text-sm font-semibold">Appearance &amp; Motion</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Synced with the account menu at the bottom of the sidebar.
          </p>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          <div className="flex items-center justify-between gap-3 py-3 first:pt-1">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Theme
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Switch between OLED Dark and Apple Health Light.
              </div>
            </div>
            <LiquidSwitch
              checked={settings.theme === 'dark'}
              onChange={() =>
                void updateSettings(
                  { theme: settings.theme === 'dark' ? 'light' : 'dark' },
                  { silent: true }
                )
              }
              ariaLabel="Toggle OLED dark theme"
              onLabel="OLED"
              offLabel="Light"
            />
          </div>
          <div className="flex items-center justify-between gap-3 py-3 last:pb-0">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Reduce Motion
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                Turn off slide, pulse, and gooey switch animations (stored locally).
              </div>
            </div>
            <LiquidSwitch
              checked={motionReduced}
              onChange={toggleReduceMotion}
              ariaLabel="Toggle reduce motion"
              onLabel="On"
              offLabel="Off"
            />
          </div>
        </div>
      </section>

      {/* Daily Nightly Reminder */}
      <section className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[var(--amber)]" />
            <h2 className="text-sm font-semibold">Nightly Reminder</h2>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Get a gentle nudge when today hasn&apos;t been logged yet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-center">
          <input
            id="settings-reminder-time"
            type="time"
            aria-label="Reminder time"
            value={reminderTime}
            onChange={(e) => {
              const val = e.target.value;
              setReminderTime(val);
              if (reminderEnabled) {
                void updateSettings({ reminderTime: val });
              }
            }}
            className="h-9 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-primary)] tabular-nums"
          />
          <LiquidSwitch
            checked={reminderEnabled}
            onChange={() => void handleToggleReminder(!reminderEnabled)}
            ariaLabel="Toggle nightly reminder"
            onLabel="On"
            offLabel="Off"
          />
        </div>
      </section>

      {/* Optional Modules & Integrations */}
      <section className="surface-card p-5 space-y-3.5">
        <div>
          <h2 className="text-sm font-semibold">Modules &amp; Integrations</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Turn optional tools on or off so the app stays focused on what you use.
          </p>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {(
            [
              {
                key: 'focusTimer',
                label: 'Focus Timer',
                desc: 'Shows the Focus Timer button in the header, Dashboard & Command Palette.',
              },
              {
                key: 'nightlyCheckin',
                label: 'Nightly Check-in',
                desc: 'Shows the 3-step evening reflection wizard in the sidebar & Dashboard.',
              },
              {
                key: 'wellbeing',
                label: 'Mood & Energy Ratings',
                desc: 'Shows 1–5 mood and energy selectors when logging a day.',
              },
              {
                key: 'chessLichess',
                label: 'Chess & Lichess Integration',
                desc: 'Enables the Lichess rating card and Pull Chess button in Daily Tracker.',
              },
            ] as Array<{ key: keyof EnabledModules; label: string; desc: string }>
          ).map((mod) => {
            const enabled = modules[mod.key];
            return (
              <div
                key={mod.key}
                className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    {mod.label}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {mod.desc}
                  </div>
                </div>
                <LiquidSwitch
                  checked={enabled}
                  onChange={() => toggleModule(mod.key)}
                  ariaLabel={`Toggle ${mod.label}`}
                  onLabel="On"
                  offLabel="Off"
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Optional Lichess Read-Only Sync */}
      {modules.chessLichess && (
      <section className="surface-card p-5 space-y-3.5">
        <div>
          <h2 className="text-sm font-semibold">Lichess</h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Connect your public handle to view chess ratings.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
          <div className="flex-1">
            <label
              htmlFor="settings-lichess-username"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Lichess Handle
            </label>
            <input
              id="settings-lichess-username"
              type="text"
              value={lichessUsername}
              onChange={(e) => setLichessUsername(e.target.value)}
              placeholder="e.g., DrNykterstein"
              className="w-full h-10 px-3 rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] text-sm text-[var(--text-primary)]"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handlePullLichess()}
            disabled={lichessLoading}
            className="h-10 shrink-0"
          >
            {lichessLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            Test / Pull Today&apos;s Chess
          </Button>
        </div>

        {lichessError && (
          <p
            role="alert"
            className="text-xs text-[var(--negative)] bg-[var(--negative-soft)] border border-[var(--negative-border)] rounded-lg px-3 py-2"
          >
            {lichessError}
          </p>
        )}

        {lichessStats && (
          <div className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                @{lichessStats.username}
              </div>
              <Badge variant="neutral">
                {lichessStats.gamesCount.toLocaleString()} total games
              </Badge>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
              <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">Puzzles</div>
                <div className="font-bold text-[var(--positive)]">
                  {lichessStats.puzzleRating ?? '—'}
                </div>
                {typeof lichessStats.puzzleGames === 'number' && (
                  <div className="text-[10px] text-[var(--text-muted)]">
                    {lichessStats.puzzleGames.toLocaleString()} solved
                  </div>
                )}
              </div>
              <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">Rapid</div>
                <div className="font-bold">{lichessStats.rapidRating ?? '—'}</div>
              </div>
              <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">Blitz</div>
                <div className="font-bold">{lichessStats.blitzRating ?? '—'}</div>
              </div>
              <div className="rounded-lg bg-[var(--bg-card)] border border-[var(--border-subtle)] px-2.5 py-2">
                <div className="text-[10px] text-[var(--text-muted)]">Bullet</div>
                <div className="font-bold">{lichessStats.bulletRating ?? '—'}</div>
              </div>
            </div>
          </div>
        )}
      </section>
      )}

      {/* Data Storage & Backup */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[var(--positive)]" />
              <h2 className="text-sm font-semibold">Backups</h2>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-1">
              Export or restore your history anytime.
            </p>
          </div>
          <Badge variant="positive">Active</Badge>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">
              Daily Entries
            </div>
            <div className="text-lg font-bold tabular-nums mt-0.5">
              {entries.length}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">
              Activities
            </div>
            <div className="text-lg font-bold tabular-nums mt-0.5">
              {activities.length}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">
              Weekly Totals
            </div>
            <div className="text-lg font-bold tabular-nums mt-0.5">
              {weeklySummaries.length}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--bg-input)] border border-[var(--border-subtle)] p-3">
            <div className="text-[11px] text-[var(--text-muted)]">
              Monthly Totals
            </div>
            <div className="text-lg font-bold tabular-nums mt-0.5">
              {monthlySummaries.length}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.csv,application/json,text/csv"
            className="hidden"
            onChange={handleFileSelected}
          />
          <Button
            variant="secondary"
            onClick={() =>
              exportAsJSON(
                activities,
                entries,
                settings,
                weeklySummaries,
                monthlySummaries
              )
            }
          >
            <FileJson className="w-4 h-4" />
            Export Full JSON Backup
          </Button>
          <Button
            variant="secondary"
            disabled={entries.length === 0}
            onClick={() => exportAsCSV(entries, settings.userName)}
          >
            <FileSpreadsheet className="w-4 h-4" />
            Export History CSV
          </Button>
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-4 h-4" />
            Import JSON / CSV
          </Button>
        </div>

        <p className="text-[11px] text-[var(--text-muted)] tabular-nums">
          Last saved: {new Date(lastUpdated).toLocaleString()}
        </p>
      </section>

      {/* Danger Zone */}
      <section className="surface-card p-5 border-[var(--negative-border)] space-y-3">
        <h2 className="text-sm font-semibold text-[var(--negative)]">
          Danger Zone
        </h2>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2 border-b border-[var(--border-subtle)]">
          <div>
            <div className="text-xs font-medium">Clear All Daily History</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Deletes every saved daily score while keeping your activities & goals.
            </div>
          </div>
          <Button
            variant="danger"
            size="sm"
            disabled={entries.length === 0}
            onClick={() => setConfirmClear(true)}
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear History
          </Button>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div>
            <div className="text-xs font-medium">Factory Reset</div>
            <div className="text-[11px] text-[var(--text-muted)]">
              Removes all data and restores the 14 default CBE activities and settings.
            </div>
          </div>
          <Button
            variant="danger"
            size="sm"
            onClick={() => setConfirmFactory(true)}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset App
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => void clearAllEntries()}
        title="Clear All Daily History?"
        description="This permanently deletes every saved day, weekly total, and monthly total. Export a JSON backup first if you want a copy."
        confirmLabel="Clear All History"
        variant="danger"
      />

      <ConfirmDialog
        open={confirmFactory}
        onClose={() => setConfirmFactory(false)}
        onConfirm={() => void factoryReset()}
        title={`Factory Reset ${formatBrandName(settings.userName)}?`}
        description="This erases all entries, custom activities, and settings, resetting everything back to initial defaults."
        confirmLabel="Reset Everything"
        variant="danger"
      />

      <Modal
        open={Boolean(importPreview)}
        onClose={() => setImportPreview(null)}
        title="Import Backup Data"
        subtitle={
          importPreview
            ? `Detected ${importPreview.format.toUpperCase()} file with ${importPreview.entries.length} valid daily entries.`
            : ''
        }
      >
        {importPreview && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3.5 text-xs space-y-1">
              <div>
                Daily entries found:{' '}
                <strong className="tabular-nums">
                  {importPreview.entries.length}
                </strong>
              </div>
              {importPreview.activities && (
                <div>
                  Activities included:{' '}
                  <strong className="tabular-nums">
                    {importPreview.activities.length}
                  </strong>
                </div>
              )}
              {importPreview.settings && (
                <div>
                  Settings &amp; goals included: <strong>Yes</strong>
                </div>
              )}
            </div>

            {importPreview.warnings.length > 0 && (
              <div
                role="alert"
                className="rounded-xl border border-[#f59e0b]/30 bg-[var(--amber-soft)] p-3 text-xs text-[var(--amber)] space-y-1 max-h-28 overflow-y-auto"
              >
                {importPreview.warnings.map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="settings-import-merge"
                className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-input)] cursor-pointer"
              >
                <input
                  id="settings-import-merge"
                  type="radio"
                  name="settingsImportMode"
                  checked={importMode === 'merge'}
                  onChange={() => setImportMode('merge')}
                  className="mt-0.5 accent-[#22c55e]"
                />
                <div>
                  <div className="text-xs font-semibold">Merge with existing</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Keeps current entries and updates matching dates.
                  </div>
                </div>
              </label>
              <label
                htmlFor="settings-import-replace"
                className="flex items-start gap-2.5 p-3 rounded-xl border border-[var(--negative-border)] bg-[var(--negative-soft)]/50 cursor-pointer"
              >
                <input
                  id="settings-import-replace"
                  type="radio"
                  name="settingsImportMode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="mt-0.5 accent-[#ef4444]"
                />
                <div>
                  <div className="text-xs font-semibold text-[var(--negative)]">
                    Replace all data
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Overwrites your entire local database.
                  </div>
                </div>
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setImportPreview(null)}>
                Cancel
              </Button>
              <Button
                variant={importMode === 'replace' ? 'danger' : 'positive'}
                disabled={importPreview.entries.length === 0}
                onClick={async () => {
                  await importData({
                    entries: importPreview.entries,
                    activities: importPreview.activities,
                    settings: importPreview.settings,
                    mode: importMode,
                  });
                  setImportPreview(null);
                }}
              >
                Confirm Import
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
