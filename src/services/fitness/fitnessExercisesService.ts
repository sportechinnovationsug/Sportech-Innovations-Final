import { searchFields, smartFilter } from '../../utils/smartSearch';
import { getSupabase } from '../../backend/supabase/client';
import { extractYouTubeVideoId } from '../../utils/streamEmbed';
import { captionsProblem, needsCaptions, toLanguage, type SessionLanguage } from './fitnessLanguages';

/** Sportech Fitness, piece F4: the exercise library. */
export const EXERCISE_LEVELS = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const;
export const EXERCISE_BODY_PARTS = {
  whole_body: 'Whole body', legs: 'Legs', core: 'Stomach and core', chest: 'Chest', back: 'Back', arms: 'Arms and shoulders',
  heart: 'Heart and lungs', flexibility: 'Stretching',
} as const;
export const EXERCISE_EQUIPMENT = { none: 'No equipment', simple: 'Simple equipment', field: 'Sports field' } as const;

export type ExerciseLevel = keyof typeof EXERCISE_LEVELS;
export type ExerciseBodyPart = keyof typeof EXERCISE_BODY_PARTS;
export type ExerciseEquipment = keyof typeof EXERCISE_EQUIPMENT;

export const EXERCISE_LIMITS = { name: 80, line: 160, steps: 8, safetyTips: 5, equipmentNote: 80, picture: 200000 } as const;

export interface FitnessExercise {
  id: string;
  name: string;
  youtubeId: string | null;
  picture: string | null;
  steps: string[];
  safetyTips: string[];
  level: ExerciseLevel;
  bodyPart: ExerciseBodyPart;
  equipment: ExerciseEquipment;
  equipmentNote: string;
  language: SessionLanguage;
  /** For Luganda and Swahili: the administrator confirmed them. */
  englishCaptions: boolean;
  isShown: boolean;
}

/** What the form holds; the video is still the link that was typed. */
export interface ExerciseInput extends Omit<FitnessExercise, 'id' | 'youtubeId'> { videoLink: string }

export const NEW_EXERCISE: ExerciseInput = {
  name: '', videoLink: '', picture: null, steps: [''], safetyTips: [''], level: 'beginner', bodyPart: 'whole_body',
  equipment: 'none', equipmentNote: '', language: 'en', englishCaptions: false, isShown: false,
};

export const toInput = ({ id: _id, youtubeId, ...e }: FitnessExercise): ExerciseInput => ({
  ...e,
  videoLink: youtubeId ? `https://youtu.be/${youtubeId}` : '',
  steps: e.steps.length ? e.steps : [''],
  safetyTips: e.safetyTips.length ? e.safetyTips : [''],
});

const lines = (list: string[]) => list.map((t) => t.trim()).filter(Boolean);

/** What is still wrong or missing, in plain words. Empty = fine. */
export function exerciseProblem(e: ExerciseInput): string {
  if (e.name.trim().length < 2) return 'Please give the exercise a name.';
  if (e.videoLink.trim() && !extractYouTubeVideoId(e.videoLink)) return 'This is not a YouTube video link. Open the video on YouTube, press Share, and copy the link.';
  if (!e.isShown) return '';
  const missing = [
    ...(e.videoLink.trim() ? [] : ['a video']),
    ...(lines(e.steps).length ? [] : ['a step']),
    ...(lines(e.safetyTips).length ? [] : ['a safety tip']),
  ];
  return missing.length ? `Before this exercise can be shown, please add ${missing.join(' and ')}. You can also save it as hidden.` : captionsProblem(e);
}

export const toColumns = (e: ExerciseInput) => ({
  name: e.name.trim(),
  youtube_id: extractYouTubeVideoId(e.videoLink),
  picture: e.picture,
  steps: lines(e.steps),
  safety_tips: lines(e.safetyTips),
  level: e.level,
  body_part: e.bodyPart,
  equipment: e.equipment,
  equipment_note: e.equipment === 'none' ? null : e.equipmentNote.trim() || null,
  language: e.language,
  english_captions: needsCaptions(e.language) && e.englishCaptions,
  is_shown: e.isShown,
});

type Row = Record<string, unknown>;
const fromRow = (r: Row): FitnessExercise => ({
  id: String(r.id),
  name: String(r.name),
  youtubeId: (r.youtube_id as string) || null,
  picture: (r.picture as string) || null,
  steps: (r.steps as string[]) || [],
  safetyTips: (r.safety_tips as string[]) || [],
  level: r.level as ExerciseLevel,
  bodyPart: r.body_part as ExerciseBodyPart,
  equipment: r.equipment as ExerciseEquipment,
  equipmentNote: (r.equipment_note as string) || '',
  language: toLanguage(r.language),
  englishCaptions: r.english_captions === true,
  isShown: r.is_shown === true,
});

export interface ExerciseFilter { search: string; level: string; bodyPart: string; equipment: string; language: string; shown: string }
export const NO_FILTER: ExerciseFilter = { search: '', level: '', bodyPart: '', equipment: '', language: '', shown: '' };

const EXERCISE_FIELDS = searchFields<FitnessExercise>([10, (e) => e.name], [3, (e) => [e.equipmentNote, e.bodyPart]]);

export const filterExercises = (all: FitnessExercise[], f: ExerciseFilter) => {
  return smartFilter(all, f.search, EXERCISE_FIELDS).filter(
    (e) =>
      (!f.level || e.level === f.level) &&
      (!f.bodyPart || e.bodyPart === f.bodyPart) &&
      (!f.equipment || e.equipment === f.equipment) &&
      (!f.language || e.language === f.language) &&
      (!f.shown || e.isShown === (f.shown === 'shown'))
  );
};

function fail(error: { code?: string; message?: string }): never {
  if (error.code === '23505') throw new Error('There is already an exercise with this name in this language. Please choose another name.');
  if (error.code === '23514') throw new Error('Something is missing or too long. Please check the fields.');
  if (error.code === '23503') throw new Error('This exercise is used in a programme. Take it out of the programme first, or choose Hide.');
  if (error.code === '55006') throw new Error('This exercise is used in a programme that is shown. Hide the programme first, or take the exercise out of it.');
  if (error.code === '42501') throw new Error(/confirm your age/i.test(error.message || '') ? error.message : 'Only a Fitness administrator can do this.');
  throw new Error('This did not work. Please check your connection and try again.');
}
const changed = (data: unknown[] | null) => {
  if (!data?.length) throw new Error('This exercise was not found. It may have been deleted by someone else.');
};

const table = () => getSupabase().from('fitness_exercises');

export const fitnessExercisesService = {
  async list(): Promise<FitnessExercise[]> {
    const { data, error } = await table().select('*').order('name').limit(1000);
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(fromRow);
  },
  async create(input: ExerciseInput): Promise<void> {
    const { error } = await table().insert(toColumns(input));
    if (error) fail(error);
  },
  async update(id: string, input: ExerciseInput): Promise<void> {
    const { data, error } = await table().update(toColumns(input)).eq('id', id).select('id');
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
