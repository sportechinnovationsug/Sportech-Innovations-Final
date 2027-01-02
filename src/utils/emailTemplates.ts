/**
 * Designs of the order and course emails (task 10.6b). Pure text: nothing here sends anything.
 *
 * Email apps ignore most modern page features, so each design is one simple table with the
 * styles written on every element, no pictures from outside and a plain-text copy.
 * Everything that came from a person is escaped before it goes into the design.
 */
import { securityText } from './security';

export interface EmailMessage {
  subject: string;
  html: string;
  text: string;
  /** Where an answer goes, when not to Sportech. */
  replyTo?: string;
}

export interface OrderEmailData {
  orderNumber: string;
  customerName: string;
  customerPhone?: string | null;
  items: Array<{ productName: string; quantity: number; lineTotal: number; selectedSize?: string | null }>;
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  fulfillmentType?: 'delivery' | 'pickup' | null;
  deliveryAddress?: string | null;
  district?: string | null;
  pickupLocationName?: string | null;
  pickupLocationAddress?: string | null;
  paid: boolean;
}

export interface CourseEmailData {
  courseTitle: string;
  learnerName: string;
  /** Money expected or received, in UGX. */
  amountUgx?: number | null;
  /** The learner already has modules of the course and asks for more. */
  moreUnits?: boolean;
  /** The chosen modules, when it is not the whole course. The price is there when the course has module prices. */
  modules?: { name: string; priceUgx?: number | null }[] | null;
}

export type OrderEmailKind = 'placed' | 'paid' | 'confirmed' | 'processing' | 'dispatched' | 'delivered' | 'cancelled';
export type CourseEmailKind = 'requested' | 'opened';

const INK = '#0B0B0C';
const GREY = '#5E6168';
const LINE = '#E6E6E0';
const BLUE = '#245BFF';
const FONT = "Inter,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/** One line, no control characters: safe for a subject and for plain text. */
const line = (value: unknown, max = 160): string =>
  Array.from(String(value ?? ''), (c) => (c < ' ' || c === '\u007f' || c === '\u2028' || c === '\u2029' ? ' ' : c))
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

const ugx = (n: number): string => `UGX ${Math.round(Number(n) || 0).toLocaleString('en-US')}`;
const firstName = (name: string): string => line(name, 60).split(' ')[0] || 'there';

interface Layout {
  service: string;
  subject: string;
  heading: string;
  paragraphs: string[];
  /** Label and value pairs, e.g. the order lines. The last one is bold when `total` is set. */
  rows?: Array<[string, string]>;
  total?: boolean;
  details?: Array<[string, string]>;
  /** A longer text somebody wrote, shown in a box with its line breaks. */
  message?: string;
  button: { label: string; url: string };
  /** A second, quieter link under the button. */
  link?: { label: string; url: string };
  reason: string;
  /** Emails to Sportech itself: no "reply to this email". */
  internal?: boolean;
}

export function build(l: Layout): EmailMessage {
  const p = (text: string) =>
    `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:${INK}">${escapeHtml(text)}</p>`;
  const rows = (l.rows || [])
    .map(([label, value], i, all) => {
      const strong = l.total && i === all.length - 1;
      const cell = `padding:10px 0;border-top:1px solid ${LINE};font-size:15px;line-height:1.45;color:${INK};${strong ? 'font-weight:700;' : ''}`;
      return `<tr><td style="${cell}">${escapeHtml(label)}</td><td align="right" style="${cell}white-space:nowrap;padding-left:12px">${escapeHtml(value)}</td></tr>`;
    })
    .join('');
  const details = (l.details || [])
    .map(
      ([label, value]) =>
        `<p style="margin:0 0 10px;font-size:15px;line-height:1.45;color:${INK}"><span style="display:block;font-size:13px;color:${GREY}">${escapeHtml(label)}</span>${escapeHtml(value)}</p>`
    )
    .join('');
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(l.subject)}</title></head>
<body style="margin:0;padding:0;background:#F5F5F0;font-family:${FONT}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F5F5F0"><tr><td align="center" style="padding:20px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border:1px solid ${LINE};border-radius:16px;border-collapse:separate;overflow:hidden">
<tr><td style="background:${INK};padding:18px 24px;color:#FFFFFF;font-size:18px;font-weight:700">${escapeHtml(l.service)}</td></tr>
<tr><td style="padding:26px 24px 22px">
<h1 style="margin:0 0 14px;font-size:23px;line-height:1.25;color:${INK}">${escapeHtml(l.heading)}</h1>
${l.paragraphs.map(p).join('\n')}
${rows ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;border-bottom:1px solid ${LINE}">${rows}</table>` : ''}
${details}
${l.message ? `<p style="margin:0 0 6px;font-size:13px;color:${GREY}">Message</p><div style="margin:0 0 18px;padding:14px 16px;background:#F5F5F0;border-radius:12px;font-size:16px;line-height:1.55;color:${INK};white-space:pre-line;word-break:break-word">${escapeHtml(l.message)}</div>` : ''}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0 4px"><tr><td style="background:${BLUE};border-radius:12px"><a href="${escapeHtml(l.button.url)}" style="display:inline-block;padding:13px 22px;font-size:16px;font-weight:600;color:#FFFFFF;text-decoration:none">${escapeHtml(l.button.label)}</a></td></tr></table>${l.link ? `
<p style="margin:16px 0 0;font-size:15px;line-height:1.5"><a href="${escapeHtml(l.link.url)}" style="color:${BLUE};font-weight:600">${escapeHtml(l.link.label)}</a></p>` : ''}
</td></tr>
<tr><td style="padding:16px 24px 20px;border-top:1px solid ${LINE};font-size:13px;line-height:1.5;color:${GREY}">${escapeHtml(l.reason)}<br>${l.internal ? '' : 'Questions? Reply to this email.<br>'}Sportech Innovations, Kampala, Uganda</td></tr>
</table></td></tr></table>
</body></html>`;
  const text = [
    l.heading,
    '',
    ...l.paragraphs.flatMap((x) => [line(x, 600), '']),
    ...(l.rows || []).map(([a, b]) => line(b) ? `${line(a, 200)}: ${line(b)}` : line(a, 200)),
    ...(l.rows?.length ? [''] : []),
    ...(l.details || []).map(([a, b]) => `${line(a)}: ${line(b, 300)}`),
    ...(l.details?.length ? [''] : []),
    ...(l.message ? ['Message:', l.message, ''] : []),
    `${l.button.label}: ${l.button.url}`,
    ...(l.link ? [`${l.link.label}: ${l.link.url}`] : []),
    '',
    l.reason,
    ...(l.internal ? [] : ['Questions? Reply to this email.']),
    'Sportech Innovations, Kampala, Uganda',
  ].join('\n');
  return { subject: line(l.subject), html, text };
}

const orderRows = (o: OrderEmailData): Array<[string, string]> => [
  ...o.items.map((i): [string, string] => [
    `${line(i.productName, 120)}${i.selectedSize ? ` (${line(i.selectedSize, 20)})` : ''} × ${i.quantity}`,
    ugx(i.lineTotal),
  ]),
  [o.fulfillmentType === 'pickup' ? 'Pickup' : 'Delivery', o.deliveryFee > 0 ? ugx(o.deliveryFee) : 'Free'],
  ['Total', ugx(o.totalAmount)],
];

const orderPlace = (o: OrderEmailData): [string, string] =>
  o.fulfillmentType === 'pickup'
    ? ['Pickup point', [o.pickupLocationName, o.pickupLocationAddress].filter(Boolean).join(', ') || 'We will confirm the pickup point']
    : ['Deliver to', [o.deliveryAddress, o.district].filter(Boolean).join(', ')];

/** Emails to the customer about one Shop order. */
export function orderEmail(kind: OrderEmailKind, o: OrderEmailData, site: string): EmailMessage {
  const pickup = o.fulfillmentType === 'pickup';
  const number = line(o.orderNumber, 40);
  const payLater = o.paid ? 'Your payment has been recorded.' : 'You pay when you receive your order.';
  const words: Record<OrderEmailKind, { subject: string; heading: string; body: string[] }> = {
    placed: {
      subject: `We received your order ${number}`,
      heading: `Thank you, ${firstName(o.customerName)}. We received your order.`,
      body: [`Your order number is ${number}. We will check it and email you when it is confirmed.`, payLater],
    },
    paid: {
      subject: `Payment received for order ${number}`,
      heading: 'We received your payment',
      body: [`Thank you, ${firstName(o.customerName)}. Order ${number} is now paid.`],
    },
    confirmed: {
      subject: `Order ${number} is confirmed`,
      heading: 'Your order is confirmed',
      body: [`Good news, ${firstName(o.customerName)}. We are getting order ${number} ready.`, payLater],
    },
    processing: {
      subject: `Order ${number} is being prepared`,
      heading: 'We are preparing your order',
      body: [`Hello ${firstName(o.customerName)}, order ${number} is being packed. We will email you when it is ${pickup ? 'ready for pickup' : 'on its way'}.`],
    },
    dispatched: pickup
      ? {
          subject: `Order ${number} is ready for pickup`,
          heading: 'Your order is ready for pickup',
          body: [`Hello ${firstName(o.customerName)}, you can now collect order ${number}. Please bring your order number.`, ...(o.paid ? [] : ['You pay when you collect it.'])],
        }
      : {
          subject: `Order ${number} is on its way`,
          heading: 'Your order is on its way',
          body: [`Hello ${firstName(o.customerName)}, order ${number} has left the Shop. Please keep your phone on so that we can reach you.`, ...(o.paid ? [] : ['You pay when you receive it.'])],
        },
    delivered: {
      subject: `Order ${number} was ${pickup ? 'collected' : 'delivered'}`,
      heading: pickup ? 'You collected your order' : 'Your order was delivered',
      body: [`Thank you for shopping with us, ${firstName(o.customerName)}. If something is wrong with order ${number}, reply to this email.`],
    },
    cancelled: {
      subject: `Order ${number} was cancelled`,
      heading: 'Your order was cancelled',
      body: [
        `Hello ${firstName(o.customerName)}, order ${number} was cancelled.`,
        o.paid ? 'You already paid for it, so the Shop will contact you about your refund.' : 'You have not been charged.',
      ],
    },
  };
  const w = words[kind];
  const full = kind === 'placed' || kind === 'paid' || kind === 'confirmed' || kind === 'dispatched';
  return build({
    service: 'Sportech Shop',
    subject: w.subject,
    heading: w.heading,
    paragraphs: w.body,
    rows: full ? orderRows(o) : undefined,
    total: full,
    details: full ? [orderPlace(o)] : undefined,
    button: { label: 'See my order', url: `${site}/?section=sportech-shop` },
    reason: 'You received this email because of an order made with your Sportech account.',
  });
}

const MODULES_SHOWN = 20;
const courseModules = (c: CourseEmailData): { name: string; priceUgx?: number | null }[] => (Array.isArray(c.modules) ? c.modules : []).filter((m) => line(m?.name));

/** One line for each module and what they cost together. Without modules: the fee of the whole course. */
function courseRows(c: CourseEmailData, total: string): Array<[string, string]> | undefined {
  const modules = courseModules(c);
  const rows = modules.slice(0, MODULES_SHOWN).map((m): [string, string] => [line(m.name, 180), m.priceUgx ? ugx(m.priceUgx) : '']);
  if (modules.length > MODULES_SHOWN) rows.push([`and ${modules.length - MODULES_SHOWN} more modules`, '']);
  if (c.amountUgx) rows.push([modules.length ? total : total === 'Amount paid' ? total : 'Course fee', ugx(c.amountUgx)]);
  return rows.length ? rows : undefined;
}

/** Emails to the learner about one paid course. */
export function courseEmail(kind: CourseEmailKind, c: CourseEmailData, site: string): EmailMessage {
  const title = line(c.courseTitle, 120) || 'your course';
  const opened = kind === 'opened';
  const n = courseModules(c).length;
  const what = n === 1 ? 'module' : 'modules';
  const is = n === 1 ? 'is' : 'are';
  const it = n === 1 ? 'it' : 'they';
  return build({
    service: 'Sportech Education',
    subject: opened ? (n ? `Your ${what} ${is} open: ${title}` : `Your course is open: ${title}`) : `We received your request: ${title}`,
    heading: opened ? (n ? `Your ${what} ${is} open` : 'Your course is open') : n ? 'We received your request' : 'We received your course request',
    paragraphs: opened
      ? [n ? `Hello ${firstName(c.learnerName)}, you can start learning now. ${n === 1 ? 'This module' : 'These modules'} of ${title} ${is} open:` : `Welcome, ${firstName(c.learnerName)}. You can start learning ${title} now.`]
      : [
          `Thank you, ${firstName(c.learnerName)}. You asked ${n ? `for ${c.moreUnits ? `${n} more` : n} ${what} of` : c.moreUnits ? 'for more modules of' : 'to join'} ${title}.`,
          n || c.moreUnits
            ? `The ${n ? what : 'modules'} ${n === 1 ? 'opens' : 'open'} once Sportech Education confirms your payment. We will email you when ${n ? it : 'they'} ${n === 1 ? 'does' : 'do'}.`
            : 'The course opens once Sportech Education confirms your payment. We will email you when it does.',
        ],
    rows: courseRows(c, opened ? 'Amount paid' : 'To pay'),
    total: n > 0 && Boolean(c.amountUgx),
    button: { label: opened ? 'Start learning' : 'See my courses', url: `${site}/?section=sportech-education` },
    reason: 'You received this email because of a course request made with your Sportech account.',
  });
}

/** Emails to Sportech about something new to handle. */
export function ownerOrderEmail(o: OrderEmailData, site: string): EmailMessage {
  const number = line(o.orderNumber, 40);
  return build({
    service: 'Sportech Shop',
    subject: `New order ${number}: ${ugx(o.totalAmount)}`,
    heading: 'You have a new order',
    paragraphs: [`Order ${number} is waiting for you to confirm it. ${o.paid ? 'It is already paid.' : 'The customer pays on receiving it.'}`],
    rows: orderRows(o),
    total: true,
    details: [['Customer', line(o.customerName, 100)], ['Phone', line(o.customerPhone, 40) || 'Not given'], orderPlace(o)],
    button: { label: 'Open the Shop admin', url: `${site}/?section=sportech-shop` },
    reason: 'You received this email because you manage Sportech Shop.',
    internal: true,
  });
}

export function ownerCourseEmail(c: CourseEmailData, site: string): EmailMessage {
  const title = line(c.courseTitle, 120) || 'a course';
  const n = courseModules(c).length;
  const asked = n ? `for ${c.moreUnits ? `${n} more` : n} ${n === 1 ? 'module' : 'modules'} of` : c.moreUnits ? 'for more modules of' : 'to join';
  return build({
    service: 'Sportech Education',
    subject: `New course request: ${title}`,
    heading: 'A learner is waiting for you',
    paragraphs: [`${line(c.learnerName, 100) || 'A learner'} asked ${asked} ${title}. Confirm the payment in the admin page to open ${n === 1 ? 'it' : n || c.moreUnits ? 'them' : 'the course'}.`],
    rows: courseRows(c, 'To pay'),
    total: n > 0 && Boolean(c.amountUgx),
    button: { label: 'Open the admin page', url: `${site}/?section=sportech-education` },
    reason: 'You received this email because you manage Sportech Education.',
    internal: true,
  });
}

export interface QuestionEmailData {
  name?: string;
  email?: string;
  phone?: string;
  subject?: string;
  message?: string;
  /** A safety concern: the details are only in the admin pages. */
  safety?: boolean;
  /** The last of these emails for today. */
  lastToday?: boolean;
}

/** A text with its line breaks, without other control characters. */
const lines = (value: unknown, max: number): string =>
  String(value ?? '').slice(0, max).split(/\r\n|\r|\n/).map((x) => line(x, max)).join('\n').trim();

/** Tells Sportech about a new question. Pressing Reply answers the person who asked. */
export function ownerQuestionEmail(q: QuestionEmailData, site: string): EmailMessage {
  const more = q.lastToday ? ['Many questions came in today. This is the last email about them for now: please look in Enquiries for more.'] : [];
  const button = { label: 'Open the website', url: `${site}/?section=sportech-education` };
  if (q.safety) {
    return build({
      service: 'Sportech Innovations',
      subject: 'Urgent: someone wrote about safety or privacy',
      heading: 'Please read a message about safety or privacy',
      paragraphs: [
        'Someone wrote to Sportech and chose “Safety and privacy”. A person may need help, so please read it as soon as you can.',
        'To protect people, the message is not in this email. Sign in as administrator and choose Monitoring Centre, then Help desk.',
        ...more,
      ],
      button,
      reason: 'You received this email because you manage Sportech.',
      internal: true,
    });
  }
  const email = line(q.email, 120);
  return {
    ...build({
      service: 'Sportech Innovations',
      subject: `New question: ${line(q.subject, 110) || 'no subject'}`,
      heading: 'Someone wrote to you',
      paragraphs: [
        'The best way to answer is in the admin page: choose Monitoring Centre, then Help desk. There your team sees it too. You can also press Reply; then mark the question as “Responded” under Enquiries.',
        'The text was typed by a visitor, so be careful with links in it, and never send a password or PIN.',
        ...more,
      ],
      details: [['From', line(q.name, 100) || 'No name'], ['Email', email], ...(line(q.phone, 40) ? [['Phone', line(q.phone, 40)] as [string, string]] : []), ['About', line(q.subject) || 'No subject']],
      message: lines(q.message, 2000),
      button,
      reason: 'You received this email because you manage Sportech.',
      internal: true,
    }),
    replyTo: email,
  };
}

/** The confirmation. It repeats nothing from the form, because the address may belong to someone else. */
export function questionReceivedEmail(site: string): EmailMessage {
  return build({
    service: 'Sportech Innovations',
    subject: 'We received your message',
    heading: 'We received your message',
    paragraphs: [
      'Thank you for writing to Sportech. Our team reads your message and answers you by email.',
      'You do not need to send it again. In the meantime, you may find an answer in our Help Centre.',
      'Sportech never asks for your password or your mobile money PIN.',
    ],
    button: { label: 'Open the Help Centre', url: `${site}/?help=home` },
    reason: 'You received this email because someone used this address in a form on our website. If that was not you, you can ignore it.',
  });
}

export interface HelpDeskEmailData {
  name?: string;
  answer?: string;
  number?: number;
  /** The private key of the conversation. */
  writeBack?: string;
  /** The survey about our help is on. */
  rate?: boolean;
  urgent?: boolean;
  /** The message was given to the person who gets this email. */
  yours?: boolean;
}

/** An answer of the help desk. Written by a person of the team, for the person who asked. */
export function questionAnswerEmail(a: HelpDeskEmailData, site: string): EmailMessage | null {
  const answer = lines(a.answer, 4000);
  if (!answer || !/^[a-f0-9]{64}$/.test(a.writeBack || '')) return null;
  return build({
    service: 'Sportech Innovations',
    subject: `Our answer to your message (number ${Number(a.number) || 0})`,
    heading: 'Our answer to your message',
    paragraphs: [`Hello ${firstName(a.name || '')}, thank you for writing to Sportech. This is our answer:`],
    message: answer,
    button: { label: 'Write back', url: `${site}/?help=write-back&case=${a.writeBack}` },
    ...(a.rate ? { link: { label: 'Did we help you? Tell us in one minute', url: `${site}/?survey=${a.writeBack}` } } : {}),
    reason: 'Do you want to answer? Press “Write back”, so that the same team reads it. Sportech never asks for your password or your mobile money PIN. You received this email because this address was used in a form on our website.',
    internal: true,
  });
}

/** For the team of the help desk: something waits. Not a word of the message is in it. */
export function deskAlertEmail(a: HelpDeskEmailData, site: string): EmailMessage {
  const about = `Message number ${Number(a.number) || 0}`;
  return build({
    service: 'Monitoring Centre',
    subject: a.urgent ? `Urgent: ${about.toLowerCase()} is waiting in the help desk` : `${about} is waiting in the help desk`,
    heading: a.urgent ? 'An urgent message is waiting' : 'A message is waiting',
    paragraphs: [`${about} ${a.yours ? 'is with you' : 'is not with anybody yet'} and waits for an answer.`, 'To protect people, the message is not in this email. Sign in as administrator and choose Monitoring Centre, then Help desk.'],
    button: { label: 'Open the website', url: `${site}/?section=sportech-education` },
    reason: 'You received this email because you work in the Monitoring Centre of Sportech.',
    internal: true,
  });
}

export interface SecurityEmailData {
  event?: string;
  /** Two letters, such as UG. */
  country?: string;
  /** Somebody who works here, or 'A learner'. */
  who?: string;
  by?: string | null;
}

/** To the person whose account was paused or opened again. The reason is not in it. */
export function accountNoticeEmail(paused: boolean, site: string): EmailMessage {
  return build({
    service: 'Sportech Innovations',
    subject: paused ? 'Your Sportech account is paused' : 'Your Sportech account is open again',
    heading: paused ? 'Your account is paused' : 'Your account is open again',
    paragraphs: paused
      ? ['Our team paused your account while we look at something. You cannot sign in for now. Your courses, results and orders are safe.', 'If you think this is a mistake, please write to us. A person of our team will read it.']
      : ['Our team looked at your account and opened it again. You can sign in as before.', 'If somebody else may know your password, please choose a new one under Forgot password.'],
    button: paused ? { label: 'Write to us', url: `${site}/?help=contact` } : { label: 'Open Sportech', url: site },
    reason: 'You received this email because of a change to your account on Sportech.',
  });
}

const toMonitoring = (site: string) => ({ label: 'Open the website', url: `${site}/?section=sportech-education` });
const IN_MONITORING = 'Sign in, open the admin page and choose Monitoring Centre, then Security.';

export function ownerPauseEmail(a: SecurityEmailData, site: string): EmailMessage {
  return build({
    service: 'Monitoring Centre',
    subject: 'An account was paused',
    heading: 'An account was paused',
    paragraphs: [`${a.by || 'Your monitoring team'} paused an account. The reason is written in the Monitoring Centre, and you can open the account again there.`, IN_MONITORING],
    button: toMonitoring(site),
    reason: 'You received this email because you are the super admin of Sportech.',
    internal: true,
  });
}

/** Only events that the owner should know at once (private.tell_owner_security). */
export function ownerSecurityEmail(a: SecurityEmailData, site: string): EmailMessage | null {
  const event = securityText({ kind: a.event || '', country: a.country || null, times: 1, who: a.who || null });
  if (!event) return null;
  return build({
    service: 'Monitoring Centre',
    subject: `Security: ${event.title}`,
    heading: event.title,
    paragraphs: [a.event === 'new_right' ? 'If you did this yourself, all is well. If not, choose a new password for your own account now, and pause that account.' : event.advice, IN_MONITORING],
    button: toMonitoring(site),
    reason: 'You received this email because you are the super admin of Sportech.',
    internal: true,
  });
}

export interface SiteAlertData {
  /** What is wrong, in plain sentences. Empty when everything works again. */
  problems: string[];
  kind: 'problem' | 'over' | 'test';
}

/** Email to Sportech when the site has a problem, and when it is over (task 10.6c). */
export function siteAlertEmail(a: SiteAlertData, site: string): EmailMessage {
  const over = a.kind === 'over';
  const test = a.kind === 'test';
  return build({
    service: 'Sportech Innovations',
    subject: test ? 'Test alert: nothing is wrong' : over ? 'The Sportech website works normally again' : 'Alert: the Sportech website needs attention',
    heading: test ? 'This is only a test' : over ? 'Everything works again' : 'Your website needs attention',
    paragraphs: test
      ? ['Nothing is wrong. This email shows that the site alerts can reach you.']
      : over
        ? ['The problem we told you about is over. You do not need to do anything.']
        : [
            ...a.problems,
            'What to do: open the website on your phone. If it does not work, tell Claude "the site alert was sent". Error details are in the admin page, under Error reports.',
          ],
    button: { label: 'Open the website', url: site },
    reason: 'You received this email because you own the Sportech website. You get one email when a problem starts and one when it is over.',
    internal: true,
  });
}

export interface ParentEmailData {
  parentName?: string | null;
  childName?: string | null;
  childEmail?: string | null;
  closeReason?: string | null;
  validUntil?: string | null;
  deleteOn?: string | null;
}
export type ParentEmailKind = 'ask' | 'approved' | 'refused' | 'renew' | 'closed' | 'grown';

const ugandaDay = (iso?: string | null): string => {
  const date = new Date(iso || '');
  return Number.isNaN(date.getTime()) ? 'soon' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kampala' });
};

/** Emails to a parent or guardian (task 10.5b). The first one holds nothing a visitor typed. */
export function parentEmail(kind: ParentEmailKind, d: ParentEmailData, site: string): EmailMessage {
  const child = line(d.childName, 80) || 'your child';
  const service = 'Sportech Innovations';
  if (kind === 'ask') {
    return build({
      service,
      subject: 'A young person asks for your permission',
      heading: 'A young person would like to join Sportech',
      paragraphs: [
        'Someone under 18 asked for a Sportech account and gave us your email address as their parent or guardian. We have saved nothing about them.',
        'Sportech offers courses in coding, sport, coaching and refereeing, a podcast and a sports shop, from Kampala, Uganda.',
        'To decide: 1. Open the page below. 2. Sign in, or create your own account, with this same email address. 3. Read what we would keep about the child, then agree or say no.',
        'We phone every parent before a child gets an account. If you do nothing, the request is deleted after 7 days.',
      ],
      button: { label: 'Read and decide', url: `${site}/?parent-consent=1` },
      reason: 'If you do not know what this is about, you can ignore this email. No account is created without you.',
    });
  }
  const reason = 'You received this email because you gave us your permission as a parent or guardian.';
  const hello = `Hello ${firstName(d.parentName || '')}.`;
  const myChildren = `${site}/?my-children=1`;
  if (kind === 'renew') {
    return build({
      service,
      subject: 'Please renew your permission for your child',
      heading: 'Your permission ends soon',
      paragraphs: [
        `${hello} Once a year we ask every parent again. Your permission for ${child} ends on ${ugandaDay(d.validUntil)}.`,
        'To renew it, open the page below, sign in and choose "Renew for one more year". It takes one minute.',
        'If you do nothing, the account closes on that day and is deleted 30 days later, with the results and certificates.',
      ],
      button: { label: 'Renew or stop', url: myChildren },
      reason,
    });
  }
  if (kind === 'closed') {
    const why =
      d.closeReason === 'withdrawn'
        ? 'as you asked'
        : d.closeReason === 'expired'
          ? 'because your permission was not renewed'
          : d.closeReason === 'child_left'
            ? 'because it was deleted from the child\'s own settings'
            : d.closeReason === 'parent_left'
              ? 'because your own account no longer exists'
              : 'by Sportech';
    const mayReopen = d.closeReason !== 'child_left' && d.closeReason !== 'parent_left';
    return build({
      service,
      subject: 'The account of your child is closed',
      heading: 'The account is closed',
      paragraphs: [
        `${hello} We closed the Sportech account of ${child}, ${why}. Nobody can sign in to it now.`,
        `On ${ugandaDay(d.deleteOn)} we delete everything about the child, with the results and certificates.`,
        mayReopen
          ? 'If this was a mistake, sign in before that day and choose "Open the account again".'
          : 'If you have a question, reply to this email.',
      ],
      button: mayReopen ? { label: 'See the account', url: myChildren } : { label: 'Open the website', url: site },
      reason,
    });
  }
  if (kind === 'grown') {
    return build({
      service,
      subject: 'Your child is now 18',
      heading: 'Your part is done, thank you',
      paragraphs: [
        `${hello} ${child} is 18 now, so the Sportech account is theirs. They agree for themselves from today, and you can no longer see or close the account.`,
        'We delete your permission and your phone number from it in 7 days. Your own account stays as it is.',
      ],
      button: { label: 'Open the website', url: site },
      reason,
    });
  }
  const approved = kind === 'approved';
  return build({
    service,
    subject: approved ? 'The account for your child is approved' : 'We could not approve the account for your child',
    heading: approved ? 'Your child can now join' : 'We could not approve the request',
    paragraphs: approved
      ? [
          `Thank you, ${firstName(d.parentName || '')}. ${child} can now create the account.`,
          'On the Sportech site: choose Join, then Create an account, give the child\'s date of birth and confirm it. When the page asks for a parent, choose "Sportech has already approved me".',
          'Your child cannot order from the Shop or pay online. You do that with your own account.',
          'You can stop at any time: sign in, open Account settings and look under My children, or reply to this email. The account closes at once and is deleted after 30 days.',
          'Your permission lasts one year. We write to you before it ends.',
        ]
      : [
          `Hello ${firstName(d.parentName || '')}. We could not approve the account you asked for, for example because we could not reach you by phone.`,
          'We deleted the details of the child. If you would still like an account for them, reply to this email.',
        ],
    details: approved && d.childEmail ? [['The email address your child must use', line(d.childEmail, 120)]] : undefined,
    button: { label: 'Open the website', url: site },
    reason,
  });
}

/** To the person who turned 18. */
export function childGrownEmail(site: string): EmailMessage {
  return build({
    service: 'Sportech Innovations',
    subject: 'You are 18: your Sportech account is now yours',
    heading: 'Happy birthday. Your account is now yours',
    paragraphs: [
      'Until now a parent or guardian gave permission for your account. From today you decide for yourself.',
      'Please sign in and confirm your date of birth once. Until then you can look around, but not save anything new.',
      'Your courses and results stay as they are. If you no longer want the account, you can delete it in Account settings.',
    ],
    button: { label: 'Sign in', url: site },
    reason: 'You received this email because you have a Sportech account.',
  });
}

/** Tells Sportech that a parent agreed and must be phoned. No details of the child by email. */
export function ownerParentEmail(site: string): EmailMessage {
  return build({
    service: 'Sportech Innovations',
    subject: 'A parent is waiting for your call',
    heading: 'A parent gave permission for a child',
    paragraphs: [
      'Please phone the parent, check that they are really the parent or guardian, then approve or refuse the request.',
      'The names and the phone number are only shown on the page, not in this email.',
    ],
    button: { label: 'See the request', url: `${site}/?parent-requests=1` },
    reason: 'You received this email because you manage Sportech.',
    internal: true,
  });
}

export interface FitnessEmailData {
  programmeId?: string;
  programme?: string | null;
  name?: string;
  amountUgx?: number | string | null;
  /** Paid with the test version of Pesapal: no real money. */
  test?: boolean;
  /** Paid, but nothing new opened: the money goes back. */
  refundNeeded?: boolean;
  /** Set when a parent paid. Only ever sent to that parent. */
  childName?: string | null;
  checkedBy?: string;
  note?: string;
}
export type FitnessEmailKind = 'paid' | 'given' | 'refunded' | 'waiting' | 'approved' | 'returned';

/** Emails about one Fitness programme (Fitness piece F16a). Nothing about health is ever in them. */
export function fitnessEmail(kind: FitnessEmailKind, d: FitnessEmailData, site: string): EmailMessage {
  const title = line(d.programme, 120) || 'your programme';
  const child = line(d.childName, 80);
  const hello = `Hello ${firstName(d.name || '')}.`;
  const home = `${site}/?section=sportech-fitness`;
  const page = d.programmeId ? `${home}&programme=${encodeURIComponent(d.programmeId)}` : home;
  const amount = Number(d.amountUgx) || 0;
  const testNote = d.test && amount ? ['This was a test payment. No real money was used.'] : [];
  const words: Record<FitnessEmailKind, { subject: string; heading: string; body: string[]; button: string }> = {
    paid: {
      subject: `Payment received: ${title}`,
      heading: child ? `The programme is open for ${child}` : 'Your programme is open',
      body: [
        `${hello} We received your payment. Thank you.`,
        child ? `${child} can now train with the whole programme, signed in with the child's own account.` : `You can now train with the whole programme ${title}. You pay once and keep it.`,
        ...testNote,
      ],
      button: child ? 'See the programme' : 'Start training',
    },
    given: {
      subject: `Your programme is open: ${title}`,
      heading: 'Your programme is open',
      body: [`${hello} Sportech Fitness opened the whole programme ${title} for you.`],
      button: 'Start training',
    },
    refunded: {
      subject: `Your refund: ${title}`,
      heading: 'Your payment was refunded',
      body: [`${hello} We refunded your payment for ${title}. It goes back the way you paid, which can take a few days.`, ...testNote],
      button: 'Open Sportech Fitness',
    },
    waiting: {
      subject: `Please check a programme: ${title}`,
      heading: 'A programme waits for your check',
      body: [
        `${title} is ready to be checked. Visitors cannot see it until a checker approves it.`,
        'Sign in, open the Fitness admin page and choose Programmes. Look at the videos, steps and safety tips, then approve it or send it back with a note.',
      ],
      button: 'Open Sportech Fitness',
    },
    approved: {
      subject: `Approved: ${title}`,
      heading: 'Your programme is approved',
      body: [`${line(d.checkedBy, 80) || 'A checker'} approved ${title}. You can show it now: open the Fitness admin page and choose Programmes.`],
      button: 'Open Sportech Fitness',
    },
    returned: {
      subject: `Please change something: ${title}`,
      heading: 'Your programme was sent back',
      body: [`${line(d.checkedBy, 80) || 'A checker'} looked at ${title} and asks you to change something. Then send it for checking again.`],
      button: 'Open Sportech Fitness',
    },
  };
  const w = words[kind];
  const aboutMoney = kind === 'paid' || kind === 'refunded';
  const team = kind === 'waiting' || kind === 'approved' || kind === 'returned';
  return build({
    service: 'Sportech Fitness',
    subject: w.subject,
    heading: w.heading,
    paragraphs: w.body,
    rows: aboutMoney && amount ? [[title, ugx(amount)]] : undefined,
    message: kind === 'returned' ? lines(d.note, 500) || undefined : undefined,
    button: { label: w.button, url: kind === 'paid' || kind === 'given' ? page : home },
    reason: team ? 'You received this email because you work on Sportech Fitness.' : 'You received this email because of a programme opened with your Sportech account.',
    internal: team,
  });
}

/** Tells Sportech about an online payment. A child is never named. */
export function ownerFitnessEmail(d: FitnessEmailData, site: string): EmailMessage {
  const title = line(d.programme, 120) || 'a programme';
  const amount = Number(d.amountUgx) || 0;
  return build({
    service: 'Sportech Fitness',
    subject: d.refundNeeded ? `Refund needed: ${title}` : `New payment: ${title}, ${ugx(amount)}`,
    heading: d.refundNeeded ? 'A payment must be refunded' : 'Someone paid for a programme',
    paragraphs: [
      d.refundNeeded
        ? 'This payment opened nothing new: the programme was already open for the person, or it is no longer there. Open the Fitness admin page, choose Payments and press “Request refund”.'
        : 'The programme opened by itself. You do not need to do anything.',
      ...(d.test ? ['This was a test payment. No real money was used.'] : []),
    ],
    rows: [[title, ugx(amount)]],
    details: [['Paid by', line(d.name, 100) || 'No name']],
    button: { label: 'Open Sportech Fitness', url: `${site}/?section=sportech-fitness` },
    reason: 'You received this email because you manage Sportech Fitness.',
    internal: true,
  });
}
