/** Surveys. The rules are in 20270102000086_surveys.sql: answers are anonymous, and a child is never asked. */
export type QuestionKind = 'stars' | 'score' | 'yesno' | 'choice' | 'choices' | 'text';
export interface SurveyQuestion { id: string; kind: QuestionKind; text: string; must: boolean; options?: string[] }
export type SurveyValue = number | boolean | string | number[];
export type SurveyAnswers = Record<string, SurveyValue>;
export interface SurveyToFill { id: string; title: string; intro: string; questions: SurveyQuestion[]; about: string; aboutTitle: string | null }

export type SurveyMoment = 'leave' | 'help' | 'course' | 'order' | 'app' | 'link';
export type SurveyAudience = 'everyone' | 'education' | 'podcast' | 'shop' | 'fitness';
export interface SurveyRow {
  id: string;
  title: string;
  intro: string;
  moment: SurveyMoment;
  audience: SurveyAudience;
  questions: SurveyQuestion[];
  status: 'draft' | 'live' | 'closed';
  againDays: number | null;
  endsOn: string | null;
  /** Still published, but the last day is over. */
  ended: boolean;
  key: string | null;
  changedAt: string;
  answers: number;
  asked: number | null;
}
export interface SurveyList { mayPublish: boolean; surveys: SurveyRow[] }
export interface QuestionResult { id: string; answered: number; average: number | null; counts: Record<string, number> | null; texts: { text: string; day: string }[] | null }
export interface SurveyResults { survey: SurveyRow; total: number; questions: QuestionResult[]; abouts: { about: string; title: string; answers: number }[] }

export const MOMENTS: Record<SurveyMoment, { name: string; text: string }> = {
  leave: { name: 'When somebody deletes the account', text: 'Shown in the settings, before the account is deleted. Never required.' },
  help: { name: 'After an answer of the help desk', text: 'A link in the email with the answer.' },
  course: { name: 'After a certificate', text: 'Shown once for each certificate, in the 60 days after it.' },
  order: { name: 'After a delivered order', text: 'Shown once for each order, in the 30 days after it arrived.' },
  app: { name: 'While using the application', text: 'Shown to people who joined at least 14 days ago.' },
  link: { name: 'By a link you share', text: 'For WhatsApp, email or a poster. People do not need an account.' },
};
export const AUDIENCES: Record<SurveyAudience, string> = { everyone: 'Everyone with an account', education: 'People with a course', podcast: 'People in Podcast', shop: 'People who ordered in the Shop', fitness: 'People in Fitness' };
export const KINDS: Record<QuestionKind, string> = { stars: 'Stars, 1 to 5', score: 'Number, 0 to 10', yesno: 'Yes or no', choice: 'One choice', choices: 'Several choices', text: 'Own words' };

/** The first question that must be answered and is not; '' when all is well. */
export function missingAnswer(questions: SurveyQuestion[], answers: SurveyAnswers): string {
  const empty = (v: SurveyValue | undefined) => v === undefined || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && v.length === 0);
  const first = questions.find((q) => q.must && empty(answers[q.id]));
  if (first) return `Please answer: ${first.text}`;
  return questions.every((q) => empty(answers[q.id])) ? 'Please answer at least one question.' : '';
}

/** The places on the scale of a question, with their words. */
export function answerRows(q: SurveyQuestion): { key: string; label: string }[] {
  if (q.kind === 'stars') return [5, 4, 3, 2, 1].map((n) => ({ key: String(n), label: `${n} ${n === 1 ? 'star' : 'stars'}` }));
  if (q.kind === 'score') return Array.from({ length: 11 }, (_, i) => ({ key: String(10 - i), label: String(10 - i) }));
  if (q.kind === 'yesno') return [{ key: 'true', label: 'Yes' }, { key: 'false', label: 'No' }];
  return (q.options || []).map((label, i) => ({ key: String(i), label }));
}

/** Net Promoter Score: the share of 9 and 10, minus the share of 0 to 6. From -100 to 100. */
export function promoterScore(counts: Record<string, number>): number | null {
  const sum = (from: number, to: number) => Object.entries(counts).reduce((n, [k, c]) => (Number(k) >= from && Number(k) <= to ? n + c : n), 0);
  const all = sum(0, 10);
  return all === 0 ? null : Math.round(((sum(9, 10) - sum(0, 6)) / all) * 100);
}

/** A cell for a spreadsheet. A text that starts like a formula gets a ' so that it is never run. */
const cell = (value: unknown): string => {
  const text = String(value ?? '');
  return `"${(/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text) ? `'${text}` : text).replace(/"/g, '""')}"`;
};
export function resultsCsv(r: SurveyResults): string {
  const rows: unknown[][] = [['Survey', r.survey.title], ['Answers', r.total], [], ['Question', 'Answer', 'People', 'Day']];
  r.survey.questions.forEach((q) => {
    const result = r.questions.find((x) => x.id === q.id);
    if (!result) return;
    if (q.kind === 'text') (result.texts || []).forEach((t) => rows.push([q.text, t.text, 1, t.day]));
    else answerRows(q).forEach((a) => rows.push([q.text, a.label, result.counts?.[a.key] || 0, '']));
    if (result.average !== null) rows.push([q.text, 'Average', result.average, '']);
  });
  // The mark at the start tells Excel that the text is UTF-8.
  return `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`;
}

export const surveyLink = (key: string, origin: string): string => `${origin}/?survey=${key}`;
/** Places where a small invitation disturbs nobody: no lesson, test, training, checkout or admin work. */
export const CALM_VIEWS = ['innovations', 'gateway', 'home', 'platform-home', 'courses', 'about', 'contact', 'my-account', 'sportech-podcast'];
