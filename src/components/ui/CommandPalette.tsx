import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Calculator,
  Download,
  FileSpreadsheet,
  Moon,
  MoonStar,
  Search,
  Sun,
  Timer,
} from 'lucide-react';
import { useCBE } from '../../context/CBEContext';
import { exportAsCSV, exportAsJSON } from '../../lib/exportImport';
import { cn } from '../../lib/cn';
import { NAV_ITEMS } from '../layout/AppShell';
import { Modal } from './Modal';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onOpenFocusTimer?: () => void;
  onOpenShutdown?: () => void;
}

interface PaletteAction {
  id: string;
  group: 'Quick Actions' | 'Navigate' | 'Data & Backup';
  label: string;
  description?: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  shortcut?: string;
  run: () => void | Promise<void>;
}

export function CommandPalette({
  open,
  onClose,
  onOpenFocusTimer,
  onOpenShutdown,
}: CommandPaletteProps) {
  const {
    activities,
    entries,
    settings,
    weeklySummaries,
    monthlySummaries,
    setRoute,
    openTrackerForDate,
    updateSettings,
    todayKey,
  } = useCBE();

  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const actions = useMemo<PaletteAction[]>(() => {
    const isDark = settings.theme === 'dark';

    const quick: PaletteAction[] = [
      {
        id: 'action-log-today',
        group: 'Quick Actions',
        label: 'Log Today',
        description: `Open Daily Tracker for ${todayKey}`,
        keywords: 'log today track add entry score',
        icon: Calculator,
        run: () => openTrackerForDate(todayKey),
      },
      ...(onOpenFocusTimer
        ? [
            {
              id: 'action-focus-timer',
              group: 'Quick Actions' as const,
              label: 'Open Focus Timer',
              description: 'Start a 30 min study or 15 min focus block',
              keywords: 'focus timer pomodoro study block short countdown',
              icon: Timer,
              run: () => onOpenFocusTimer(),
            },
          ]
        : []),
      ...(onOpenShutdown
        ? [
            {
              id: 'action-nightly-shutdown',
              group: 'Quick Actions' as const,
              label: 'Start Nightly Shutdown',
              description: 'Guided 3-step evening reflection & tomorrow focus',
              keywords: 'nightly shutdown evening ritual review journal win mood energy',
              icon: MoonStar,
              run: () => onOpenShutdown(),
            },
          ]
        : []),
      {
        id: 'action-toggle-theme',
        group: 'Quick Actions',
        label: isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme',
        description: `Currently using ${settings.theme} mode`,
        keywords: 'theme dark light appearance mode toggle',
        icon: isDark ? Sun : Moon,
        run: () => updateSettings({ theme: isDark ? 'light' : 'dark' }),
      },
    ];

    const nav: PaletteAction[] = NAV_ITEMS.map((item) => ({
      id: `nav-${item.id}`,
      group: 'Navigate',
      label: `Go to ${item.label}`,
      description: item.subtitle,
      keywords: `navigate jump go ${item.id} ${item.label} ${item.shortLabel} ${item.subtitle}`,
      icon: item.icon,
      shortcut: item.shortcut,
      run: () => setRoute(item.id),
    }));

    const data: PaletteAction[] = [
      {
        id: 'data-export-json',
        group: 'Data & Backup',
        label: 'Export JSON Backup',
        description: 'Download full backup (entries, activities, settings)',
        keywords: 'export backup json download save',
        icon: Download,
        run: () =>
          exportAsJSON(
            activities,
            entries,
            settings,
            weeklySummaries,
            monthlySummaries
          ),
      },
      {
        id: 'data-export-csv',
        group: 'Data & Backup',
        label: 'Export CSV History',
        description: 'Download all daily entries as spreadsheet CSV',
        keywords: 'export csv spreadsheet excel history download',
        icon: FileSpreadsheet,
        run: () => exportAsCSV(entries),
      },
    ];

    return [...quick, ...nav, ...data];
  }, [
    activities,
    entries,
    monthlySummaries,
    onOpenFocusTimer,
    onOpenShutdown,
    openTrackerForDate,
    setRoute,
    settings,
    todayKey,
    updateSettings,
    weeklySummaries,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    const tokens = q.split(/\s+/);
    return actions.filter((action) => {
      const hay =
        `${action.label} ${action.description ?? ''} ${action.group} ${action.keywords}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // Keep active item visible when navigating with arrow keys
  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(
      `[data-palette-index="${activeIndex}"]`
    );
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const runAction = (action: PaletteAction) => {
    onClose();
    void action.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filtered.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[activeIndex];
      if (target) {
        runAction(target);
      }
    }
  };

  const groups: PaletteAction['group'][] = [
    'Quick Actions',
    'Navigate',
    'Data & Backup',
  ];

  const activeOptionId =
    filtered[activeIndex] ? `${listboxId}-${filtered[activeIndex].id}` : undefined;

  let runningIndex = -1;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Command Palette"
      hideHeader
      ariaLabel="Command Palette"
      maxWidth="max-w-xl"
      initialFocusRef={inputRef}
    >
      <div className="flex flex-col max-h-[75dvh]">
        {/* Search Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]">
          <Search className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            aria-label="Search commands and pages"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or jump to a page..."
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="text-[11px] font-medium px-2 py-1 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer transition-colors"
          >
            Esc
          </button>
        </div>

        {/* Results */}
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label="Available commands"
          className="flex-1 overflow-y-auto p-2 space-y-2"
        >
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              No commands found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            groups.map((group) => {
              const items = filtered.filter((a) => a.group === group);
              if (items.length === 0) return null;
              return (
                <div key={group}>
                  <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                    {group}
                  </div>
                  <div className="space-y-0.5">
                    {items.map((action) => {
                      runningIndex += 1;
                      const idx = runningIndex;
                      const isActive = idx === activeIndex;
                      const Icon = action.icon;
                      return (
                        <button
                          key={action.id}
                          id={`${listboxId}-${action.id}`}
                          type="button"
                          role="option"
                          aria-selected={isActive}
                          data-palette-index={idx}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => runAction(action)}
                          className={cn(
                            'w-full flex items-center gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-left transition-colors cursor-pointer',
                            isActive
                              ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)]/60'
                          )}
                        >
                          <div
                            className={cn(
                              'w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border',
                              isActive
                                ? 'bg-[var(--positive-soft)] text-[var(--positive)] border-[var(--positive-border)]'
                                : 'bg-[var(--bg-input)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                            )}
                          >
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                              {action.label}
                            </div>
                            {action.description && (
                              <div className="text-[11px] text-[var(--text-muted)] truncate">
                                {action.description}
                              </div>
                            )}
                          </div>
                          {action.shortcut && (
                            <kbd className="hidden sm:inline-flex items-center justify-center text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-muted)] tabular-nums shrink-0">
                              {action.shortcut}
                            </kbd>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="hidden sm:flex items-center justify-between px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-input)]/60 text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Run</span>
            <span>Esc Close</span>
          </div>
          <span>1–7 Quick jump</span>
        </div>
      </div>
    </Modal>
  );
}
