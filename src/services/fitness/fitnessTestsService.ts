import { getSupabase } from '../../backend/supabase/client';
import { extractYouTubeVideoId } from '../../utils/streamEmbed';
import { EXERCISE_LIMITS, type ExerciseEquipment } from './fitnessExercisesService';
import { captionsProblem, needsCaptions, toLanguage, type SessionLanguage } from './fitnessLanguages';
import type { TestMeasure, TestResult } from './testResults';

/** Sportech Fitness, piece F12: fitness tests and the own results. */
export const TEST_MEASURES: Record<TestMeasure, string> = {
  times: 'How many times (more is better)',
  hold: 'How long you can hold it (longer is better)',
  race: 'How fast you finish (faster is better)',
  distance: 'How far, in metres (further is better)',
};
export const hasTimeLimit = (m: TestMeasure) => m === 'times' || m === 'distance';

export interface FitnessTest {
  id: string;
  name: string;
  youtubeId: string | null;
  steps: string[];
  safetyTips: string[];
  measure: TestMeasure;
  /** Seconds; null: no time limit. */
  timeLimit: number | null;
  equipment: ExerciseEquipment;
  equipmentNote: string;
  language: SessionLanguage;
  englishCaptions: boolean;
  isShown: boolean;
}

/** What the form holds; the video link and the time limit are still as typed. */
export interface TestInput extends Omit<FitnessTest, 'id' | 'youtubeId' | 'timeLimit'> { videoLink: string; timeLimit: string }

export const NEW_TEST: TestInput = {
  name: '', videoLink: '', steps: [''], safetyTips: [''], measure: 'times', timeLimit: '60', equipment: 'none', equipmentNote: '', language: 'en', englishCaptions: false, isShown: false,
};

export const testToInput = ({ id: _id, youtubeId, timeLimit, ...t }: FitnessTest): TestInput => ({
  ...t,
  videoLink: youtubeId ? `https://youtu.be/${youtubeId}` : '',
  timeLimit: timeLimit ? String(timeLimit) : '',
  steps: t.steps.length ? t.steps : [''],
  safetyTips: t.safetyTips.length ? t.safetyTips : [''],
});

const lines = (list: string[]) => list.map((t) => t.trim()).filter(Boolean);

/** What is still wrong or missing, in plain words. Empty = fine. */
export function testProblem(t: TestInput): string {
  if (t.name.trim().length < 2) return 'Please give the test a name.';
  if (t.videoLink.trim() && !extractYouTubeVideoId(t.videoLink)) return 'This is not a YouTube video link. Open the video on YouTube, press Share, and copy the link.';
  if (hasTimeLimit(t.measure) && t.timeLimit.trim()) {
    const limit = Number(t.timeLimit);
    if (!Number.isInteger(limit) || limit < 5 || limit > 3600) return 'The time limit must be between 5 and 3600 seconds. Leave it empty for no limit.';
  }
  if (!t.isShown) return '';
  const missing = [
    ...(t.videoLink.trim() ? [] : ['a video']),
    ...(lines(t.steps).length ? [] : ['a step']),
    ...(lines(t.safetyTips).length ? [] : ['a safety tip']),
  ];
  return missing.length ? `Before this test can be shown, please add ${missing.join(' and ')}. You can also save it as hidden.` : captionsProblem(t);
}

export const testToColumns = (t: TestInput) => ({
  name: t.name.trim().slice(0, EXERCISE_LIMITS.name),
  youtube_id: extractYouTubeVideoId(t.videoLink),
  steps: lines(t.steps),
  safety_tips: lines(t.safetyTips),
  measure: t.measure,
  time_limit: hasTimeLimit(t.measure) && t.timeLimit.trim() ? Number(t.timeLimit) : null,
  equipment: t.equipment,
  equipment_note: t.equipment === 'none' ? null : t.equipmentNote.trim() || null,
  language: t.language,
  english_captions: needsCaptions(t.language) && t.englishCaptions,
  is_shown: t.isShown,
});

type Row = Record<string, unknown>;
const fromRow = (r: Row): FitnessTest => ({
  id: String(r.id),
  name: String(r.name),
  youtubeId: (r.youtube_id as string) || null,
  steps: (r.steps as string[]) || [],
  safetyTips: (r.safety_tips as string[]) || [],
  measure: r.measure as TestMeasure,
  timeLimit: r.time_limit === null || r.time_limit === undefined ? null : Number(r.time_limit),
  equipment: r.equipment as ExerciseEquipment,
  equipmentNote: (r.equipment_note as string) || '',
  language: toLanguage(r.language),
  englishCaptions: r.english_captions === true,
  isShown: r.is_shown === true,
});

function fail(error: { code?: string; message?: string }): never {
  if (error.code === '23505') throw new Error('There is already a test with this name in this language. Please choose another name.');
  if (error.code === '23514') throw new Error('Something is missing or too long. Please check the fields.');
  if (error.code === '55006') throw new Error('People already saved results for this test, so how it is measured and the time limit cannot change. Please add a new test instead.');
  if (error.code === '42501') throw new Error(/confirm your age/i.test(error.message || '') ? error.message : 'Only a Fitness administrator can do this.');
  throw new Error('This did not work. Please check your connection and try again.');
}
const changed = (data: unknown[] | null) => {
  if (!data?.length) throw new Error('This test was not found. It may have been deleted by someone else.');
};
const table = () => getSupabase().from('fitness_tests');

/** For administrators: all tests, also hidden ones. */
export const fitnessTestsAdminService = {
  async list(): Promise<FitnessTest[]> {
    const { data, error } = await table().select('*').order('name').limit(500);
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(fromRow);
  },
  async create(input: TestInput): Promise<void> {
    const { error } = await table().insert(testToColumns(input));
    if (error) fail(error);
  },
  async update(id: string, input: TestInput): Promise<void> {
    const { data, error } = await table().update(testToColumns(input)).eq('id', id).select('id');
    if (error) fail(error);
    changed(data);
  },
  async setShown(id: string, isShown: boolean): Promise<void> {
    const { data, error } = await table().update({ is_shown: isShown }).eq('id', id).select('id');
    if (error) fail(error);
    changed(data);
  },
  async remove(id: string): Promise<void> {
    const { data, error } = await table().delete().eq('id', id).select('id');
    if (error) fail(error);
    changed(data);
  },
};

/** For people: the shown tests and the own results. */
export const fitnessTestsService = {
  async list(): Promise<FitnessTest[]> {
    const { data, error } = await getSupabase().rpc('fitness_test_list');
    if (error) throw new Error('The fitness tests could not be loaded. Please check your connection.');
    return ((data ?? []) as Row[]).map((r) => fromRow({ ...r, is_shown: true }));
  },
  /** Newest first. */
  async results(): Promise<TestResult[]> {
    const { data, error } = await getSupabase().from('fitness_test_results').select('id,test_id,test_name,measure,value,done_at').order('done_at', { ascending: false }).limit(1000);
    if (error) throw new Error('Your test results could not be loaded. Please check your connection.');
    return ((data ?? []) as Row[]).map((r) => ({
      id: String(r.id), testId: (r.test_id as string) || null, testName: String(r.test_name), measure: r.measure as TestMeasure, value: Number(r.value), doneAt: String(r.done_at),
    }));
  },
  async save(id: string, test: string, value: number): Promise<void> {
    const { error } = await getSupabase().rpc('fitness_save_test_result', { p_id: id, p_test: test, p_value: value });
    if (error) throw new Error(['42501', 'P0002', '22023'].includes(error.code) ? error.message : 'Your result is not saved yet. Please check your connection and try again.');
  },
  async removeResult(id: string): Promise<void> {
    const { error } = await getSupabase().from('fitness_test_results').delete().eq('id', id);
    if (error) throw new Error('The result was not deleted. Please check your connection and try again.');
  },
};
