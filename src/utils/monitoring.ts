import { isAccountSuspended, resolveEffectiveRole, type RbacContext } from './rbac';

/** The Monitoring Centre: who may open it, and what needs attention. The rules are in 20270102000084_monitoring.sql. */
export const MONITORING_PLATFORM = 'sportech-monitoring';
export const MONITORING_NAME = 'Monitoring Centre';

/** "All services" does not include monitoring: the super admin names each person. */
export function canOpenMonitoring(ctx?: RbacContext | null): boolean {
  const role = resolveEffectiveRole(ctx);
  if (role === 'super_admin') return true;
  return role === 'admin' && !isAccountSuspended(ctx) && (ctx?.assignedPlatforms || []).includes(MONITORING_PLATFORM);
}

export const scopeHas = (scope: readonly string[], id: string): boolean => scope.includes(id) || (id !== MONITORING_PLATFORM && scope.includes('all'));
export function toggleScope(scope: readonly string[], id: string): string[] {
  if (scope.includes(id)) return scope.filter((p) => p !== id);
  return id === MONITORING_PLATFORM ? [...scope, id] : [...scope.filter((p) => p !== 'all'), id];
}
export const allServices = (scope: readonly string[]): string[] => ['all', ...scope.filter((p) => p === MONITORING_PLATFORM)];

interface Waiting { waiting: number; late: number; oldest: string | null }
export interface MonitorToday {
  at: string;
  errors: { open: number; serious: number; today: number };
  messages: Waiting & { urgent: number };
  questions: Waiting;
  parents: Waiting;
  payments: { stuck: number; failed: number; refunds: number };
  emails: { stuck: number; failed: number };
  /** high: everything but wrong passwords. */
  security?: { open: number; high: number };
  people: { total: number; joined: number; left: number };
}
/** What GET /api/status says; null when it cannot be read. */
export interface SiteCheck { database: boolean; signIn: boolean; recentErrors: number | null }

export type Urgency = 'urgent' | 'late' | 'waiting';
export interface Attention { id: string; urgency: Urgency; text: string; where: string; open?: 'errors' | 'help' | 'security' }

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Everything a person must look at, the most urgent first. */
export function needsAttention(today: MonitorToday, site: SiteCheck | null): Attention[] {
  const list: Attention[] = [];
  const add = (when: boolean, item: Attention) => { if (when) list.push(item); };
  add(site?.database === false, { id: 'data', urgency: 'urgent', text: 'Courses, products and podcasts are not loading for visitors', where: 'Tell the super admin now' });
  add(site?.signIn === false, { id: 'signin', urgency: 'urgent', text: 'People cannot sign in', where: 'Tell the super admin now' });
  const { payments, emails, errors } = today;
  add(payments.failed > 0, { id: 'pay-failed', urgency: 'urgent', text: `${count(payments.failed, 'payment', 'payments')} failed in the last 24 hours`, where: 'Payments of the service' });
  add(payments.stuck > 0, { id: 'pay-stuck', urgency: 'urgent', text: `${count(payments.stuck, 'payment has', 'payments have')} waited more than an hour`, where: 'Payments of the service' });
  add(emails.stuck + emails.failed > 0, { id: 'emails', urgency: 'urgent', text: `${count(emails.stuck + emails.failed, 'email has', 'emails have')} not gone out`, where: 'Tell the super admin now' });
  add(errors.serious > 0, { id: 'errors', urgency: 'urgent', text: `${count(errors.serious, 'serious error is', 'serious errors are')} not fixed`, where: 'Errors', open: 'errors' });
  const { messages, security = { open: 0, high: 0 } } = today;
  add(security.high > 0, { id: 'security', urgency: 'urgent', text: `${count(security.high, 'security event needs', 'security events need')} a look`, where: 'Security', open: 'security' });
  add(security.open - security.high > 0, { id: 'security-passwords', urgency: 'waiting', text: `${count(security.open - security.high, 'account', 'accounts')} with many wrong passwords`, where: 'Security', open: 'security' });
  add(messages.urgent > 0, { id: 'messages-urgent', urgency: 'urgent', text: `${count(messages.urgent, 'urgent message is', 'urgent messages are')} waiting for an answer`, where: 'Help desk', open: 'help' });
  const queue = (id: string, q: Waiting, one: string, many: string, where: string, open?: 'help') => {
    add(q.late > 0, { id: `${id}-late`, urgency: 'late', text: `${count(q.late, `${one} has`, `${many} have`)} waited more than 2 working days`, where, open });
    add(q.waiting - q.late > 0, { id, urgency: 'waiting', text: `${count(q.waiting - q.late, `${one} is`, `${many} are`)} waiting for an answer`, where, open });
  };
  queue('parents', today.parents, 'parent request', 'parent requests', 'Education, Educators');
  queue('messages', { ...messages, waiting: messages.waiting - messages.urgent }, 'message', 'messages', 'Help desk', 'help');
  queue('questions', today.questions, 'question of a learner', 'questions of learners', 'Education, Learner questions');
  add(payments.refunds > 0, { id: 'refunds', urgency: 'waiting', text: `${count(payments.refunds, 'refund is', 'refunds are')} waiting`, where: 'Payments of the service' });
  add(errors.open - errors.serious > 0, { id: 'errors-small', urgency: 'waiting', text: `${count(errors.open - errors.serious, 'small error is', 'small errors are')} still open`, where: 'Errors', open: 'errors' });
  const order: Urgency[] = ['urgent', 'late', 'waiting'];
  return list.sort((a, b) => order.indexOf(a.urgency) - order.indexOf(b.urgency));
}

export type PeopleUnit = 'day' | 'month' | 'year';
export interface PeopleStep { from: string; joined: number; left: number }
export interface MonitorPeople {
  unit: PeopleUnit;
  since: string | null;
  total: number;
  children: number;
  active: { day: number; week: number; month: number };
  steps: PeopleStep[];
}

const named = (from: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(new Date(`${from}T00:00:00Z`));
export function stepName(from: string, unit: PeopleUnit, short = false): string {
  if (unit === 'year') return from.slice(0, 4);
  if (unit === 'month') return named(from, short ? { month: 'short' } : { month: 'long', year: 'numeric' });
  return named(from, short ? { day: 'numeric', month: 'short' } : { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
}

/** The top of the scale: a round number that is easy to read. */
export function roundTop(max: number): number {
  if (max <= 4) return 4;
  const ten = 10 ** Math.floor(Math.log10(max));
  return [1, 1.2, 1.5, 2, 3, 4, 5, 6, 8, 10].map((n) => n * ten).find((n) => n >= max && Number.isInteger(n)) as number;
}

/** 'sportech-shop' → 'Shop' */
export const sectionName = (section: string): string => { const word = section.replace(/^sportech-/, ''); return word.charAt(0).toUpperCase() + word.slice(1); };

export type ErrorState = 'open' | 'in_progress' | 'done';
export interface MonitorError {
  id: string;
  title: string;
  severity: 'error' | 'warning' | 'info';
  status: ErrorState;
  seen: string;
  fix: string;
  details: string;
  code: string | null;
  place: string | null;
  section: string | null;
  screen: string | null;
  times: number;
  note: string | null;
  at: string;
  last: string;
  fixedAt: string | null;
  fixedBy: string | null;
  who: 'visitor' | 'child' | 'person';
  email: string | null;
}
