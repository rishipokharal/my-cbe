import type {
  Activity,
  ActivityCategory,
  AppSettings,
  BackupPayload,
  DailyEntry,
  DayTag,
  EntryItem,
  MetricTag,
  MonthlySummary,
  StreakRule,
  ThemeMode,
  WeeklySummary,
} from '../types/cbe';
import { calculateEntryTotals } from './calculations.ts';
import { getTodayKey, isValidDateKey } from './dates.ts';
import {
  createDefaultActivities,
  createDefaultSettings,
  formatBrandSlug,
  normalizeEnabledModules,
  normalizeRingConfig,
} from './defaults.ts';
import { buildBackupPayload, SCHEMA_VERSION } from './db.ts';

const VALID_DAY_TAGS = new Set<DayTag>(['normal', 'rest', 'exam', 'sick']);
const VALID_CATEGORIES = new Set<ActivityCategory>([
  'study',
  'content',
  'chess',
  'discipline',
  'distraction',
  'custom',
]);
const VALID_METRIC_TAGS = new Set<MetricTag>([
  'study_blocks',
  'problems_solved',
  'shorts_uploaded',
  'shorts_work',
  'chess_puzzles',
  'chess_reviews',
  'chess_blunders',
  'no_phone',
  'none',
]);
const VALID_STREAK_RULES = new Set<StreakRule>(['meets_min', 'any_entry']);
const VALID_THEMES = new Set<ThemeMode>(['dark', 'light']);

function downloadFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportAsJSON(
  activities: Activity[],
  entries: DailyEntry[],
  settings: AppSettings,
  weeklySummaries: WeeklySummary[],
  monthlySummaries: MonthlySummary[]
) {
  const payload = buildBackupPayload(
    activities,
    entries,
    settings,
    weeklySummaries,
    monthlySummaries
  );
  const dateStamp = getTodayKey();
  const brandSlug = formatBrandSlug(settings.userName);
  downloadFile(
    `${brandSlug}-cbe-backup-${dateStamp}.json`,
    JSON.stringify(payload, null, 2),
    'application/json'
  );
}

/**
 * Escapes CSV cell and guards spreadsheet formula injection for string values.
 * Numeric values (including negative numbers like -2) are emitted directly.
 */
function escapeCSV(val: string | number | undefined): string {
  if (val === undefined || val === null) return '';
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : '';
  }
  let str = String(val);
  // Neutralize formula injection in Excel/Sheets for text cells
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function unescapeCSVFormulaGuard(val: string): string {
  if (/^'[=+\-@\t\r]/.test(val)) {
    return val.slice(1);
  }
  return val;
}

export function buildCSVContent(entries: DailyEntry[]): string {
  const sorted = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const headers = [
    'date',
    'score',
    'positive_total',
    'negative_total',
    'activity_id',
    'activity_name',
    'type',
    'category',
    'unit_label',
    'metric_tag',
    'points_per_unit',
    'count',
    'subtotal',
    'day_tag',
    'mood',
    'energy',
    'planned_hours',
    'note',
    'win_note',
    'distraction_note',
    'tomorrow_focus',
  ];

  const rows: string[] = [headers.join(',')];

  for (const entry of sorted) {
    const metaCols = [
      entry.dayTag ?? 'normal',
      entry.mood ?? '',
      entry.energy ?? '',
      entry.plannedHours ?? '',
      escapeCSV(entry.note ?? ''),
      escapeCSV(entry.winNote ?? ''),
      escapeCSV(entry.distractionNote ?? ''),
      escapeCSV(entry.tomorrowFocus ?? ''),
    ];

    if (entry.items.length === 0) {
      rows.push(
        [
          entry.date,
          entry.score,
          entry.positiveTotal,
          entry.negativeTotal,
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
          ...metaCols,
        ].join(',')
      );
      continue;
    }

    for (const item of entry.items) {
      rows.push(
        [
          entry.date,
          entry.score,
          entry.positiveTotal,
          entry.negativeTotal,
          escapeCSV(item.activityId),
          escapeCSV(item.activityName),
          item.type,
          item.category,
          escapeCSV(item.unitLabel),
          item.metricTag ?? 'none',
          item.pointsPerUnit,
          item.count,
          item.subtotal,
          ...metaCols,
        ].join(',')
      );
    }
  }

  return rows.join('\n');
}

export function exportAsCSV(entries: DailyEntry[], userName?: string) {
  const dateStamp = getTodayKey();
  const brandSlug = formatBrandSlug(userName);
  downloadFile(
    `${brandSlug}-cbe-history-${dateStamp}.csv`,
    buildCSVContent(entries),
    'text/csv;charset=utf-8;'
  );
}

// ---------- RFC-4180 Multiline CSV Parser ----------
function parseCSVRecords(raw: string): string[][] {
  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"') {
        if (raw[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (raw[i + 1] === '\n') i++;
      row.push(field);
      field = '';
      if (row.some((c) => c.length > 0)) {
        records.push(row);
      }
      row = [];
    } else if (ch === '\n') {
      row.push(field);
      field = '';
      if (row.some((c) => c.length > 0)) {
        records.push(row);
      }
      row = [];
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.some((c) => c.length > 0)) {
      records.push(row);
    }
  }

  return records;
}

function parseOptionalRating(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num)) return undefined;
  const rounded = Math.round(num);
  if (rounded < 1 || rounded > 5) return undefined;
  return rounded;
}

function parseOptionalHours(val: unknown): number | undefined {
  if (val === undefined || val === null || val === '') return undefined;
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0 || num > 24) return undefined;
  return Number(num.toFixed(2));
}

function parseDayTag(val: unknown): DayTag | undefined {
  if (typeof val !== 'string') return undefined;
  const normalized = val.trim().toLowerCase() as DayTag;
  return VALID_DAY_TAGS.has(normalized) ? normalized : undefined;
}

function sanitizeCategory(val: unknown): ActivityCategory {
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase() as ActivityCategory;
    if (VALID_CATEGORIES.has(normalized)) return normalized;
  }
  return 'custom';
}

function sanitizeMetricTag(val: unknown): MetricTag {
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase() as MetricTag;
    if (VALID_METRIC_TAGS.has(normalized)) return normalized;
  }
  return 'none';
}

export interface ParsedImportResult {
  format: 'json' | 'csv';
  entries: DailyEntry[];
  activities?: Activity[];
  settings?: AppSettings;
  warnings: string[];
}

export function parseImportFile(
  filename: string,
  content: string,
  existingActivities: Activity[]
): ParsedImportResult {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('The selected file is empty.');
  }

  if (filename.toLowerCase().endsWith('.json') || trimmed.startsWith('{')) {
    return parseJSONImport(trimmed);
  }
  return parseCSVImport(trimmed, existingActivities);
}

function parseJSONImport(raw: string): ParsedImportResult {
  let data: Partial<BackupPayload>;
  try {
    data = JSON.parse(raw) as Partial<BackupPayload>;
  } catch {
    throw new Error('Invalid JSON file. Could not parse contents.');
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('JSON root must be an object.');
  }

  if (!Array.isArray(data.entries)) {
    throw new Error('Invalid backup format: missing "entries" array.');
  }

  const warnings: string[] = [];

  if (data.app && data.app !== 'RISHI CBE') {
    warnings.push(`Unrecognized backup app tag "${String(data.app)}". Proceeding cautiously.`);
  }
  if (data.schemaVersion === undefined) {
    warnings.push('Backup is missing "schemaVersion"; assuming compatible schema v1.');
  } else if (
    typeof data.schemaVersion !== 'number' ||
    data.schemaVersion > SCHEMA_VERSION
  ) {
    warnings.push(
      `Backup schemaVersion (${String(data.schemaVersion)}) is newer than supported v${SCHEMA_VERSION}.`
    );
  }

  const deduped = new Map<string, DailyEntry>();
  const now = new Date().toISOString();

  for (const rawEntry of data.entries) {
    if (!rawEntry || !isValidDateKey(rawEntry.date)) {
      warnings.push(`Skipped entry with invalid date: ${String(rawEntry?.date)}`);
      continue;
    }

    const rawItems = Array.isArray(rawEntry.items) ? rawEntry.items : [];
    const safeItems: EntryItem[] = [];
    for (const it of rawItems) {
      if (
        !it ||
        typeof it.count !== 'number' ||
        typeof it.pointsPerUnit !== 'number' ||
        !Number.isFinite(it.count) ||
        !Number.isFinite(it.pointsPerUnit)
      ) {
        warnings.push(`${rawEntry.date}: skipped malformed activity item.`);
        continue;
      }

      if (it.count <= 0) {
        warnings.push(
          `${rawEntry.date}: skipped "${String(it.activityName || it.activityId)}" with non-positive count (${it.count}).`
        );
        continue;
      }

      let count = it.count;
      if (!Number.isInteger(count)) {
        const floored = Math.floor(count);
        if (floored < 1) {
          warnings.push(
            `${rawEntry.date}: skipped "${String(it.activityName || it.activityId)}" with fractional count (${it.count}).`
          );
          continue;
        }
        warnings.push(
          `${rawEntry.date}: rounded count ${count} down to ${floored} for "${String(it.activityName || it.activityId)}".`
        );
        count = floored;
      }

      if (!Number.isFinite(count * it.pointsPerUnit)) {
        warnings.push(
          `${rawEntry.date}: skipped "${String(it.activityName || it.activityId)}" with overflowing points.`
        );
        continue;
      }

      const type =
        it.type === 'negative' || it.pointsPerUnit < 0 ? 'negative' : 'positive';
      const signedPoints =
        type === 'negative'
          ? -Math.abs(it.pointsPerUnit)
          : Math.abs(it.pointsPerUnit);

      safeItems.push({
        activityId: String(it.activityId || 'imported-item'),
        activityName: String(it.activityName || 'Imported activity'),
        type,
        category: sanitizeCategory(it.category),
        unitLabel: String(it.unitLabel || 'time'),
        metricTag: sanitizeMetricTag(it.metricTag),
        pointsPerUnit: signedPoints,
        count,
        subtotal: count * signedPoints,
      });
    }

    const totals = calculateEntryTotals(safeItems);
    const parsedEntry: DailyEntry = {
      date: rawEntry.date,
      items: totals.normalizedItems,
      positiveTotal: totals.positiveTotal,
      negativeTotal: totals.negativeTotal,
      score: totals.score,
      note: typeof rawEntry.note === 'string' ? rawEntry.note : '',
      dayTag: parseDayTag(rawEntry.dayTag),
      mood: parseOptionalRating(rawEntry.mood),
      energy: parseOptionalRating(rawEntry.energy),
      plannedHours: parseOptionalHours(rawEntry.plannedHours),
      winNote: typeof rawEntry.winNote === 'string' ? rawEntry.winNote : undefined,
      distractionNote:
        typeof rawEntry.distractionNote === 'string'
          ? rawEntry.distractionNote
          : undefined,
      tomorrowFocus:
        typeof rawEntry.tomorrowFocus === 'string'
          ? rawEntry.tomorrowFocus
          : undefined,
      createdAt:
        typeof rawEntry.createdAt === 'string' ? rawEntry.createdAt : now,
      updatedAt:
        typeof rawEntry.updatedAt === 'string' ? rawEntry.updatedAt : now,
    };

    const existing = deduped.get(parsedEntry.date);
    if (existing) {
      warnings.push(
        `Duplicate date ${parsedEntry.date} found; kept the most recently updated entry.`
      );
      if (parsedEntry.updatedAt >= existing.updatedAt) {
        deduped.set(parsedEntry.date, parsedEntry);
      }
    } else {
      deduped.set(parsedEntry.date, parsedEntry);
    }
  }

  let activities: Activity[] | undefined;
  if (Array.isArray(data.activities) && data.activities.length > 0) {
    const defaults = createDefaultActivities();
    const actList: Activity[] = [];
    for (let idx = 0; idx < data.activities.length; idx++) {
      const a = data.activities[idx];
      if (!a || typeof a.id !== 'string' || typeof a.name !== 'string') {
        warnings.push(`Skipped invalid activity at index ${idx}.`);
        continue;
      }
      const rawPoints = Number(a.points);
      if (!Number.isFinite(rawPoints) || rawPoints === 0) {
        warnings.push(
          `Activity "${a.name}" had invalid points (${String(a.points)}); defaulted to 1.`
        );
      }
      const mag =
        Number.isFinite(rawPoints) && rawPoints !== 0
          ? Math.max(1, Math.min(100, Math.round(Math.abs(rawPoints))))
          : 1;
      const type =
        a.type === 'negative' || (Number.isFinite(rawPoints) && rawPoints < 0)
          ? 'negative'
          : 'positive';
      const dailyGoal =
        type === 'positive' &&
        typeof a.dailyGoal === 'number' &&
        Number.isFinite(a.dailyGoal) &&
        a.dailyGoal >= 1
          ? Math.round(a.dailyGoal)
          : undefined;

      actList.push({
        ...defaults[0],
        ...a,
        type,
        category: sanitizeCategory(a.category),
        metricTag: sanitizeMetricTag(a.metricTag),
        points: type === 'negative' ? -mag : mag,
        dailyGoal,
        sortOrder:
          typeof a.sortOrder === 'number' && Number.isFinite(a.sortOrder)
            ? a.sortOrder
            : idx + 1,
      });
    }
    if (actList.length > 0) {
      activities = actList;
    }
  }

  let settings: AppSettings | undefined;
  if (data.settings && typeof data.settings === 'object') {
    const def = createDefaultSettings();
    const rawSettings = data.settings;
    const rawDm = Number(rawSettings.dailyMinTarget);
    const rawWt = Number(rawSettings.weeklyTarget);
    const rawGrowth = Number(rawSettings.nextWeekGrowthPercent);
    const rawRule = rawSettings.streakRule as StreakRule;
    const rawTheme = rawSettings.theme as ThemeMode;

    settings = {
      ...def,
      userName:
        typeof rawSettings.userName === 'string' && rawSettings.userName.trim()
          ? rawSettings.userName.trim()
          : def.userName,
      theme: VALID_THEMES.has(rawTheme) ? rawTheme : def.theme,
      dailyMinTarget:
        Number.isFinite(rawDm) && rawDm >= 1
          ? Math.round(rawDm)
          : def.dailyMinTarget,
      weeklyTarget:
        Number.isFinite(rawWt) && rawWt >= 1
          ? Math.round(rawWt)
          : def.weeklyTarget,
      nextWeekGrowthPercent: Number.isFinite(rawGrowth)
        ? Math.min(5, Math.max(1, Math.round(rawGrowth)))
        : def.nextWeekGrowthPercent,
      streakRule: VALID_STREAK_RULES.has(rawRule) ? rawRule : def.streakRule,
      lichessUsername:
        typeof rawSettings.lichessUsername === 'string'
          ? rawSettings.lichessUsername.trim()
          : def.lichessUsername,
      ringConfig: normalizeRingConfig(rawSettings.ringConfig),
      enabledModules: normalizeEnabledModules(
        rawSettings.enabledModules,
        typeof rawSettings.lichessUsername === 'string'
          ? rawSettings.lichessUsername
          : def.lichessUsername
      ),
      interestPresets: Array.isArray(rawSettings.interestPresets)
        ? (rawSettings.interestPresets.filter((p) => typeof p === 'string') as AppSettings['interestPresets'])
        : def.interestPresets,
      onboardingDone:
        typeof rawSettings.onboardingDone === 'boolean'
          ? rawSettings.onboardingDone
          : def.onboardingDone,
      id: 'app_settings',
      updatedAt:
        typeof rawSettings.updatedAt === 'string' ? rawSettings.updatedAt : now,
    };
  }

  return {
    format: 'json',
    entries: Array.from(deduped.values()).sort((a, b) =>
      b.date.localeCompare(a.date)
    ),
    activities,
    settings,
    warnings,
  };
}

function parseCSVImport(
  raw: string,
  existingActivities: Activity[]
): ParsedImportResult {
  const records = parseCSVRecords(raw);
  if (records.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }

  const header = records[0].map((h) => h.trim().toLowerCase());
  const idx = (name: string) => header.indexOf(name);

  const dateIdx = idx('date');
  if (dateIdx === -1) {
    throw new Error('CSV is missing required "date" column.');
  }

  const actIdIdx = idx('activity_id');
  const actNameIdx = idx('activity_name');
  const typeIdx = idx('type');
  const catIdx = idx('category');
  const unitIdx = idx('unit_label');
  const tagIdx = idx('metric_tag');
  const ppuIdx = idx('points_per_unit');
  const countIdx = idx('count');
  const dayTagIdx = idx('day_tag');
  const moodIdx = idx('mood');
  const energyIdx = idx('energy');
  const hoursIdx = idx('planned_hours');
  const noteIdx = idx('note');
  const winNoteIdx = idx('win_note');
  const distractionNoteIdx = idx('distraction_note');
  const tomorrowFocusIdx = idx('tomorrow_focus');

  const actLookup = new Map(existingActivities.map((a) => [a.id, a]));
  interface Bucket {
    itemsById: Map<string, EntryItem>;
    note: string;
    noteConflictWarned: boolean;
    dayTag?: DayTag;
    mood?: number;
    energy?: number;
    plannedHours?: number;
    winNote?: string;
    distractionNote?: string;
    tomorrowFocus?: string;
  }
  const grouped = new Map<string, Bucket>();
  const warnings: string[] = [];

  for (let i = 1; i < records.length; i++) {
    const cols = records[i];
    const date = (cols[dateIdx] || '').trim();
    if (!isValidDateKey(date)) {
      warnings.push(`Row ${i + 1}: skipped invalid date "${date}".`);
      continue;
    }

    if (!grouped.has(date)) {
      grouped.set(date, {
        itemsById: new Map(),
        note: '',
        noteConflictWarned: false,
      });
    }
    const bucket = grouped.get(date)!;

    if (noteIdx >= 0 && cols[noteIdx]) {
      const incoming = unescapeCSVFormulaGuard(cols[noteIdx]);
      if (!bucket.note) {
        bucket.note = incoming;
      } else if (bucket.note !== incoming && !bucket.noteConflictWarned) {
        warnings.push(
          `${date}: multiple differing notes found in CSV rows; kept the first.`
        );
        bucket.noteConflictWarned = true;
      }
    }

    if (dayTagIdx >= 0 && !bucket.dayTag) {
      bucket.dayTag = parseDayTag(cols[dayTagIdx]);
    }
    if (moodIdx >= 0 && bucket.mood === undefined) {
      bucket.mood = parseOptionalRating(cols[moodIdx]);
    }
    if (energyIdx >= 0 && bucket.energy === undefined) {
      bucket.energy = parseOptionalRating(cols[energyIdx]);
    }
    if (hoursIdx >= 0 && bucket.plannedHours === undefined) {
      bucket.plannedHours = parseOptionalHours(cols[hoursIdx]);
    }
    if (winNoteIdx >= 0 && !bucket.winNote && cols[winNoteIdx]) {
      bucket.winNote = unescapeCSVFormulaGuard(cols[winNoteIdx]);
    }
    if (
      distractionNoteIdx >= 0 &&
      !bucket.distractionNote &&
      cols[distractionNoteIdx]
    ) {
      bucket.distractionNote = unescapeCSVFormulaGuard(cols[distractionNoteIdx]);
    }
    if (
      tomorrowFocusIdx >= 0 &&
      !bucket.tomorrowFocus &&
      cols[tomorrowFocusIdx]
    ) {
      bucket.tomorrowFocus = unescapeCSVFormulaGuard(cols[tomorrowFocusIdx]);
    }

    const rawCount = countIdx >= 0 ? Number(cols[countIdx]) : 0;
    const rawPpu = ppuIdx >= 0 ? Number(cols[ppuIdx]) : 0;
    const name =
      actNameIdx >= 0 && cols[actNameIdx]
        ? unescapeCSVFormulaGuard(cols[actNameIdx].trim())
        : '';

    if (name && Number.isFinite(rawCount) && rawCount > 0 && Number.isFinite(rawPpu)) {
      const count = Math.floor(rawCount);
      if (count < 1) continue;

      const activityId =
        (actIdIdx >= 0 && cols[actIdIdx]?.trim()
          ? unescapeCSVFormulaGuard(cols[actIdIdx].trim())
          : '') || `csv-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const matched = actLookup.get(activityId);
      const rawType = typeIdx >= 0 ? cols[typeIdx]?.trim().toLowerCase() : '';
      const type = rawType === 'negative' || rawPpu < 0 ? 'negative' : 'positive';
      const signedPoints =
        type === 'negative' ? -Math.abs(rawPpu) : Math.abs(rawPpu);

      const existingItem = bucket.itemsById.get(activityId);
      if (existingItem) {
        existingItem.count += count;
        existingItem.subtotal = existingItem.count * existingItem.pointsPerUnit;
      } else {
        bucket.itemsById.set(activityId, {
          activityId,
          activityName: name,
          type,
          category:
            catIdx >= 0 && cols[catIdx]?.trim()
              ? sanitizeCategory(cols[catIdx])
              : matched?.category ?? 'custom',
          unitLabel:
            unitIdx >= 0 && cols[unitIdx]?.trim()
              ? unescapeCSVFormulaGuard(cols[unitIdx].trim())
              : matched?.unitLabel ?? 'time',
          metricTag:
            tagIdx >= 0 && cols[tagIdx]?.trim()
              ? sanitizeMetricTag(cols[tagIdx])
              : matched?.metricTag ?? 'none',
          pointsPerUnit: signedPoints,
          count,
          subtotal: count * signedPoints,
        });
      }
    }
  }

  const now = new Date().toISOString();
  const entries: DailyEntry[] = [];
  for (const [date, bucket] of grouped.entries()) {
    const totals = calculateEntryTotals(Array.from(bucket.itemsById.values()));
    entries.push({
      date,
      items: totals.normalizedItems,
      positiveTotal: totals.positiveTotal,
      negativeTotal: totals.negativeTotal,
      score: totals.score,
      note: bucket.note,
      dayTag: bucket.dayTag,
      mood: bucket.mood,
      energy: bucket.energy,
      plannedHours: bucket.plannedHours,
      winNote: bucket.winNote,
      distractionNote: bucket.distractionNote,
      tomorrowFocus: bucket.tomorrowFocus,
      createdAt: now,
      updatedAt: now,
    });
  }

  return {
    format: 'csv',
    entries: entries.sort((a, b) => b.date.localeCompare(a.date)),
    warnings,
  };
}
