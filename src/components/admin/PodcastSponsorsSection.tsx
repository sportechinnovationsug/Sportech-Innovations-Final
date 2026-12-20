import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, FileText, Loader2, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import type { PodcastCategory, SportechTalk } from '../../types';
import { sportechTalksService } from '../../services/sportechTalksService';
import { readAndCompressImage } from '../../utils/fileUpload';
import {
  RUN_STATE_LABEL,
  formatSponsorshipAmount,
  kampalaToday,
  podcastSponsorshipService,
  sponsorshipInvoiceHtml,
  sponsorshipRunState,
  sponsorshipsToCsv,
  type PodcastSponsorship,
  type SponsorshipInput,
  type SponsorshipRunState,
} from '../../services/podcastSponsorshipService';

const CATEGORY_LABEL: Record<PodcastCategory, string> = {
  tech: 'Tech',
  sports: 'Sports',
  sports_tech: 'Sports Tech',
};
const categoryLabel = (c: PodcastCategory) => CATEGORY_LABEL[c] || c;

const fieldClass =
  'w-full min-h-[44px] rounded-xl border border-black/15 bg-white px-3 py-2 text-base sm:text-sm text-black outline-none focus-visible:border-[#245BFF] focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30';
const labelClass = 'block text-sm font-semibold text-black/80 mb-1';
const primaryBtn =
  'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#245BFF] px-5 text-sm font-bold text-white transition-colors hover:bg-[#1B47D6] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40';
const secondaryBtn =
  'inline-flex min-h-[40px] items-center justify-center gap-2 rounded-xl border border-black/15 bg-white px-4 text-sm font-bold text-black transition-colors hover:border-black/30 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30';

const RUN_STYLE: Record<SponsorshipRunState, string> = {
  running: 'bg-[#12B76A]/10 text-[#067647]',
  upcoming: 'bg-[#245BFF]/10 text-[#1B47D6]',
  ended: 'bg-black/5 text-black/60',
  off: 'bg-black/5 text-black/60',
};

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const emptyForm = (): SponsorshipInput => {
  const today = kampalaToday();
  return {
    sponsorName: '',
    logoUrl: '',
    websiteUrl: '',
    contactName: '',
    contactEmail: '',
    contactPhone: '',
    scope: 'all',
    category: null,
    episodeIds: [],
    startsOn: today,
    endsOn: addDays(today, 30),
    price: 0,
    currency: 'UGX',
    invoiceStatus: 'unpaid',
    notes: '',
    isActive: true,
    invoiceNumber: '',
  };
};

const download = (fileName: string, text: string, type: string) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

type Filter = 'all' | 'running' | 'unpaid';

export const PodcastSponsorsSection: React.FC = () => {
  const [items, setItems] = useState<PodcastSponsorship[]>([]);
  const [episodes, setEpisodes] = useState<SportechTalk[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [editingId, setEditingId] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState<SponsorshipInput>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await podcastSponsorshipService.list());
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not load sponsorships.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    sportechTalksService
      .getSportechTalks({ includeDrafts: false })
      .then((list) => setEpisodes(list.filter((t) => t.publicationStatus !== 'draft')))
      .catch(() => setEpisodes([]));
  }, [load]);

  const counts = useMemo(
    () => ({
      all: items.length,
      running: items.filter((s) => sponsorshipRunState(s) === 'running').length,
      unpaid: items.filter((s) => s.invoiceStatus === 'unpaid').length,
    }),
    [items]
  );
  const visible = useMemo(
    () =>
      items.filter((s) =>
        filter === 'running' ? sponsorshipRunState(s) === 'running' : filter === 'unpaid' ? s.invoiceStatus === 'unpaid' : true
      ),
    [items, filter]
  );
  const unpaidTotals = useMemo(() => {
    const t: Record<string, number> = {};
    items.filter((s) => s.invoiceStatus === 'unpaid').forEach((s) => (t[s.currency] = (t[s.currency] || 0) + s.price));
    return Object.entries(t).map(([c, v]) => formatSponsorshipAmount(v, c as 'UGX' | 'USD'));
  }, [items]);

  const episodeTitle = (id: string) => episodes.find((e) => e.id === id)?.title || 'Episode no longer published';

  const startNew = () => {
    setForm(emptyForm());
    setEditingId('new');
    setMessage(null);
  };
  const startEdit = (s: PodcastSponsorship) => {
    const { id: _id, paidAt: _p, createdAt: _c, ...rest } = s;
    setForm({ ...rest });
    setEditingId(s.id);
    setMessage(null);
  };
  const set = <K extends keyof SponsorshipInput>(key: K, value: SponsorshipInput[K]) => setForm((f) => ({ ...f, [key]: value }));

  const handleLogo = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const { dataUrl } = await readAndCompressImage(file, 600, 0.85);
      set('logoUrl', dataUrl);
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'The logo could not be read.' });
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.scope === 'episodes' && form.episodeIds.length === 0) {
      setMessage({ kind: 'error', text: 'Please choose at least one episode.' });
      return;
    }
    if (form.scope === 'category' && !form.category) {
      setMessage({ kind: 'error', text: 'Please choose the podcast category this sponsorship covers.' });
      return;
    }
    setSaving(true);
    setMessage(null);
    try {
      if (editingId === 'new') await podcastSponsorshipService.create(form);
      else if (editingId) await podcastSponsorshipService.update(editingId, form);
      setEditingId(null);
      setMessage({ kind: 'ok', text: 'Sponsorship saved.' });
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'The sponsorship could not be saved.' });
    } finally {
      setSaving(false);
    }
  };

  const togglePaid = async (s: PodcastSponsorship) => {
    setBusyId(s.id);
    setMessage(null);
    try {
      await podcastSponsorshipService.setInvoiceStatus(s.id, s.invoiceStatus === 'paid' ? 'unpaid' : 'paid');
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not update the invoice.' });
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (s: PodcastSponsorship) => {
    if (!window.confirm(`Delete the sponsorship for ${s.sponsorName}? Its "Sponsored by" spot disappears straight away.`)) return;
    setBusyId(s.id);
    setMessage(null);
    try {
      await podcastSponsorshipService.remove(s.id);
      await load();
    } catch (err) {
      setMessage({ kind: 'error', text: err instanceof Error ? err.message : 'Could not delete the sponsorship.' });
    } finally {
      setBusyId(null);
    }
  };

  const scopeText = (s: PodcastSponsorship) =>
    s.scope === 'all'
      ? 'All episodes'
      : s.scope === 'category' && s.category
        ? `${categoryLabel(s.category)} episodes`
        : s.episodeIds.map(episodeTitle).join(', ');

  return (
    <section aria-labelledby="podcast-sponsors-heading" className="bg-white rounded-2xl border border-black/10 p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 id="podcast-sponsors-heading" className="text-lg font-bold text-black">Sponsors</h2>
          <p className="text-sm text-black/60 max-w-2xl">
            Sponsors are billed by invoice (bank or mobile money). While a sponsorship is switched on and its dates include
            today, listeners see a "Sponsored by" spot on the episodes it covers. Contact details and prices are never shown publicly.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={secondaryBtn}
            disabled={!items.length}
            onClick={() => download('podcast-sponsorships.csv', sponsorshipsToCsv(items, categoryLabel), 'text/csv;charset=utf-8')}
          >
            <Download className="h-4 w-4" aria-hidden="true" /> Spreadsheet
          </button>
          <button type="button" className={primaryBtn} onClick={startNew}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add sponsor
          </button>
        </div>
      </div>

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-3 py-2 text-sm ${
            message.kind === 'error' ? 'border-[#D92D20]/30 bg-[#D92D20]/5 text-[#B42318]' : 'border-[#12B76A]/30 bg-[#12B76A]/5 text-[#067647]'
          }`}
        >
          {message.text}
        </p>
      )}

      {editingId && (
        <form onSubmit={handleSave} className="rounded-2xl border border-[#245BFF]/30 bg-[#245BFF]/[0.03] p-4 sm:p-5 space-y-4" aria-label="Sponsorship details">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-black">{editingId === 'new' ? 'New sponsorship' : 'Change sponsorship'}</h3>
            <button type="button" onClick={() => setEditingId(null)} className="p-2 rounded-lg text-black/60 hover:bg-black/5" aria-label="Close the sponsorship form">
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="sp-name" className={labelClass}>Sponsor name</label>
              <input id="sp-name" required minLength={2} maxLength={120} className={fieldClass} value={form.sponsorName} onChange={(e) => set('sponsorName', e.target.value)} />
            </div>
            <div>
              <label htmlFor="sp-web" className={labelClass}>Website (optional)</label>
              <input id="sp-web" type="url" placeholder="https://" maxLength={500} className={fieldClass} value={form.websiteUrl} onChange={(e) => set('websiteUrl', e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <span className={labelClass}>Logo (optional)</span>
              <div className="flex flex-wrap items-center gap-3">
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="" className="h-12 w-24 object-contain rounded-lg border border-black/10 bg-white" />
                ) : (
                  <span className="text-sm text-black/50">No logo yet</span>
                )}
                <label className={`${secondaryBtn} cursor-pointer`}>
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                  Upload logo
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => void handleLogo(e.target.files?.[0])} />
                </label>
                {form.logoUrl && (
                  <button type="button" className={secondaryBtn} onClick={() => set('logoUrl', '')}>Remove logo</button>
                )}
              </div>
            </div>
            <div>
              <label htmlFor="sp-cname" className={labelClass}>Contact person (private)</label>
              <input id="sp-cname" maxLength={120} className={fieldClass} value={form.contactName} onChange={(e) => set('contactName', e.target.value)} />
            </div>
            <div>
              <label htmlFor="sp-cemail" className={labelClass}>Contact email (private)</label>
              <input id="sp-cemail" type="email" maxLength={254} className={fieldClass} value={form.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} />
            </div>
            <div>
              <label htmlFor="sp-cphone" className={labelClass}>Contact phone (private)</label>
              <input id="sp-cphone" type="tel" maxLength={40} className={fieldClass} value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} />
            </div>
            <div>
              <label htmlFor="sp-scope" className={labelClass}>Shown on</label>
              <select id="sp-scope" className={fieldClass} value={form.scope} onChange={(e) => set('scope', e.target.value as SponsorshipInput['scope'])}>
                <option value="all">All episodes</option>
                <option value="category">One podcast category</option>
                <option value="episodes">Chosen episodes</option>
              </select>
            </div>
            {form.scope === 'category' && (
              <div>
                <label htmlFor="sp-cat" className={labelClass}>Category</label>
                <select id="sp-cat" required className={fieldClass} value={form.category || ''} onChange={(e) => set('category', (e.target.value || null) as PodcastCategory | null)}>
                  <option value="">Choose a category</option>
                  {(Object.keys(CATEGORY_LABEL) as PodcastCategory[]).map((c) => (
                    <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                  ))}
                </select>
              </div>
            )}
            {form.scope === 'episodes' && (
              <fieldset className="sm:col-span-2">
                <legend className={labelClass}>Episodes ({form.episodeIds.length} chosen)</legend>
                {episodes.length === 0 ? (
                  <p className="text-sm text-black/60">There are no published episodes yet.</p>
                ) : (
                  <div className="max-h-56 overflow-y-auto rounded-xl border border-black/10 bg-white divide-y divide-black/5">
                    {episodes.map((ep) => (
                      <label key={ep.id} className="flex min-h-[44px] items-center gap-3 px-3 py-2 text-sm text-black cursor-pointer">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#245BFF]"
                          checked={form.episodeIds.includes(ep.id)}
                          onChange={(e) =>
                            set('episodeIds', e.target.checked ? [...form.episodeIds, ep.id] : form.episodeIds.filter((x) => x !== ep.id))
                          }
                        />
                        <span>{ep.title}</span>
                      </label>
                    ))}
                  </div>
                )}
              </fieldset>
            )}
            <div>
              <label htmlFor="sp-start" className={labelClass}>From</label>
              <input id="sp-start" type="date" required className={fieldClass} value={form.startsOn} onChange={(e) => set('startsOn', e.target.value)} />
            </div>
            <div>
              <label htmlFor="sp-end" className={labelClass}>To</label>
              <input id="sp-end" type="date" required min={form.startsOn} className={fieldClass} value={form.endsOn} onChange={(e) => set('endsOn', e.target.value)} />
            </div>
            <div>
              <label htmlFor="sp-price" className={labelClass}>Agreed price</label>
              <div className="flex gap-2">
                <select aria-label="Currency" className={`${fieldClass} w-28`} value={form.currency} onChange={(e) => set('currency', e.target.value as 'UGX' | 'USD')}>
                  <option value="UGX">UGX</option>
                  <option value="USD">USD</option>
                </select>
                <input id="sp-price" type="number" min={0} step="any" required className={fieldClass} value={form.price} onChange={(e) => set('price', Number(e.target.value))} />
              </div>
            </div>
            <div>
              <label htmlFor="sp-inv" className={labelClass}>Invoice number (leave empty to create one)</label>
              <input id="sp-inv" maxLength={40} className={fieldClass} value={form.invoiceNumber || ''} onChange={(e) => set('invoiceNumber', e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="sp-notes" className={labelClass}>Notes (private; printed on the invoice)</label>
              <textarea id="sp-notes" rows={3} maxLength={1000} className={fieldClass} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
            </div>
            <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold text-black">
              <input type="checkbox" className="h-4 w-4 accent-[#245BFF]" checked={form.isActive} onChange={(e) => set('isActive', e.target.checked)} />
              Show the "Sponsored by" spot during these dates
            </label>
            <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold text-black">
              <input type="checkbox" className="h-4 w-4 accent-[#245BFF]" checked={form.invoiceStatus === 'paid'} onChange={(e) => set('invoiceStatus', e.target.checked ? 'paid' : 'unpaid')} />
              Invoice paid
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryBtn} disabled={saving || uploading}>
              {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />} Save sponsorship
            </button>
            <button type="button" className={secondaryBtn} onClick={() => setEditingId(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter sponsorships">
        {([
          ['all', `All (${counts.all})`],
          ['running', `Showing now (${counts.running})`],
          ['unpaid', `Not paid yet (${counts.unpaid})`],
        ] as [Filter, string][]).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={`min-h-[40px] rounded-full px-4 text-sm font-bold transition-colors ${
              filter === id ? 'bg-[#245BFF] text-white' : 'border border-black/15 bg-white text-black hover:border-black/30'
            }`}
          >
            {label}
          </button>
        ))}
        {unpaidTotals.length > 0 && <span className="text-sm text-black/60">Waiting for payment: {unpaidTotals.join(' + ')}</span>}
      </div>

      {loading ? (
        <p className="flex items-center gap-2 text-sm text-black/60"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading sponsorships…</p>
      ) : visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-black/15 px-4 py-6 text-center text-sm text-black/60">
          {items.length === 0 ? 'No sponsors yet. Press "Add sponsor" to record the first one.' : 'No sponsorships match this filter.'}
        </p>
      ) : (
        <ul className="space-y-3" aria-label="Sponsorships">
          {visible.map((s) => {
            const run = sponsorshipRunState(s);
            return (
              <li key={s.id} className="rounded-2xl border border-black/10 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    {s.logoUrl ? (
                      <img src={s.logoUrl} alt="" className="h-12 w-20 shrink-0 object-contain rounded-lg border border-black/10 bg-white" />
                    ) : (
                      <div className="h-12 w-20 shrink-0 rounded-lg bg-black/5 flex items-center justify-center text-lg font-bold text-black/50" aria-hidden="true">
                        {s.sponsorName.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-bold text-black">{s.sponsorName}</p>
                      <p className="text-sm text-black/60">{scopeText(s)}</p>
                      <p className="text-sm text-black/60">{s.startsOn} to {s.endsOn} · Invoice {s.invoiceNumber}</p>
                    </div>
                  </div>
                  <div className="text-right space-y-1">
                    <p className="font-bold text-black">{formatSponsorshipAmount(s.price, s.currency)}</p>
                    <div className="flex flex-wrap justify-end gap-1">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${RUN_STYLE[run]}`}>{RUN_STATE_LABEL[run]}</span>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                          s.invoiceStatus === 'paid' ? 'bg-[#12B76A]/10 text-[#067647]' : 'bg-[#F79009]/10 text-[#93370D]'
                        }`}
                      >
                        {s.invoiceStatus === 'paid' ? 'Paid' : 'Not paid yet'}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={secondaryBtn} disabled={busyId === s.id} onClick={() => void togglePaid(s)}>
                    {s.invoiceStatus === 'paid' ? 'Mark as not paid' : 'Mark as paid'}
                  </button>
                  <button
                    type="button"
                    className={secondaryBtn}
                    onClick={() => download(`invoice-${s.invoiceNumber}.html`, sponsorshipInvoiceHtml(s, categoryLabel), 'text/html;charset=utf-8')}
                  >
                    <FileText className="h-4 w-4" aria-hidden="true" /> Invoice
                  </button>
                  <button type="button" className={secondaryBtn} onClick={() => startEdit(s)}>
                    <Pencil className="h-4 w-4" aria-hidden="true" /> Change
                  </button>
                  <button type="button" className={`${secondaryBtn} text-[#B42318]`} disabled={busyId === s.id} onClick={() => void remove(s)}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
