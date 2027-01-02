/** The Security section of the Monitoring Centre. The rules are in 20270102000087_security_record.sql. */
export interface AccountCard {
  uid: string;
  kind: 'owner' | 'admin' | 'educator' | 'child' | 'learner';
  /** '' when the person who looks may pause or open this account. */
  whyNot: string;
  paused: boolean;
  joined: string;
  name: string | null;
  email: string | null;
  pause: { reason: string | null; by: string; at: string; byOwner: boolean } | null;
  earlier: number;
}
export interface SecurityEvent { id: number; kind: string; country: string | null; times: number; first: string; last: string; doneAt: string | null; doneBy: string | null; note: string | null; person: AccountCard | null }
export type RecordArea = 'right' | 'account' | 'price' | 'course' | 'product' | 'payment' | 'access' | 'mark' | 'document' | 'parent';
export interface AdminRecord { id: number; at: string; actor: string; area: RecordArea; action: 'added' | 'changed' | 'removed'; source: string; title: string; person: string | null; before: Record<string, unknown>; after: Record<string, unknown>; hidden: boolean }

export const KIND_NAMES: Record<AccountCard['kind'], string> = { owner: 'Super admin', admin: 'Admin', educator: 'Educator', child: 'Child', learner: 'Learner' };
export const cardName = (p: AccountCard): string => p.name || p.email || (p.kind === 'child' ? 'A child (name hidden)' : 'Somebody without a name');

export function countryName(code: string | null): string {
  if (!code) return 'a country we do not know';
  if (code === 'T1') return 'the Tor network, which hides the country';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; } catch { return code; }
}

/** What happened and what to do. Null for a kind this version does not know. */
export function securityText(e: { kind: string; country: string | null; times: number; who: string | null }): { title: string; advice: string; urgent: boolean } | null {
  const who = e.who || 'An account';
  switch (e.kind) {
    case 'wrong_password':
      return { urgent: false, title: e.who ? `Many wrong passwords for ${e.who === 'A learner' ? 'a learner' : e.who}` : 'Many wrong passwords for an email that has no account', advice: 'Somebody may be guessing, or the person forgot the password. The owner of the account did nothing wrong, so do not pause it for this alone. If it goes on for days, ask the person to choose a new password.' };
    case 'wrong_code':
      return { urgent: true, title: `Wrong two-step codes${e.who ? ` for ${e.who === 'A learner' ? 'a learner' : e.who}` : ''}`, advice: 'Somebody may know the password, but not the code. Ask the person if it was them. If not, they must choose a new password today.' };
    case 'many_accounts':
      return { urgent: true, title: 'One device tried many accounts', advice: 'This is how break-ins are tried. The application stopped that device for some minutes. If you see this on several days, tell the super admin.' };
    case 'new_country':
      return { urgent: true, title: `${who} signed in from ${countryName(e.country)} for the first time`, advice: 'Call the person and ask if it was them. Travel, or an app that hides the location (VPN), is a normal reason. If it was not them, the account must be paused at once.' };
    case 'new_right':
      return { urgent: true, title: `${who === 'An account' ? 'Somebody' : who} became an admin or got more rights`, advice: 'Only the super admin can do this. If the super admin did not do it, tell him at once and pause the account.' };
    case 'many_changes':
      return { urgent: true, title: `${who} made 50 changes in one hour`, advice: 'This can be normal on a busy day. Look at the changes in the admin record, and ask the person if something looks strange.' };
    default:
      return null;
  }
}

export const AREAS: { id: RecordArea; label: string }[] = [
  { id: 'right', label: 'Admins and educators' }, { id: 'account', label: 'Accounts' }, { id: 'price', label: 'Prices' }, { id: 'course', label: 'Courses' }, { id: 'product', label: 'Products' },
  { id: 'payment', label: 'Payments and orders' }, { id: 'access', label: 'Access to courses' }, { id: 'mark', label: 'Marks' }, { id: 'document', label: 'Certificates and transcripts' }, { id: 'parent', label: 'Parent requests' },
];
const THINGS: Record<string, string> = {
  super_admin_emails: 'the super admin', admins: 'the admin', educators: 'the educator', profiles: 'the account', courses: 'the course', products: 'the product', shop_delivery_zones: 'the delivery area', payments: 'a payment', orders: 'the order',
  enrolments: 'access to the course', submissions: 'the mark of', final_papers: 'a final assessment', final_permits: 'a permission to sit the final assessment', certificates: 'a certificate', transcripts: 'a transcript', parent_requests: 'a parent request',
};
/** "changed the course Java, for Nakato" */
export function recordLine(r: AdminRecord): string {
  const title = ['payments', 'parent_requests', 'final_papers', 'final_permits'].includes(r.source) ? '' : r.title;
  const thing = `${THINGS[r.source] || r.source}${title ? ` ${title}` : ''}`;
  const verb = r.source === 'profiles' && r.after.status === 'suspended' ? 'paused' : r.source === 'profiles' && r.before.status === 'suspended' && r.after.status === 'active' ? 'opened again' : r.action === 'added' && r.source === 'enrolments' ? 'gave' : r.action;
  const person = r.person ? (r.source === 'profiles' ? ` of ${r.person === 'A learner' ? 'a learner' : r.person}` : `, for ${r.person === 'A learner' ? 'a learner' : r.person}`) : '';
  return `${verb} ${thing}${person}`;
}

const FIELDS: Record<string, string> = {
  status: 'State', role: 'Role', admin_tier: 'Level', assigned_platforms: 'Services', assigned_services: 'Academies', can_download_content: 'May download course content', email: 'Email', price_ugx: 'Price', price_usd: 'Price in dollars', is_free: 'Free',
  publication_status: 'State', grading_scheme: 'Grading', price: 'Price', is_active: 'On sale', fee: 'Delivery fee', refund_reason: 'Reason of the refund', order_status: 'Order', payment_status: 'Payment', total_amount: 'Total', access_scope: 'Access', paid_unit_ids: 'Paid modules',
  paid_amount_ugx: 'Paid', score: 'Mark', marks: 'Marks', state: 'State', grade_letter: 'Grade', grade_approval_status: 'Approval', revoked_reason: 'Reason', module_id: 'Module',
};
const MONEY = ['price_ugx', 'price', 'fee', 'total_amount', 'paid_amount_ugx'];
const PLATFORMS: Record<string, string> = { all: 'All', 'sportech-monitoring': 'Monitoring Centre', suspended: 'Paused' };
const words = (v: unknown): string => PLATFORMS[String(v)] || String(v).replace(/^sportech-/, '').replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
function value(field: string, v: unknown): string {
  if (v === undefined || v === null || v === '') return 'nothing';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (MONEY.includes(field) && Number.isFinite(Number(v))) return `UGX ${Number(v).toLocaleString('en-GB')}`;
  if (field === 'paid_unit_ids' && Array.isArray(v)) return `${v.length} ${v.length === 1 ? 'module' : 'modules'}`;
  if (Array.isArray(v)) return v.length ? v.map(words).join(', ') : 'nothing';
  return ['email', 'refund_reason', 'revoked_reason', 'module_id'].includes(field) ? String(v) : typeof v === 'number' ? String(v) : words(v);
}
export interface ChangeLine { name: string; from: string | null; to: string | null }
/** What changed, one line for each value, in plain words. */
export function changeLines(r: Pick<AdminRecord, 'before' | 'after' | 'action'>): ChangeLine[] {
  const line = (name: string, field: string, a: unknown, b: unknown): ChangeLine => ({ name, from: r.action === 'added' ? null : value(field, a), to: r.action === 'removed' ? null : value(field, b) });
  return [...new Set([...Object.keys(r.before), ...Object.keys(r.after)])].flatMap((field) => {
    if (field !== 'module_prices') return [line(FIELDS[field] || words(field), field, r.before[field], r.after[field])];
    const a = (r.before[field] || {}) as Record<string, unknown>;
    const b = (r.after[field] || {}) as Record<string, unknown>;
    return [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((m) => a[m] !== b[m]).map((m) => line(`Price of ${m}`, 'price', a[m], b[m]));
  });
}
