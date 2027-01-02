/** The month report, the weekly email, the diary and the launch checklist. The rules are in 20270102000089_reports.sql. */
import { change } from './appUse';

export type ReportKey = 'joined' | 'left' | 'accounts' | 'enrolled' | 'lessons' | 'certificates' | 'orders' | 'paid' | 'money' | 'refunds' | 'messages' | 'answered' | 'late' | 'surveys' | 'visits' | 'visitors' | 'errors' | 'security';
/** money only for the owner; visits only for days that were counted. */
export type ReportNumbers = Partial<Record<ReportKey, number>> & { visitsSince?: string };
export interface DiaryLine { kind: 'incident' | 'change'; title: string; day: string; solvedOn: string | null }
export interface MonthReport { month: string; start: string; running: boolean; until: string; now: ReportNumbers; before: ReportNumbers | null; diary: DiaryLine[] }

export const GROUPS: { title: string; lines: { id: ReportKey; label: string }[] }[] = [
  { title: 'People', lines: [{ id: 'joined', label: 'New accounts' }, { id: 'left', label: 'Accounts deleted' }, { id: 'accounts', label: 'Accounts at the end' }] },
  { title: 'Learning', lines: [{ id: 'enrolled', label: 'Started a course' }, { id: 'lessons', label: 'Sub-modules finished' }, { id: 'certificates', label: 'Certificates given' }] },
  { title: 'Shop and payments', lines: [{ id: 'orders', label: 'Orders' }, { id: 'paid', label: 'Online payments' }, { id: 'money', label: 'Money received online' }, { id: 'refunds', label: 'Payments given back' }] },
  { title: 'Help desk', lines: [{ id: 'messages', label: 'Messages received' }, { id: 'answered', label: 'People answered' }, { id: 'late', label: 'Waited more than 2 working days' }, { id: 'surveys', label: 'Surveys filled in' }] },
  { title: 'The application', lines: [{ id: 'visits', label: 'Visits' }, { id: 'visitors', label: 'Visitors (devices)' }, { id: 'errors', label: 'Kinds of errors met' }, { id: 'security', label: 'Security events' }] },
];
const count = (n: number) => n.toLocaleString('en-GB');
export const reportValue = (id: ReportKey, n: number | undefined): string => (n === undefined ? 'Not counted' : id === 'money' ? `UGX ${count(n)}` : count(n));
/** "+4", "-2", "the same", with the percentage only when both numbers are large enough. '' without an earlier number. */
export function difference(id: ReportKey, now: number | undefined, before: number | undefined): string {
  if (now === undefined || before === undefined) return '';
  if (now === before) return 'the same';
  const by = now - before;
  const percent = id === 'money' ? null : change(now, before);
  return `${by > 0 ? '+' : '−'}${reportValue(id, Math.abs(by))}${percent === null ? '' : ` (${percent > 0 ? '+' : '−'}${Math.abs(percent)}%)`}`;
}
/** Only the lines that this person may see. */
export const groupsFor = (now: ReportNumbers) => GROUPS.map((g) => ({ ...g, lines: g.lines.filter((l) => l.id !== 'money' || now.money !== undefined) }));

const named = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`));
export const monthName = (iso: string): string => named(iso, { month: 'long', year: 'numeric' });
export const dayName = (iso: string): string => named(iso, { day: 'numeric', month: 'long', year: 'numeric' });
export const shortDay = (iso: string): string => named(iso, { day: 'numeric', month: 'short' });
/** From the newest month back to the first one, at most two years. */
export function monthsBack(start: string, latest: string): string[] {
  const list: string[] = [];
  let [y, m] = latest.split('-').map(Number);
  const first = start.slice(0, 7);
  while (list.length < 24) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key < first) break;
    list.push(`${key}-01`);
    m -= 1;
    if (m === 0) { m = 12; y -= 1; }
  }
  return list;
}

/** A cell for a spreadsheet: a text that starts like a formula is never run. */
const cell = (v: unknown): string => { const t = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) && !/^-?\d+$/.test(t) ? `'${t}` : t).replace(/"/g, '""')}"`; };
export function reportCsv(r: MonthReport): string {
  const rows: unknown[][] = [['Sportech Innovations', `Report for ${monthName(r.month)}`], ...(r.running ? [['Not finished', `Until ${dayName(r.until)}`]] : []), [], ['Part', 'What', 'This month', 'Month before']];
  groupsFor(r.now).forEach((g) => g.lines.forEach((l) => rows.push([g.title, l.id === 'money' ? `${l.label} (UGX)` : l.label, r.now[l.id] ?? 'Not counted', r.before ? r.before[l.id] ?? 'Not counted' : ''])));
  if (r.now.visitsSince) rows.push(['', `Visits are counted since ${dayName(r.now.visitsSince)}`]);
  if (r.diary.length) { rows.push([], ['Diary', 'Title', 'Day', 'Solved']); r.diary.forEach((d) => rows.push([d.kind === 'incident' ? 'Incident' : 'Change', d.title, d.day, d.kind === 'incident' ? d.solvedOn || 'Not yet' : ''])); }
  return `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}`;
}

export interface DiaryEntry { id: number; kind: 'incident' | 'change'; title: string; day: string; what: string; cause: string; fix: string; prevent: string; solvedOn: string | null; leak: boolean; officeOn: string | null; by: string; at: string; changedBy: string | null; changedAt: string | null }
export interface DiaryList { mayDelete: boolean; entries: DiaryEntry[] }
export type DiaryDraft = Pick<DiaryEntry, 'kind' | 'title' | 'day' | 'what' | 'cause' | 'fix' | 'prevent' | 'solvedOn' | 'leak' | 'officeOn'>;
export const DIARY_WORDS: Record<DiaryEntry['kind'], { what: string; cause: string; fix: string; prevent: string }> = {
  incident: { what: 'What happened?', cause: 'Why did it happen?', fix: 'What solved it?', prevent: 'How do we prevent it next time?' },
  change: { what: 'What did you change?', cause: 'Why did you change it?', fix: 'What do you hope for?', prevent: 'What came out of it?' },
};
export type DiaryCompare = { readyOn: string } | { before: ReportNumbers; after: ReportNumbers };

export interface LaunchFacts {
  done: Record<string, { by: string; at: string }>;
  courses: number; coursesEmpty: number; coursesNoPrice: number; products: number; delivery: number; episodes: number; ownerTwoStep: boolean; team: number;
  errors: number; urgent: number; security: number; emailsSent: number; emailsBad: number; livePayments: number; liveRefunds: number;
}
export interface LaunchChecks { facts: LaunchFacts; site: { database: boolean; signIn: boolean } | null; payments: 'live' | 'sandbox' | null }
export type LaunchState = 'done' | 'open' | 'unknown';
export interface LaunchItem { id: string; label: string; help: string; check?: (c: LaunchChecks) => { state: LaunchState; now: string } }
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const yes = (ok: boolean, good: string, bad: string) => ({ state: (ok ? 'done' : 'open') as LaunchState, now: ok ? good : bad });

/** With `check` the application looks by itself; the others are ticked by a person. */
export const LAUNCH: { title: string; items: LaunchItem[] }[] = [
  { title: 'The application works', items: [
    { id: 'site', label: 'The website and the sign-in work', help: '', check: ({ site }) => (site ? yes(site.database && site.signIn, 'Both work', 'Something does not work. Tell Claude now') : { state: 'unknown', now: 'Could not be checked now' }) },
    { id: 'errors', label: 'No serious error is open', help: 'See Errors.', check: ({ facts }) => yes(facts.errors === 0, 'No serious error', plural(facts.errors, 'serious error is open', 'serious errors are open')) },
    { id: 'emails', label: 'Emails go out', help: '', check: ({ facts }) => yes(facts.emailsBad === 0 && facts.emailsSent > 0, `${plural(facts.emailsSent, 'email', 'emails')} sent in 30 days`, facts.emailsBad ? plural(facts.emailsBad, 'email did not go out', 'emails did not go out') : 'No email was sent yet') },
    { id: 'slow_phone', label: 'Tried on a cheap phone with slow internet', help: 'Open a course, a lesson with a video and the Shop.' },
    { id: 'stranger', label: 'Somebody who does not know the application joined and started a course without help', help: 'Watch, and do not explain. Write down where the person stops.' },
  ] },
  { title: 'What people find', items: [
    { id: 'courses_full', label: 'Learners have courses to study', help: 'A course without lesson content says “Coming soon”, and nobody can start it. It opens by itself with its first lesson content.', check: ({ facts }) => yes(facts.courses > facts.coursesEmpty, `${facts.courses - facts.coursesEmpty} of ${facts.courses} courses can be studied now`, facts.courses === 0 ? 'No course is published' : 'Every course says “Coming soon”') },
    { id: 'courses_price', label: 'Every published course has a price or is free', help: '', check: ({ facts }) => yes(facts.courses > 0 && facts.coursesNoPrice === 0, 'All prices are set', plural(facts.coursesNoPrice, 'course has no price', 'courses have no price')) },
    { id: 'products', label: 'The Shop has products', help: 'Or tell people on the page when the Shop opens.', check: ({ facts }) => yes(facts.products > 0, plural(facts.products, 'product on sale', 'products on sale'), 'No product is on sale') },
    { id: 'delivery', label: 'Delivery areas or pickup places are set', help: '', check: ({ facts }) => yes(facts.delivery > 0, `${facts.delivery} set`, 'None is set') },
    { id: 'episodes', label: 'The Podcast has an episode', help: '', check: ({ facts }) => yes(facts.episodes > 0, plural(facts.episodes, 'episode', 'episodes'), 'No episode yet') },
    { id: 'demo_gone', label: 'All trial content is removed', help: 'Look at courses, news, products and partners.' },
    { id: 'phone', label: 'The office phone number is on the contact page', help: '' },
  ] },
  { title: 'Money', items: [
    { id: 'payments', label: 'Online payments take real money', help: 'Needs your approved Pesapal account.', check: ({ payments }) => (payments ? yes(payments === 'live', 'Real payments are on', 'Still in test mode') : { state: 'unknown', now: 'Could not be checked now' }) },
    { id: 'payment_tried', label: 'One real payment was made and given back', help: 'A small one, for example UGX 1,000.', check: ({ facts }) => yes(facts.livePayments > 0 && facts.liveRefunds > 0, 'Both were done', facts.livePayments > 0 ? 'Paid, but not given back yet' : 'Not tried yet') },
    { id: 'order_tried', label: 'One order was followed from the bag to the customer', help: '' },
  ] },
  { title: 'Safety', items: [
    { id: 'two_step', label: 'The super admin has two-step sign-in', help: 'Profile and settings, then Security & 2FA.', check: ({ facts }) => yes(facts.ownerTwoStep, 'It is on', 'It is off') },
    { id: 'two_step_services', label: 'Two-step sign-in is on for Gmail, Supabase, Cloudflare and GitHub', help: 'Somebody who gets into one of these can change everything.' },
    { id: 'backups', label: 'Backups are on', help: 'Needs the Pro plan of Supabase. Without it, lost data cannot be brought back.' },
    { id: 'events', label: 'No security event waits', help: 'See Security.', check: ({ facts }) => yes(facts.security === 0, 'None waits', plural(facts.security, 'event waits', 'events wait')) },
    { id: 'child_tried', label: 'An account of a child was tried with a parent', help: 'Permission, phone call, what the parent sees, and closing it.' },
  ] },
  { title: 'The law', items: [
    { id: 'terms', label: 'A lawyer read the privacy policy and the terms', help: '' },
    { id: 'pdpo', label: 'Sportech is registered with the Personal Data Protection Office', help: 'Uganda asks this from everybody who keeps personal data.' },
  ] },
  { title: 'The team', items: [
    { id: 'team', label: 'Somebody besides the super admin watches the Monitoring Centre', help: 'Administrator accounts, then the service Monitoring Centre.', check: ({ facts }) => yes(facts.team > 0, plural(facts.team, 'person', 'people'), 'Nobody yet') },
    { id: 'urgent', label: 'No urgent message waits', help: 'See Help desk.', check: ({ facts }) => yes(facts.urgent === 0, 'None waits', plural(facts.urgent, 'message waits', 'messages wait')) },
    { id: 'help_tried', label: 'The help desk was tried: message, answer and write back', help: '' },
    { id: 'second_person', label: 'A person you trust can reach Supabase, Cloudflare and Gmail when you cannot', help: 'Give each person an own access. Never share a password.' },
  ] },
];
export const stateOf = (item: LaunchItem, c: LaunchChecks): { state: LaunchState; now: string } => (item.check ? item.check(c) : { state: c.facts.done[item.id] ? 'done' : 'open', now: '' });
export function launchScore(c: LaunchChecks): { done: number; all: number } {
  const all = LAUNCH.flatMap((g) => g.items);
  return { done: all.filter((i) => stateOf(i, c).state === 'done').length, all: all.length };
}
