/** Emails of step 6 of the Monitoring Centre: the week in numbers, and a possible leak of personal data. */
import { build, type EmailMessage } from './emailTemplates';
import { dayName, GROUPS, reportValue, shortDay, type ReportKey, type ReportNumbers } from './reports';

export interface WeekEmailData {
  from?: string;
  to?: string;
  now?: ReportNumbers;
  before?: ReportNumbers;
  waiting?: Record<'messages' | 'parents' | 'questions' | 'errors' | 'security' | 'refunds', number>;
}
const LABEL = Object.fromEntries(GROUPS.flatMap((g) => g.lines.map((l) => [l.id, l.label]))) as Record<ReportKey, string>;
/** The few numbers that say whether Sportech works for people. The rest is in the month report. */
const LINES: ReportKey[] = ['joined', 'enrolled', 'lessons', 'orders', 'paid', 'money', 'messages', 'late', 'visitors', 'errors'];
const WAITING: [keyof NonNullable<WeekEmailData['waiting']>, string, string][] = [
  ['messages', 'message in the help desk', 'messages in the help desk'], ['parents', 'parent request', 'parent requests'], ['questions', 'question of a learner', 'questions of learners'], ['refunds', 'refund', 'refunds'], ['errors', 'serious error', 'serious errors'], ['security', 'security event', 'security events'],
];
const list = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`);

export function ownerWeekEmail(d: WeekEmailData, site: string): EmailMessage | null {
  const { now, before, waiting } = d;
  if (!d.from || !d.to || !now || !before) return null;
  const open = WAITING.flatMap(([id, one, many]) => { const n = Number(waiting?.[id]) || 0; return n ? [`${n} ${n === 1 ? one : many}`] : []; });
  return build({
    service: 'Monitoring Centre',
    subject: `Your week at Sportech: ${shortDay(d.from)} to ${shortDay(d.to)}`,
    heading: 'Your week in numbers',
    paragraphs: [`From ${dayName(d.from)} to ${dayName(d.to)}, with the week before in brackets.`, open.length ? `Waiting for your team now: ${list(open)}.` : 'Nothing is waiting for your team.'],
    rows: LINES.filter((id) => now[id] !== undefined).map((id) => [LABEL[id], `${reportValue(id, now[id])}${before[id] === undefined ? '' : ` (${reportValue(id, before[id]).replace('UGX ', '')})`}`]),
    button: { label: 'Open the website', url: `${site}/?section=sportech-education` },
    reason: 'You receive this email every Monday because you are the super admin of Sportech.',
    internal: true,
  });
}

export function ownerLeakEmail(a: { by?: string | null }, site: string): EmailMessage {
  return build({
    service: 'Monitoring Centre',
    subject: 'Urgent: personal data may have leaked',
    heading: 'Personal data may have leaked',
    paragraphs: [`${a.by || 'Your monitoring team'} wrote an incident in the diary and marked that somebody may have seen personal data of other people.`, 'Please look at it today. The law of Uganda asks you to tell the Personal Data Protection Office immediately.', 'Sign in, open the admin page and choose Monitoring Centre, then Reports, then Diary.'],
    button: { label: 'Open the website', url: `${site}/?section=sportech-education` },
    reason: 'You received this email because you are the super admin of Sportech.',
    internal: true,
  });
}
