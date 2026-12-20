/**
 * Podcast sponsorships (task 8.6). Sponsors are billed by invoice (bank or
 * mobile money), not through Pesapal. A Podcast admin records each sponsorship;
 * the database (table `podcast_sponsorships`) only lets Podcast admins and the
 * super admin see or change them. Visitors only get the public part of
 * sponsorships that are switched on and running today (`active_podcast_sponsors`).
 */
import { getSupabase } from '../backend/supabase/client';
import type { PodcastCategory } from '../types';

export type SponsorshipScope = 'all' | 'category' | 'episodes';
export type SponsorshipInvoiceStatus = 'unpaid' | 'paid';
export type SponsorshipCurrency = 'UGX' | 'USD';

export interface PodcastSponsorship {
  id: string;
  sponsorName: string;
  logoUrl: string;
  websiteUrl: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  scope: SponsorshipScope;
  category: PodcastCategory | null;
  episodeIds: string[];
  startsOn: string;
  endsOn: string;
  price: number;
  currency: SponsorshipCurrency;
  invoiceNumber: string;
  invoiceStatus: SponsorshipInvoiceStatus;
  paidAt: string | null;
  notes: string;
  isActive: boolean;
  createdAt: string | null;
}

export type SponsorshipInput = Omit<PodcastSponsorship, 'id' | 'invoiceNumber' | 'paidAt' | 'createdAt'> & {
  invoiceNumber?: string;
};

/** What a visitor sees: no contact details, prices or invoice information. */
export interface PublicSponsor {
  id: string;
  sponsorName: string;
  logoUrl: string;
  websiteUrl: string;
  scope: SponsorshipScope;
  category: PodcastCategory | null;
  episodeIds: string[];
}

type Row = {
  id: string;
  sponsor_name: string;
  logo_url: string | null;
  website_url: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  scope: SponsorshipScope;
  category: PodcastCategory | null;
  episode_ids: string[] | null;
  starts_on: string;
  ends_on: string;
  price: number | string;
  currency: SponsorshipCurrency;
  invoice_number: string | null;
  invoice_status: SponsorshipInvoiceStatus;
  paid_at: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string | null;
};

const toSponsorship = (r: Row): PodcastSponsorship => ({
  id: r.id,
  sponsorName: r.sponsor_name,
  logoUrl: r.logo_url || '',
  websiteUrl: r.website_url || '',
  contactName: r.contact_name || '',
  contactEmail: r.contact_email || '',
  contactPhone: r.contact_phone || '',
  scope: r.scope,
  category: r.category,
  episodeIds: r.episode_ids || [],
  startsOn: r.starts_on,
  endsOn: r.ends_on,
  price: Number(r.price) || 0,
  currency: r.currency,
  invoiceNumber: r.invoice_number || '',
  invoiceStatus: r.invoice_status,
  paidAt: r.paid_at,
  notes: r.notes || '',
  isActive: r.is_active,
  createdAt: r.created_at,
});

const blank = (v: string | undefined | null) => (v && v.trim() ? v.trim() : null);

const toColumns = (input: SponsorshipInput) => ({
  sponsor_name: input.sponsorName.trim(),
  logo_url: blank(input.logoUrl),
  website_url: blank(input.websiteUrl),
  contact_name: blank(input.contactName),
  contact_email: blank(input.contactEmail),
  contact_phone: blank(input.contactPhone),
  scope: input.scope,
  category: input.scope === 'category' ? input.category : null,
  episode_ids: input.scope === 'episodes' ? input.episodeIds : [],
  starts_on: input.startsOn,
  ends_on: input.endsOn,
  price: Math.max(0, Number(input.price) || 0),
  currency: input.currency,
  invoice_status: input.invoiceStatus,
  notes: blank(input.notes),
  is_active: input.isActive,
  ...(input.invoiceNumber && input.invoiceNumber.trim() ? { invoice_number: input.invoiceNumber.trim() } : {}),
});

/** Turns database refusals into plain messages. */
export function friendlySponsorshipError(message: string): string {
  if (/row-level security|permission/i.test(message)) return 'Only a Podcast admin can manage sponsorships.';
  if (/ends_on >= starts_on|podcast_sponsorships_check\b/i.test(message)) return 'The end date must be on or after the start date.';
  if (/invoice_number.*(unique|duplicate)|duplicate key/i.test(message)) return 'That invoice number is already used by another sponsorship.';
  if (/website_url/i.test(message)) return 'The website must start with https:// or http://.';
  if (/contact_email/i.test(message)) return 'Please enter a valid contact email, or leave it empty.';
  if (/logo_url/i.test(message)) return 'The logo must be an uploaded image or an https:// link.';
  if (/sponsor_name/i.test(message)) return 'Please enter the sponsor name (at least 2 characters).';
  if (/category/i.test(message)) return 'Please choose the podcast category this sponsorship covers.';
  if (/episode_ids|cardinality/i.test(message)) return 'Please choose at least one episode.';
  return message || 'The sponsorship could not be saved.';
}

const fail = (error: { message?: string } | null): never => {
  throw new Error(friendlySponsorshipError(error?.message || ''));
};

/** True when a sponsor covers this episode. */
export function sponsorCoversEpisode(
  sponsor: Pick<PublicSponsor, 'scope' | 'category' | 'episodeIds'>,
  episode: { id: string; podcastCategory?: PodcastCategory | null }
): boolean {
  if (sponsor.scope === 'all') return true;
  if (sponsor.scope === 'category') return !!episode.podcastCategory && sponsor.category === episode.podcastCategory;
  return sponsor.episodeIds.includes(episode.id);
}

/** Today's date in Kampala as YYYY-MM-DD (the database uses the same day). */
export function kampalaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export type SponsorshipRunState = 'running' | 'upcoming' | 'ended' | 'off';

export function sponsorshipRunState(s: Pick<PodcastSponsorship, 'isActive' | 'startsOn' | 'endsOn'>, today = kampalaToday()): SponsorshipRunState {
  if (!s.isActive) return 'off';
  if (today < s.startsOn) return 'upcoming';
  if (today > s.endsOn) return 'ended';
  return 'running';
}

export const RUN_STATE_LABEL: Record<SponsorshipRunState, string> = {
  running: 'Showing now',
  upcoming: 'Starts later',
  ended: 'Ended',
  off: 'Switched off',
};

export function formatSponsorshipAmount(amount: number, currency: SponsorshipCurrency): string {
  return currency === 'USD'
    ? `USD ${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `USh ${Math.round(amount).toLocaleString('en-US')}`;
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

const SCOPE_TEXT = (s: PodcastSponsorship, categoryLabel: (c: PodcastCategory) => string) =>
  s.scope === 'all'
    ? 'All episodes'
    : s.scope === 'category' && s.category
      ? `${categoryLabel(s.category)} episodes`
      : `${s.episodeIds.length} chosen episode${s.episodeIds.length === 1 ? '' : 's'}`;

/** A spreadsheet (CSV) of sponsorships; cells that could run as formulas are made safe. */
export function sponsorshipsToCsv(rows: PodcastSponsorship[], categoryLabel: (c: PodcastCategory) => string): string {
  const header = ['Invoice', 'Sponsor', 'Contact', 'Email', 'Phone', 'Covers', 'From', 'To', 'Amount', 'Currency', 'Invoice status', 'Paid on', 'Showing'];
  const lines = rows.map((s) =>
    [
      s.invoiceNumber, s.sponsorName, s.contactName, s.contactEmail, s.contactPhone, SCOPE_TEXT(s, categoryLabel),
      s.startsOn, s.endsOn, s.price, s.currency, s.invoiceStatus === 'paid' ? 'Paid' : 'Not paid yet',
      s.paidAt ? s.paidAt.slice(0, 10) : '', RUN_STATE_LABEL[sponsorshipRunState(s)],
    ].map(csvCell).join(',')
  );
  return [header.map(csvCell).join(','), ...lines].join('\r\n');
}

const esc = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** A one-page invoice summary (HTML) the admin can print or save as PDF. All text is escaped. */
export function sponsorshipInvoiceHtml(
  s: PodcastSponsorship,
  categoryLabel: (c: PodcastCategory) => string,
  issuedOn: string = kampalaToday()
): string {
  const amount = formatSponsorshipAmount(s.price, s.currency);
  const billTo = [s.sponsorName, s.contactName, s.contactEmail, s.contactPhone].filter(Boolean).map(esc).join('<br>');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>Invoice ${esc(s.invoiceNumber)}</title>
<style>
body{font-family:Arial,Helvetica,sans-serif;color:#111;max-width:720px;margin:40px auto;padding:0 24px;line-height:1.5}
h1{font-size:22px;margin:0 0 4px}.muted{color:#555;font-size:13px}
table{width:100%;border-collapse:collapse;margin:24px 0}th,td{text-align:left;padding:10px;border-bottom:1px solid #ddd;font-size:14px}
th{background:#f4f6fb}.total td{font-weight:bold;font-size:16px;border-bottom:2px solid #111}
.status{display:inline-block;padding:2px 10px;border-radius:999px;font-size:12px;font-weight:bold;background:${s.invoiceStatus === 'paid' ? '#e7f6ee;color:#067647' : '#fdf2e9;color:#93370d'}}
</style></head><body>
<h1>Sportech Podcast: sponsorship invoice</h1>
<p class="muted">Sportech Innovations · Invoice ${esc(s.invoiceNumber)} · Issued ${esc(issuedOn)}</p>
<p><span class="status">${s.invoiceStatus === 'paid' ? 'Paid' : 'Not paid yet'}</span></p>
<p><strong>Bill to</strong><br>${billTo}</p>
<table><thead><tr><th>Description</th><th>Period</th><th>Amount</th></tr></thead><tbody>
<tr><td>Podcast sponsorship: ${esc(SCOPE_TEXT(s, categoryLabel))}</td><td>${esc(s.startsOn)} to ${esc(s.endsOn)}</td><td>${esc(amount)}</td></tr>
<tr class="total"><td colspan="2">Total</td><td>${esc(amount)}</td></tr>
</tbody></table>
${s.notes ? `<p><strong>Notes</strong><br>${esc(s.notes).replace(/\n/g, '<br>')}</p>` : ''}
<p class="muted">Please pay by bank transfer or mobile money using the details Sportech Innovations sends you, quoting invoice ${esc(s.invoiceNumber)}.</p>
</body></html>`;
}

export const podcastSponsorshipService = {
  /** Every sponsorship, newest first (Podcast admins and the super admin only). */
  async list(): Promise<PodcastSponsorship[]> {
    const { data, error } = await getSupabase()
      .from('podcast_sponsorships')
      .select('*')
      .order('starts_on', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) fail(error);
    return ((data ?? []) as Row[]).map(toSponsorship);
  },

  async create(input: SponsorshipInput): Promise<PodcastSponsorship> {
    const { data, error } = await getSupabase().from('podcast_sponsorships').insert(toColumns(input)).select('*').single();
    if (error) fail(error);
    return toSponsorship(data as Row);
  },

  async update(id: string, input: SponsorshipInput): Promise<void> {
    const { data, error } = await getSupabase().from('podcast_sponsorships').update(toColumns(input)).eq('id', id).select('id');
    if (error) fail(error);
    if (!data?.length) throw new Error('Only a Podcast admin can change sponsorships.');
  },

  async setInvoiceStatus(id: string, status: SponsorshipInvoiceStatus): Promise<void> {
    const { data, error } = await getSupabase().from('podcast_sponsorships').update({ invoice_status: status }).eq('id', id).select('id');
    if (error) fail(error);
    if (!data?.length) throw new Error('Only a Podcast admin can change sponsorships.');
  },

  async remove(id: string): Promise<void> {
    const { data, error } = await getSupabase().from('podcast_sponsorships').delete().eq('id', id).select('id');
    if (error) fail(error);
    if (!data?.length) throw new Error('Only a Podcast admin can delete sponsorships.');
  },

  /** The public part of sponsorships running today. Never throws: no sponsor is shown on failure. */
  async listActivePublic(): Promise<PublicSponsor[]> {
    try {
      const { data, error } = await getSupabase().rpc('active_podcast_sponsors');
      if (error || !Array.isArray(data)) return [];
      return (data as Array<Record<string, unknown>>).map((r) => ({
        id: String(r.id),
        sponsorName: String(r.sponsor_name || ''),
        logoUrl: String(r.logo_url || ''),
        websiteUrl: String(r.website_url || ''),
        scope: r.scope as SponsorshipScope,
        category: (r.category as PodcastCategory | null) || null,
        episodeIds: Array.isArray(r.episode_ids) ? (r.episode_ids as string[]) : [],
      }));
    } catch {
      return [];
    }
  },
};
