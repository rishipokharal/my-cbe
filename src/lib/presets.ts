import type {
  Activity,
  ActivityCategory,
  ActivityType,
  InterestPresetId,
  MetricTag,
} from '../types/cbe';
import { nowIso } from './defaults.ts';

export interface PresetActivityTemplate {
  id: string;
  name: string;
  type: ActivityType;
  points: number;
  category: ActivityCategory;
  unitLabel: string;
  dailyGoal?: number;
  metricTag?: MetricTag;
}

export interface InterestPreset {
  id: InterestPresetId;
  title: string;
  shortLabel: string;
  tagline: string;
  recommendedDailyMin: number;
  activities: PresetActivityTemplate[];
}

export const INTEREST_PRESETS: InterestPreset[] = [
  {
    id: 'student',
    title: 'Student / Exam Prep',
    shortLabel: 'Student',
    tagline: 'Deep study blocks, lectures, practice & revision vs. backlog.',
    recommendedDailyMin: 10,
    activities: [
      {
        id: 'pos-study-block',
        name: 'Deep Study',
        type: 'positive',
        points: 2,
        category: 'study',
        unitLabel: 'block',
        dailyGoal: 4,
        metricTag: 'study_blocks',
      },
      {
        id: 'pos-lecture-cleared',
        name: 'Lecture Cleared',
        type: 'positive',
        points: 2,
        category: 'study',
        unitLabel: 'lecture',
        dailyGoal: 2,
        metricTag: 'none',
      },
      {
        id: 'pos-practice-problem',
        name: 'Active Practice',
        type: 'positive',
        points: 1,
        category: 'study',
        unitLabel: 'problem',
        dailyGoal: 5,
        metricTag: 'problems_solved',
      },
      {
        id: 'pos-student-revision',
        name: 'Revision Session',
        type: 'positive',
        points: 2,
        category: 'study',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-no-phone',
        name: 'Phone-Free Focus',
        type: 'positive',
        points: 2,
        category: 'discipline',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'no_phone',
      },
      {
        id: 'neg-excess-scrolling',
        name: 'Excess Scrolling',
        type: 'negative',
        points: -2,
        category: 'distraction',
        unitLabel: 'session',
        metricTag: 'none',
      },
      {
        id: 'neg-pending-backlog',
        name: 'Pending Backlog',
        type: 'negative',
        points: -2,
        category: 'study',
        unitLabel: 'item',
        metricTag: 'none',
      },
      {
        id: 'neg-study-distraction',
        name: 'Study Distraction',
        type: 'negative',
        points: -1,
        category: 'distraction',
        unitLabel: 'time',
        metricTag: 'none',
      },
      {
        id: 'neg-passive-watching',
        name: 'Passive Watching',
        type: 'negative',
        points: -1,
        category: 'distraction',
        unitLabel: 'session',
        metricTag: 'none',
      },
      {
        id: 'neg-unfinished-task',
        name: 'Unfinished Task',
        type: 'negative',
        points: -1,
        category: 'discipline',
        unitLabel: 'task',
        metricTag: 'none',
      },
    ],
  },
  {
    id: 'creator',
    title: 'Creator / YouTube',
    shortLabel: 'Creator',
    tagline: 'Scripting, filming, editing & publishing vs. zero creation.',
    recommendedDailyMin: 8,
    activities: [
      {
        id: 'pos-creator-script',
        name: 'Script & Idea Work',
        type: 'positive',
        points: 2,
        category: 'content',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'shorts_work',
      },
      {
        id: 'pos-creator-film',
        name: 'Recording Session',
        type: 'positive',
        points: 2,
        category: 'content',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'shorts_work',
      },
      {
        id: 'pos-short-work',
        name: 'Editing Session',
        type: 'positive',
        points: 2,
        category: 'content',
        unitLabel: 'session',
        dailyGoal: 2,
        metricTag: 'shorts_work',
      },
      {
        id: 'pos-short-upload',
        name: 'Published Upload',
        type: 'positive',
        points: 2,
        category: 'content',
        unitLabel: 'upload',
        dailyGoal: 1,
        metricTag: 'shorts_uploaded',
      },
      {
        id: 'pos-creator-research',
        name: 'Channel Analytics',
        type: 'positive',
        points: 1,
        category: 'content',
        unitLabel: 'review',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'neg-zero-creation',
        name: 'Zero Creation',
        type: 'negative',
        points: -2,
        category: 'content',
        unitLabel: 'day',
        metricTag: 'none',
      },
      {
        id: 'neg-excess-scrolling',
        name: 'Excess Scrolling',
        type: 'negative',
        points: -2,
        category: 'distraction',
        unitLabel: 'session',
        metricTag: 'none',
      },
      {
        id: 'neg-passive-watching',
        name: 'Passive Watching',
        type: 'negative',
        points: -1,
        category: 'distraction',
        unitLabel: 'session',
        metricTag: 'none',
      },
      {
        id: 'neg-creator-delayed',
        name: 'Delayed Upload',
        type: 'negative',
        points: -2,
        category: 'content',
        unitLabel: 'post',
        metricTag: 'none',
      },
      {
        id: 'neg-unfinished-task',
        name: 'Unfinished Task',
        type: 'negative',
        points: -1,
        category: 'discipline',
        unitLabel: 'task',
        metricTag: 'none',
      },
    ],
  },
  {
    id: 'fitness',
    title: 'Fitness & Health',
    shortLabel: 'Fitness',
    tagline: 'Workouts, steps, clean meals & sleep vs. junk food & skips.',
    recommendedDailyMin: 8,
    activities: [
      {
        id: 'pos-fit-workout',
        name: 'Workout Completed',
        type: 'positive',
        points: 2,
        category: 'discipline',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-fit-steps',
        name: '10k Steps / Walk',
        type: 'positive',
        points: 2,
        category: 'discipline',
        unitLabel: 'goal',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-fit-meals',
        name: 'Clean Meal',
        type: 'positive',
        points: 1,
        category: 'discipline',
        unitLabel: 'meal',
        dailyGoal: 3,
        metricTag: 'none',
      },
      {
        id: 'pos-fit-hydration',
        name: 'Water Goal Hit',
        type: 'positive',
        points: 1,
        category: 'discipline',
        unitLabel: 'day',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-fit-sleep',
        name: 'Sleep 7h+',
        type: 'positive',
        points: 2,
        category: 'discipline',
        unitLabel: 'night',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-fit-stretch',
        name: 'Mobility / Stretch',
        type: 'positive',
        points: 1,
        category: 'custom',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'neg-fit-missed',
        name: 'Missed Workout',
        type: 'negative',
        points: -2,
        category: 'discipline',
        unitLabel: 'day',
        metricTag: 'none',
      },
      {
        id: 'neg-fit-junk',
        name: 'Junk Food',
        type: 'negative',
        points: -2,
        category: 'distraction',
        unitLabel: 'meal',
        metricTag: 'none',
      },
      {
        id: 'neg-fit-late-sleep',
        name: 'Late Night Screen',
        type: 'negative',
        points: -1,
        category: 'distraction',
        unitLabel: 'night',
        metricTag: 'none',
      },
      {
        id: 'neg-excess-scrolling',
        name: 'Excess Scrolling',
        type: 'negative',
        points: -2,
        category: 'distraction',
        unitLabel: 'session',
        metricTag: 'none',
      },
    ],
  },
  {
    id: 'coding',
    title: 'Coding / Career',
    shortLabel: 'Coding',
    tagline: 'Deep coding, shipped work & DSA practice vs. context switching.',
    recommendedDailyMin: 10,
    activities: [
      {
        id: 'pos-study-block',
        name: 'Deep Coding',
        type: 'positive',
        points: 2,
        category: 'study',
        unitLabel: 'block',
        dailyGoal: 4,
        metricTag: 'study_blocks',
      },
      {
        id: 'pos-practice-problem',
        name: 'Problem Solved',
        type: 'positive',
        points: 1,
        category: 'study',
        unitLabel: 'problem',
        dailyGoal: 4,
        metricTag: 'problems_solved',
      },
      {
        id: 'pos-code-ship',
        name: 'Shipped Feature / PR',
        type: 'positive',
        points: 2,
        category: 'content',
        unitLabel: 'item',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-code-reading',
        name: 'Docs / Tech Reading',
        type: 'positive',
        points: 1,
        category: 'study',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-no-phone',
        name: 'Phone-Free Focus',
        type: 'positive',
        points: 2,
        category: 'discipline',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'no_phone',
      },
      {
        id: 'neg-code-switching',
        name: 'Context Switching',
        type: 'negative',
        points: -1,
        category: 'distraction',
        unitLabel: 'time',
        metricTag: 'none',
      },
      {
        id: 'neg-code-tutorial',
        name: 'Tutorial Trap',
        type: 'negative',
        points: -1,
        category: 'distraction',
        unitLabel: 'session',
        metricTag: 'none',
      },
      {
        id: 'neg-excess-scrolling',
        name: 'Excess Scrolling',
        type: 'negative',
        points: -2,
        category: 'distraction',
        unitLabel: 'session',
        metricTag: 'none',
      },
      {
        id: 'neg-pending-backlog',
        name: 'Avoided Hard Task',
        type: 'negative',
        points: -2,
        category: 'study',
        unitLabel: 'task',
        metricTag: 'none',
      },
      {
        id: 'neg-unfinished-task',
        name: 'Unfinished Task',
        type: 'negative',
        points: -1,
        category: 'discipline',
        unitLabel: 'task',
        metricTag: 'none',
      },
    ],
  },
  {
    id: 'balanced',
    title: 'Balanced / General',
    shortLabel: 'Balanced',
    tagline: 'Focus, movement, reading & rest vs. everyday distractions.',
    recommendedDailyMin: 8,
    activities: [
      {
        id: 'pos-bal-focus',
        name: 'Focus Block',
        type: 'positive',
        points: 2,
        category: 'study',
        unitLabel: 'block',
        dailyGoal: 3,
        metricTag: 'study_blocks',
      },
      {
        id: 'pos-bal-move',
        name: 'Daily Movement',
        type: 'positive',
        points: 2,
        category: 'discipline',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-bal-read',
        name: 'Reading Session',
        type: 'positive',
        points: 1,
        category: 'study',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-bal-hobby',
        name: 'Skill / Hobby Time',
        type: 'positive',
        points: 1,
        category: 'chess',
        unitLabel: 'session',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-fit-sleep',
        name: 'Sleep 7h+',
        type: 'positive',
        points: 2,
        category: 'discipline',
        unitLabel: 'night',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'pos-bal-plan',
        name: 'Planned Tomorrow',
        type: 'positive',
        points: 1,
        category: 'discipline',
        unitLabel: 'day',
        dailyGoal: 1,
        metricTag: 'none',
      },
      {
        id: 'neg-excess-scrolling',
        name: 'Excess Scrolling',
        type: 'negative',
        points: -2,
        category: 'distraction',
        unitLabel: 'session',
        metricTag: 'none',
      },
      {
        id: 'neg-bal-procrastinate',
        name: 'Procrastination',
        type: 'negative',
        points: -2,
        category: 'distraction',
        unitLabel: 'time',
        metricTag: 'none',
      },
      {
        id: 'neg-fit-junk',
        name: 'Junk Food',
        type: 'negative',
        points: -1,
        category: 'distraction',
        unitLabel: 'meal',
        metricTag: 'none',
      },
      {
        id: 'neg-unfinished-task',
        name: 'Unfinished Task',
        type: 'negative',
        points: -1,
        category: 'discipline',
        unitLabel: 'task',
        metricTag: 'none',
      },
    ],
  },
  {
    id: 'blank',
    title: 'Start Blank / Custom',
    shortLabel: 'Custom',
    tagline: 'Clean slate — build your own Wins & Penalties from scratch.',
    recommendedDailyMin: 5,
    activities: [],
  },
];

export const INTEREST_PRESET_MAP = new Map<InterestPresetId, InterestPreset>(
  INTEREST_PRESETS.map((p) => [p.id, p])
);

export function getPresetLabel(id: InterestPresetId): string {
  return INTEREST_PRESET_MAP.get(id)?.shortLabel ?? id;
}

export function getRecommendedDailyTarget(
  presetIds: InterestPresetId[]
): number {
  const valid = presetIds
    .map((id) => INTEREST_PRESET_MAP.get(id))
    .filter((p): p is InterestPreset => Boolean(p));
  if (valid.length === 0) return 10;
  if (valid.length === 1) return valid[0].recommendedDailyMin;
  const maxMin = Math.max(...valid.map((p) => p.recommendedDailyMin));
  return Math.min(20, maxMin + Math.min(4, (valid.length - 1) * 2));
}

/**
 * Merges 1–3 selected presets into a deduplicated, ordered list of Activity records.
 * Deduplicates by lowercase name and ID so combining presets never adds duplicate penalties.
 */
export function buildActivitiesFromPresets(
  presetIds: InterestPresetId[],
  timestamp: string = nowIso()
): Activity[] {
  if (presetIds.includes('blank')) {
    return [];
  }

  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const wins: PresetActivityTemplate[] = [];
  const penalties: PresetActivityTemplate[] = [];

  for (const pid of presetIds) {
    const preset = INTEREST_PRESET_MAP.get(pid);
    if (!preset) continue;
    for (const item of preset.activities) {
      const nameKey = item.name.trim().toLowerCase();
      if (seenIds.has(item.id) || seenNames.has(nameKey)) continue;
      seenIds.add(item.id);
      seenNames.add(nameKey);
      if (item.type === 'positive') {
        wins.push(item);
      } else {
        penalties.push(item);
      }
    }
  }

  return [...wins, ...penalties].map((item, idx) => ({
    id: item.id,
    name: item.name,
    type: item.type,
    points: item.type === 'negative' ? -Math.abs(item.points) : Math.abs(item.points),
    category: item.category,
    unitLabel: item.unitLabel,
    dailyGoal: item.dailyGoal,
    metricTag: item.metricTag ?? 'none',
    isDefault: false,
    archived: false,
    sortOrder: idx + 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  }));
}
