import assert from 'node:assert/strict';
import {
  buildWeeklyReport,
  calculateActivityCorrelations,
  calculateCbeRate,
  calculateDailyGrowthPercent,
  calculateDomainBalance,
  calculateEfficiencyPercent,
  calculateEntryTotals,
  calculateImprovementPercent,
  calculateLoopConsistencyScore,
  calculateNextWeekTarget,
  calculateRollingBaseline,
  calculateStreakStats,
  calculateWeeklyPaceBuffer,
  getDaysSinceLastActivity,
  isFrozenDay,
} from '../src/lib/calculations.ts';
import {
  buildCSVContent,
  parseImportFile,
} from '../src/lib/exportImport.ts';
import {
  CATEGORY_LABELS,
  DEFAULT_EPOCH_ISO,
  createDefaultActivities,
  createDefaultRingConfig,
  createDefaultSettings,
  formatBrandName,
  formatBrandSlug,
  normalizeEnabledModules,
  normalizeRingConfig,
} from '../src/lib/defaults.ts';
import {
  INTEREST_PRESETS,
  buildActivitiesFromPresets,
  getRecommendedDailyTarget,
} from '../src/lib/presets.ts';
import { isValidDateKey, parseDateKey, toDateKey } from '../src/lib/dates.ts';
import type { DailyEntry, EntryItem } from '../src/types/cbe.ts';

// 1. Exact prompt example check:
// 6 study blocks (+12), 10 practice problems (+10), 2 uploaded Shorts (+6),
// 4 chess puzzle sessions (+4), 2 chess reviews (+4),
// 2 distractions (-4), 3 chess blunders (-3)
// Expected final score = 29
const exampleItems: EntryItem[] = [
  {
    activityId: 'pos-study-block',
    activityName: '30-minute focused study/coding block',
    type: 'positive',
    category: 'study',
    unitLabel: 'block',
    metricTag: 'study_blocks',
    pointsPerUnit: 2,
    count: 6,
    subtotal: 12,
  },
  {
    activityId: 'pos-practice-problem',
    activityName: 'One practice problem solved',
    type: 'positive',
    category: 'study',
    unitLabel: 'problem',
    metricTag: 'problems_solved',
    pointsPerUnit: 1,
    count: 10,
    subtotal: 10,
  },
  {
    activityId: 'pos-short-upload',
    activityName: 'One Short fully completed and uploaded',
    type: 'positive',
    category: 'content',
    unitLabel: 'Short',
    metricTag: 'shorts_uploaded',
    pointsPerUnit: 3,
    count: 2,
    subtotal: 6,
  },
  {
    activityId: 'pos-chess-puzzles',
    activityName: 'Five chess puzzles solved',
    type: 'positive',
    category: 'chess',
    unitLabel: 'set (5)',
    metricTag: 'chess_puzzles',
    pointsPerUnit: 1,
    count: 4,
    subtotal: 4,
  },
  {
    activityId: 'pos-chess-review',
    activityName: 'One chess game reviewed',
    type: 'positive',
    category: 'chess',
    unitLabel: 'game',
    metricTag: 'chess_reviews',
    pointsPerUnit: 2,
    count: 2,
    subtotal: 4,
  },
  {
    activityId: 'neg-doomscroll',
    activityName: '30+ minutes of doomscrolling during study time',
    type: 'negative',
    category: 'distraction',
    unitLabel: 'session',
    metricTag: 'none',
    pointsPerUnit: -2,
    count: 2,
    subtotal: -4,
  },
  {
    activityId: 'neg-chess-blunder',
    activityName: 'Chess blunder in a tracked game',
    type: 'negative',
    category: 'chess',
    unitLabel: 'blunder',
    metricTag: 'chess_blunders',
    pointsPerUnit: -1,
    count: 3,
    subtotal: -3,
  },
];

const totals = calculateEntryTotals(exampleItems);
assert.equal(totals.positiveTotal, 36);
assert.equal(totals.negativeTotal, -7);
assert.equal(totals.score, 29);

// 1b. NaN / Infinity / fractional / negative guards in calculateEntryTotals
const badTotals = calculateEntryTotals([
  { ...exampleItems[0], pointsPerUnit: Infinity, count: 2 },
  { ...exampleItems[0], pointsPerUnit: NaN, count: 2 },
  { ...exampleItems[0], pointsPerUnit: 1e308, count: 10 },
  { ...exampleItems[0], pointsPerUnit: 5, count: 0.9 },
  { ...exampleItems[0], pointsPerUnit: 5, count: -3 },
  { ...exampleItems[0], pointsPerUnit: 2, count: 3.9 }, // floors to 3 -> +6
]);
assert.equal(badTotals.normalizedItems.length, 1);
assert.equal(badTotals.normalizedItems[0].count, 3);
assert.equal(badTotals.positiveTotal, 6);
assert.equal(badTotals.negativeTotal, 0);
assert.equal(badTotals.score, 6);

// 2. Streaks test (standard + freeze days)
const sampleEntries: DailyEntry[] = [
  {
    date: '2026-12-20',
    items: [],
    positiveTotal: 15,
    negativeTotal: 0,
    score: 15,
    createdAt: '',
    updatedAt: '',
  },
  {
    date: '2026-12-21',
    items: [],
    positiveTotal: 12,
    negativeTotal: 0,
    score: 12,
    createdAt: '',
    updatedAt: '',
  },
  {
    date: '2026-12-22',
    items: [],
    positiveTotal: 5,
    negativeTotal: -2,
    score: 3, // below min 10 -> breaks streak
    createdAt: '',
    updatedAt: '',
  },
  {
    date: '2026-12-25',
    items: [],
    positiveTotal: 14,
    negativeTotal: 0,
    score: 14,
    createdAt: '',
    updatedAt: '',
  },
  {
    date: '2026-12-26',
    items: [],
    positiveTotal: 18,
    negativeTotal: -2,
    score: 16,
    createdAt: '',
    updatedAt: '',
  },
  {
    date: '2026-12-27',
    items: [],
    positiveTotal: 20,
    negativeTotal: 0,
    score: 20,
    createdAt: '',
    updatedAt: '',
  },
];

const streakBeforeTodayLog = calculateStreakStats(
  sampleEntries,
  { dailyMinTarget: 10, streakRule: 'meets_min' },
  '2026-12-28'
);
assert.equal(streakBeforeTodayLog.currentStreak, 3); // 25, 26, 27 still active before logging 28
assert.equal(streakBeforeTodayLog.longestStreak, 3);
assert.equal(streakBeforeTodayLog.frozenDaysCount, 0);
assert.ok(streakBeforeTodayLog.consistencyScore > 0 && streakBeforeTodayLog.consistencyScore <= 100);

const streakWithCompletedToday = calculateStreakStats(
  [
    ...sampleEntries,
    {
      date: '2026-12-28',
      items: totals.normalizedItems,
      positiveTotal: 36,
      negativeTotal: -7,
      score: 29,
      createdAt: '',
      updatedAt: '',
    },
  ],
  { dailyMinTarget: 10, streakRule: 'meets_min' },
  '2026-12-28'
);
assert.equal(streakWithCompletedToday.currentStreak, 4);
assert.equal(streakWithCompletedToday.longestStreak, 4);

const streakWithFailedToday = calculateStreakStats(
  [
    ...sampleEntries,
    {
      date: '2026-12-28',
      items: [],
      positiveTotal: 2,
      negativeTotal: -4,
      score: -2,
      createdAt: '',
      updatedAt: '',
    },
  ],
  { dailyMinTarget: 10, streakRule: 'meets_min' },
  '2026-12-28'
);
assert.equal(streakWithFailedToday.currentStreak, 0);
assert.equal(streakWithFailedToday.longestStreak, 3);

// 2b. Freeze days (rest/exam/sick) preserve streak without inflating count
const frozenEntries: DailyEntry[] = [
  { date: '2026-12-24', items: [], positiveTotal: 15, negativeTotal: 0, score: 15, createdAt: '', updatedAt: '' },
  { date: '2026-12-25', items: [], positiveTotal: 0, negativeTotal: 0, score: 0, dayTag: 'rest', createdAt: '', updatedAt: '' },
  { date: '2026-12-26', items: [], positiveTotal: 12, negativeTotal: 0, score: 12, createdAt: '', updatedAt: '' },
  { date: '2026-12-27', items: [], positiveTotal: 0, negativeTotal: 0, score: 0, dayTag: 'exam', createdAt: '', updatedAt: '' },
];
assert.equal(isFrozenDay(frozenEntries[1]), true);
assert.equal(isFrozenDay(frozenEntries[0]), false);
const frozenStats = calculateStreakStats(
  frozenEntries,
  { dailyMinTarget: 10, streakRule: 'meets_min' },
  '2026-12-28'
);
assert.equal(frozenStats.currentStreak, 2); // 24 + 26 bridged across 25 & 27 without inflating
assert.equal(frozenStats.longestStreak, 2);
assert.equal(frozenStats.frozenDaysCount, 2);

// 2c. Loop consistency score (exponential smoothing, skips freeze days & unlogged today)
const consistencyWithFreeze = calculateLoopConsistencyScore(
  frozenEntries,
  { dailyMinTarget: 10, streakRule: 'meets_min' },
  '2026-12-28'
);
// 2026-12-24 (1), 25 (frozen/skip), 26 (1), 27 (frozen/skip), 28 (unlogged today/skip) -> ~10% after 2 days from 0
const decay = Math.pow(0.5, 1 / 13);
const expected2Days = Math.round(((1 - decay) * decay + (1 - decay)) * 100);
assert.equal(consistencyWithFreeze, expected2Days);
assert.equal(calculateLoopConsistencyScore([], { dailyMinTarget: 10, streakRule: 'meets_min' }, '2026-12-28'), 0);

// 3. Weekly report check
const report = buildWeeklyReport(
  [
    {
      date: '2026-12-28',
      items: totals.normalizedItems,
      positiveTotal: 36,
      negativeTotal: -7,
      score: 29,
      createdAt: '',
      updatedAt: '',
    },
  ],
  '2026-12-28',
  { dailyMinTarget: 10, nextWeekGrowthPercent: 5, streakRule: 'meets_min' }
);
assert.equal(report.totalScore, 29);
assert.equal(report.studyBlocks, 6);
assert.equal(report.problemsSolved, 10);
assert.equal(report.shortsUploaded, 2);
assert.equal(report.chessPuzzleSessions, 4);
assert.equal(report.chessPuzzlesTotal, 20);
assert.equal(report.negativeTotal, -7);
assert.equal(report.suggestedNextTarget, 31); // ceil(29 * 1.05) = ceil(30.45) = 31

// 4. Improvement % and next week target
assert.equal(calculateImprovementPercent(120, 100), 20);
assert.equal(calculateImprovementPercent(50, 0), null);
assert.equal(calculateNextWeekTarget(100, 3, 10).target, 103);
assert.equal(calculateNextWeekTarget(0, 3, 10).target, 70);

// 5. Rolling baseline (excludes freeze days)
const baseline = calculateRollingBaseline(frozenEntries, 30, '2026-12-28');
assert.equal(baseline, 13.5); // avg(15, 12) ignoring rest & exam
assert.equal(calculateRollingBaseline([], 30, '2026-12-28'), null);

// 6. Weekly pace buffer
const paceAhead = calculateWeeklyPaceBuffer(40, 70, 3);
assert.equal(paceAhead.expectedByNow, 30);
assert.equal(paceAhead.buffer, 10);
assert.equal(paceAhead.daysRemaining, 4);
assert.equal(paceAhead.dailyNeeded, 8); // ceil((70-40)/4)

const paceBehind = calculateWeeklyPaceBuffer(10, 70, 5);
assert.equal(paceBehind.expectedByNow, 50);
assert.equal(paceBehind.buffer, -40);
assert.equal(paceBehind.daysRemaining, 2);
assert.equal(paceBehind.dailyNeeded, 30);

// 7. Domain balance
const domainBal = calculateDomainBalance([
  {
    date: '2026-12-28',
    items: totals.normalizedItems,
    positiveTotal: 36,
    negativeTotal: -7,
    score: 29,
    createdAt: '',
    updatedAt: '',
  },
]);
const studyDomain = domainBal.find((d) => d.category === 'study');
assert.ok(studyDomain);
assert.equal(studyDomain.positive, 22);
assert.equal(studyDomain.net, 22);
const distractionDomain = domainBal.find((d) => d.category === 'distraction');
assert.ok(distractionDomain);
assert.equal(distractionDomain.negative, -4);
const shareSum = domainBal.reduce((s, d) => s + d.share, 0);
assert.ok(Math.abs(shareSum - 100) < 0.5);

// 8. Activity correlations (skips frozen days)
const noPhoneItem: EntryItem = {
  activityId: 'pos-no-phone',
  activityName: 'Followed my first-30-minutes-no-phone rule',
  type: 'positive',
  category: 'discipline',
  unitLabel: 'day',
  metricTag: 'no_phone',
  pointsPerUnit: 2,
  count: 1,
  subtotal: 2,
};
const corrEntries: DailyEntry[] = [
  { date: '2026-12-20', items: [noPhoneItem], positiveTotal: 20, negativeTotal: 0, score: 20, createdAt: '', updatedAt: '' },
  { date: '2026-12-21', items: [noPhoneItem], positiveTotal: 16, negativeTotal: 0, score: 16, createdAt: '', updatedAt: '' },
  { date: '2026-12-22', items: [], positiveTotal: 10, negativeTotal: 0, score: 10, createdAt: '', updatedAt: '' },
  { date: '2026-12-23', items: [], positiveTotal: 8, negativeTotal: 0, score: 8, createdAt: '', updatedAt: '' },
  { date: '2026-12-24', items: [], positiveTotal: 0, negativeTotal: 0, score: 0, dayTag: 'sick', createdAt: '', updatedAt: '' },
];
const corrs = calculateActivityCorrelations(corrEntries);
assert.equal(corrs.length, 1);
assert.equal(corrs[0].avgWith, 18);
assert.equal(corrs[0].avgWithout, 9);
assert.equal(corrs[0].delta, 9);

// 9. Days since last activity
assert.equal(getDaysSinceLastActivity(corrEntries, 'pos-no-phone', '2026-12-25'), 4);
assert.equal(getDaysSinceLastActivity(corrEntries, 'non-existent', '2026-12-25'), null);

// 10. Dates edge case (years < 100 handled properly)
assert.equal(isValidDateKey('0050-01-01'), true);
assert.equal(toDateKey(parseDateKey('0050-01-01')), '0050-01-01');
assert.equal(isValidDateKey('2026-02-29'), false);
assert.equal(isValidDateKey('2024-02-29'), true);
assert.equal(isValidDateKey(12345), false);

// 11. CSV multiline quoted round-trip, metadata, formula guard & duplicate merging
const defaults = createDefaultActivities();
const richEntries: DailyEntry[] = [
  {
    date: '2026-12-26',
    items: [
      {
        activityId: 'custom-deleted-study',
        activityName: 'Deep Focus, "Ultra"',
        type: 'positive',
        category: 'study',
        unitLabel: 'hour',
        metricTag: 'study_blocks',
        pointsPerUnit: 3,
        count: 2,
        subtotal: 6,
      },
      {
        activityId: 'neg-doomscroll',
        activityName: 'Doomscroll',
        type: 'negative',
        category: 'distraction',
        unitLabel: 'session',
        metricTag: 'none',
        pointsPerUnit: -2,
        count: 1,
        subtotal: -2,
      },
    ],
    positiveTotal: 6,
    negativeTotal: -2,
    score: 4,
    dayTag: 'exam',
    mood: 4,
    energy: 3,
    plannedHours: 3.5,
    note: 'Line one\nLine two, with "quotes"',
    winNote: '=SUM(A1) formula test',
    distractionNote: 'Checked phone',
    tomorrowFocus: 'Finish chapter 4',
    createdAt: '2026-12-26T20:00:00Z',
    updatedAt: '2026-12-26T20:00:00Z',
  },
  {
    date: '2026-12-27',
    items: [],
    positiveTotal: 0,
    negativeTotal: 0,
    score: 0,
    dayTag: 'rest',
    note: 'Zero item rest day',
    createdAt: '2026-12-27T20:00:00Z',
    updatedAt: '2026-12-27T20:00:00Z',
  },
];
const csv = buildCSVContent(richEntries);
// Verify Excel formula guard is applied in raw CSV output
assert.ok(csv.includes("'=SUM(A1) formula test"));
// Verify negative numbers remain unprefixed numeric strings
assert.ok(csv.includes(',-2,1,-2,'));

const csvParsed = parseImportFile('backup.csv', csv, defaults);
assert.equal(csvParsed.format, 'csv');
assert.equal(csvParsed.entries.length, 2);
const day26 = csvParsed.entries.find((e) => e.date === '2026-12-26');
assert.ok(day26);
assert.equal(day26.note, 'Line one\nLine two, with "quotes"');
assert.equal(day26.winNote, '=SUM(A1) formula test');
assert.equal(day26.distractionNote, 'Checked phone');
assert.equal(day26.tomorrowFocus, 'Finish chapter 4');
assert.equal(day26.dayTag, 'exam');
assert.equal(day26.mood, 4);
assert.equal(day26.energy, 3);
assert.equal(day26.plannedHours, 3.5);
assert.equal(day26.items[0].metricTag, 'study_blocks');
assert.equal(day26.items[0].unitLabel, 'hour');
assert.equal(day26.score, 4);
assert.equal(csvParsed.warnings.length, 0);

const day27 = csvParsed.entries.find((e) => e.date === '2026-12-27');
assert.ok(day27);
assert.equal(day27.items.length, 0);
assert.equal(day27.dayTag, 'rest');
assert.equal(day27.note, 'Zero item rest day');

// Duplicate (date, activity_id) rows merge on CSV import
const dupCSV = [
  'date,activity_id,activity_name,type,points_per_unit,count,note',
  '2026-12-28,pos-study-block,Study,positive,2,1,First note',
  '2026-12-28,pos-study-block,Study,positive,2,2,Second note',
].join('\n');
const dupParsed = parseImportFile('dup.csv', dupCSV, defaults);
assert.equal(dupParsed.entries[0].items.length, 1);
assert.equal(dupParsed.entries[0].items[0].count, 3);
assert.equal(dupParsed.entries[0].score, 6);
assert.equal(dupParsed.entries[0].note, 'First note');
assert.ok(dupParsed.warnings.some((w) => w.includes('differing notes')));

// 12. JSON validation: duplicate dates, huge/negative/float values, bad settings, schema warning
const malformedJSON = JSON.stringify({
  app: 'OTHER',
  entries: [
    {
      date: '2026-12-25',
      updatedAt: '2026-12-25T10:00:00Z',
      items: [
        { activityId: 'a1', activityName: 'Valid', type: 'positive', pointsPerUnit: 2, count: 3 },
        { activityId: 'a2', activityName: 'Neg', type: 'positive', pointsPerUnit: 2, count: -5 },
        { activityId: 'a3', activityName: 'Huge', type: 'positive', pointsPerUnit: 1e308, count: 10 },
        { activityId: 'a4', activityName: 'Frac', type: 'positive', pointsPerUnit: 2, count: 0.7 },
      ],
    },
    {
      date: '2026-12-25',
      updatedAt: '2026-12-25T20:00:00Z',
      items: [
        { activityId: 'b1', activityName: 'Newer', type: 'positive', pointsPerUnit: 5, count: 2 },
      ],
    },
  ],
  activities: [
    { id: 'act-zero', name: 'ZeroPts', type: 'positive', points: 0 },
  ],
  settings: {
    dailyMinTarget: -50,
    weeklyTarget: -10,
    nextWeekGrowthPercent: 99,
    streakRule: 'bogus',
    theme: 'purple',
  },
});
const jsonParsed = parseImportFile('bad.json', malformedJSON, defaults);
assert.equal(jsonParsed.entries.length, 1); // deduplicated
assert.equal(jsonParsed.entries[0].score, 10); // kept newer updatedAt
assert.ok(jsonParsed.warnings.some((w) => w.includes('app tag')));
assert.ok(jsonParsed.warnings.some((w) => w.includes('schemaVersion')));
assert.ok(jsonParsed.warnings.some((w) => w.includes('Duplicate date')));
assert.ok(jsonParsed.warnings.some((w) => w.includes('overflowing')));
assert.ok(jsonParsed.warnings.some((w) => w.includes('non-positive count')));
assert.ok(jsonParsed.warnings.some((w) => w.includes('fractional count')));
assert.equal(jsonParsed.activities?.[0].points, 1);
assert.equal(jsonParsed.settings?.dailyMinTarget, 10);
assert.equal(jsonParsed.settings?.weeklyTarget, 70);
assert.equal(jsonParsed.settings?.nextWeekGrowthPercent, 5);
assert.equal(jsonParsed.settings?.streakRule, 'meets_min');
assert.equal(jsonParsed.settings?.theme, 'dark');

// 13. Updated 14 default activities, +1% default target & daily growth %
const v2Defaults = createDefaultActivities();
assert.equal(v2Defaults.length, 14);
const wins = v2Defaults.filter((a) => a.type === 'positive');
const penalties = v2Defaults.filter((a) => a.type === 'negative');
assert.equal(wins.length, 7);
assert.equal(penalties.length, 7);
assert.ok(wins.every((a) => a.points >= 1 && a.points <= 2));
assert.ok(penalties.every((a) => a.points <= -1 && a.points >= -2));
assert.equal(createDefaultSettings().nextWeekGrowthPercent, 1);
assert.equal(calculateDailyGrowthPercent(12, 10), 20);
assert.equal(calculateDailyGrowthPercent(4, -2), 300); // improvement from -2 to +4
assert.equal(calculateDailyGrowthPercent(10, 0), null);
assert.equal(calculateDailyGrowthPercent(10, null), null);
assert.equal(calculateNextWeekTarget(100, 1, 10).target, 101);

assert.equal(calculateNextWeekTarget(100, 1, 10).target, 101);

// 14. CBE Rate (Net CBE / Active Hours) & Efficiency % (Wins / (Wins + Penalties) * 100)
assert.equal(calculateCbeRate(29, 5.5), 5.27);
assert.equal(calculateCbeRate(12, 2.5), 4.8);
assert.equal(calculateCbeRate(10, 0), null);
assert.equal(calculateCbeRate(10, null), null);
assert.equal(calculateCbeRate(-4, 2), -2);
assert.equal(calculateEfficiencyPercent(36, -7), 83.7); // 36 / 43 * 100 = 83.72 -> 83.7
assert.equal(calculateEfficiencyPercent(10, 0), 100);
assert.equal(calculateEfficiencyPercent(0, -5), 0);
assert.equal(calculateEfficiencyPercent(0, 0), null);

// 15. Elapsed-Day Pace Average (skips freeze days) & Active Logged Average
const paceEntries: DailyEntry[] = [
  { date: '2026-12-21', items: [], positiveTotal: 20, negativeTotal: 0, score: 20, createdAt: '', updatedAt: '' }, // Mon
  { date: '2026-12-22', items: [], positiveTotal: 0, negativeTotal: 0, score: 0, dayTag: 'sick', createdAt: '', updatedAt: '' }, // Tue (frozen)
  // Wed 2026-12-23 skipped! (counts in elapsed pace denominator)
  { date: '2026-12-24', items: [], positiveTotal: 10, negativeTotal: 0, score: 10, createdAt: '', updatedAt: '' }, // Thu
];
const paceReport = buildWeeklyReport(
  paceEntries,
  '2026-12-21',
  { dailyMinTarget: 10, nextWeekGrowthPercent: 1, streakRule: 'meets_min' },
  '2026-12-24'
);
assert.equal(paceReport.elapsedActiveDays, 3); // Mon, Wed (skipped), Thu — Tue frozen skipped
assert.equal(paceReport.dailyAveragePace, 10); // (20 + 10) / 3 = 10
assert.equal(paceReport.dailyAverageActiveLogged, 15); // (20 + 10) / 2 = 15

// 16. Untouched default activities/settings use epoch updatedAt so they never clobber cloud edits on sign-in
assert.equal(createDefaultSettings().updatedAt, DEFAULT_EPOCH_ISO);
assert.equal(Date.parse(createDefaultSettings().updatedAt), 0);
assert.ok(
  createDefaultActivities().every((a) => a.updatedAt === DEFAULT_EPOCH_ISO)
);

// 17. Dynamic brand name & export filename slug helpers
assert.equal(formatBrandName('Alex'), 'ALEX CBE');
assert.equal(formatBrandName('  priya sharma  '), 'PRIYA SHARMA CBE');
assert.equal(formatBrandName(''), 'RISHI CBE');
assert.equal(formatBrandSlug('Alex'), 'alex');
assert.equal(formatBrandSlug('  Priya Sharma! '), 'priya-sharma');
assert.equal(formatBrandSlug(''), 'rishi');

// 18. Phase 1 interest presets: multi-select deduplication, blank slate & target scaling
assert.equal(INTEREST_PRESETS.length, 6);
const combinedPreset = buildActivitiesFromPresets(['student', 'fitness']);
const combinedNames = new Set(combinedPreset.map((a) => a.name.toLowerCase()));
assert.equal(combinedNames.size, combinedPreset.length); // no duplicate names (e.g. Excess Scrolling)
assert.ok(combinedPreset.some((a) => a.name === 'Deep Study'));
assert.ok(combinedPreset.some((a) => a.name === 'Workout Completed'));
assert.ok(combinedPreset.every((a) => (a.type === 'positive' ? a.points > 0 : a.points < 0)));
assert.equal(buildActivitiesFromPresets(['blank']).length, 0);
assert.equal(getRecommendedDailyTarget(['fitness']), 8);
assert.equal(getRecommendedDailyTarget(['student', 'creator']), 12);

// 19. Phase 2 customizable rings & universal category labels
const defaultRings = createDefaultRingConfig();
assert.equal(defaultRings.length, 2);
assert.deepEqual(defaultRings[0].categories, ['study']);
assert.deepEqual(defaultRings[1].categories, ['content', 'chess']);
const customRings = normalizeRingConfig([
  { label: '  Gym & Cardio  ', categories: ['discipline', 'invalid' as never], color: 'orange', dailyTarget: 3.4 },
  { label: '', categories: [], color: 'bogus' as never, dailyTarget: -5 },
]);
assert.equal(customRings[0].label, 'Gym & Cardio');
assert.deepEqual(customRings[0].categories, ['discipline']);
assert.equal(customRings[0].color, 'orange');
assert.equal(customRings[0].dailyTarget, 3);
assert.equal(customRings[1].label, defaultRings[1].label);
assert.equal(customRings[1].dailyTarget, undefined);
assert.equal(CATEGORY_LABELS.study, 'Learning & Work');
assert.equal(CATEGORY_LABELS.content, 'Creation & Projects');
assert.equal(CATEGORY_LABELS.chess, 'Hobbies & Health');

// 20. Phase 3 optional module toggles
const defaultMods = normalizeEnabledModules(undefined, '');
assert.equal(defaultMods.chessLichess, false);
assert.equal(defaultMods.focusTimer, true);
assert.equal(defaultMods.nightlyCheckin, true);
assert.equal(defaultMods.wellbeing, true);
const legacyChessMods = normalizeEnabledModules(undefined, 'DrNykterstein');
assert.equal(legacyChessMods.chessLichess, true); // auto-preserved for existing Lichess users
const customMods = normalizeEnabledModules({ focusTimer: false, chessLichess: true });
assert.equal(customMods.focusTimer, false);
assert.equal(customMods.chessLichess, true);
assert.equal(customMods.wellbeing, true);

console.log('ALL CBE CALCULATION & PERSISTENCE TESTS PASSED!');
