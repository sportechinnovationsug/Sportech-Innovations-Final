/** Sends the waiting emails about orders, courses, Fitness, parents and questions (tasks 10.6b, 10.5b, 10.7b, Fitness F16a). Runs on the server's timer. */
import { ownerLeakEmail, ownerWeekEmail } from './weekEmail';
import type { WeekEmailData } from './weekEmail';
import { accountNoticeEmail, childGrownEmail, courseEmail, deskAlertEmail, fitnessEmail, orderEmail, ownerCourseEmail, ownerFitnessEmail, ownerOrderEmail, ownerParentEmail, ownerPauseEmail, ownerQuestionEmail, ownerSecurityEmail, parentEmail, questionAnswerEmail, questionReceivedEmail } from './emailTemplates';
import type { CourseEmailData, EmailMessage, FitnessEmailData, FitnessEmailKind, HelpDeskEmailData, OrderEmailData, OrderEmailKind, ParentEmailData, QuestionEmailData, SecurityEmailData } from './emailTemplates';
import { SUPER_ADMIN_EMAIL } from './rbac';
import { PUBLIC_SITE_ORIGIN } from './siteOrigin';
import { sendBatch } from './smtpClient';
import type { SmtpConnect } from './smtpClient';

export interface EmailEnv {
  SUPABASE_URL?: string;
  SUPABASE_SECRET_KEY?: string;
  /** Google "app password" of the Sportech Gmail account; a Worker secret entered by the owner. */
  GMAIL_APP_PASSWORD?: string;
}

interface QueuedEmail {
  id: string;
  kind: string;
  to_email: string | null;
  details: OrderEmailData & CourseEmailData & ParentEmailData & QuestionEmailData & FitnessEmailData & HelpDeskEmailData & SecurityEmailData & WeekEmailData;
}

export const emailsConfigured = (env: EmailEnv): boolean =>
  Boolean(env.GMAIL_APP_PASSWORD?.trim() && env.SUPABASE_SECRET_KEY?.trim() && env.SUPABASE_URL?.trim());

export function designFor(mail: Pick<QueuedEmail, 'kind' | 'details'>, site: string): EmailMessage | null {
  switch (mail.kind) {
    case 'owner_order':
      return ownerOrderEmail(mail.details, site);
    case 'owner_course':
      return ownerCourseEmail(mail.details, site);
    case 'owner_fitness':
      return ownerFitnessEmail(mail.details, site);
    case 'owner_question':
      return ownerQuestionEmail(mail.details, site);
    case 'question_received':
      return questionReceivedEmail(site);
    case 'question_answer':
      return questionAnswerEmail(mail.details, site);
    case 'desk_alert':
      return deskAlertEmail(mail.details, site);
    case 'account_paused':
    case 'account_opened':
      return accountNoticeEmail(mail.kind === 'account_paused', site);
    case 'owner_pause':
      return ownerPauseEmail(mail.details, site);
    case 'owner_week':
      return ownerWeekEmail(mail.details, site);
    case 'owner_leak':
      return ownerLeakEmail(mail.details, site);
    case 'owner_security':
      return ownerSecurityEmail(mail.details, site);
    case 'owner_parent':
      return ownerParentEmail(site);
    case 'parent_ask':
      return parentEmail('ask', {}, site);
    case 'parent_approved':
      return parentEmail('approved', mail.details, site);
    case 'parent_refused':
      return parentEmail('refused', mail.details, site);
    case 'parent_renew':
      return parentEmail('renew', mail.details, site);
    case 'parent_closed':
      return parentEmail('closed', mail.details, site);
    case 'parent_grown':
      return parentEmail('grown', mail.details, site);
    case 'child_grown':
      return childGrownEmail(site);
    case 'course_requested':
      return courseEmail('requested', mail.details, site);
    case 'course_opened':
      return courseEmail('opened', mail.details, site);
    default:
      if (/^fitness_(paid|given|refunded|waiting|approved|returned)$/.test(mail.kind)) return fitnessEmail(mail.kind.slice(8) as FitnessEmailKind, mail.details, site);
      return /^order_(placed|paid|confirmed|processing|dispatched|delivered|cancelled)$/.test(mail.kind)
        ? orderEmail(mail.kind.slice(6) as OrderEmailKind, mail.details, site)
        : null;
  }
}

export async function sendQueuedEmails(
  env: EmailEnv,
  deps: { connect: SmtpConnect; fetcher?: typeof fetch; timeoutMs?: number }
): Promise<{ sent: number; retry: number; refused: number }> {
  const count = { sent: 0, retry: 0, refused: 0 };
  // Without the password nothing is taken from the queue.
  if (!emailsConfigured(env)) return count;
  const key = env.SUPABASE_SECRET_KEY!.trim();
  const call = async (name: string, body: unknown): Promise<unknown> => {
    const res = await (deps.fetcher || fetch)(`${env.SUPABASE_URL!.trim().replace(/\/+$/, '')}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`${name} answered ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  };
  const done = async (id: string, result: 'sent' | 'retry' | 'refused', error?: string) => {
    count[result] += 1;
    await call('email_queue_done', { p_id: id, p_result: result, p_error: error ?? null });
  };

  const queued = ((await call('email_queue_take', { p_limit: 10 })) as QueuedEmail[] | null) || [];
  const outgoing = [];
  for (const mail of queued) {
    let design: EmailMessage | null = null;
    try {
      design = designFor(mail, PUBLIC_SITE_ORIGIN);
    } catch {
      design = null;
    }
    const to = mail.kind.startsWith('owner_') ? SUPER_ADMIN_EMAIL : mail.to_email;
    if (!design || !to) await done(mail.id, 'refused', 'email could not be written');
    else outgoing.push({ id: mail.id, to, ...design });
  }
  if (outgoing.length > 0) {
    await sendBatch(
      outgoing,
      {
        user: SUPER_ADMIN_EMAIL,
        // Google shows the app password in groups of four letters; the spaces are not part of it.
        password: env.GMAIL_APP_PASSWORD!.replace(/\s+/g, ''),
        fromName: 'Sportech Innovations',
        connect: deps.connect,
        timeoutMs: deps.timeoutMs,
      },
      (id, r) => done(id, r.result, r.result === 'sent' ? undefined : r.error)
    );
  }
  return count;
}
