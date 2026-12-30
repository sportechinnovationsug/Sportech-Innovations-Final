import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ExternalLink, Plus, Save, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getReadableErrorMessage } from '../../firebase/errors';
import {
  DEFAULT_FITNESS_PAGE, FITNESS_LIMITS, FITNESS_MAX_OFFERS, FITNESS_OFFER_ICONS, fitnessPageService,
  type FitnessOffer, type FitnessOfferIcon, type FitnessPageContent,
} from '../../services/fitness/fitnessPageService';
import { readAndCompressImage } from '../../utils/fileUpload';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import {
  AdminBadge, AdminHead, AdminNotice, AdminWaiting, adminCard, adminDelete, adminEdit, adminIcon, adminIconRed, adminPlain, adminPrimary, adminUpload, fieldInput, fieldLabel, fieldSelect, type AdminNote,
} from './fitnessAdminUi';
import { FITNESS_ICONS } from '../fitness/fitnessIcons';

type TextKey = 'headline' | 'subtitle' | 'noticeTitle' | 'noticeText' | 'offersTitle';

/** Sportech Fitness, piece F2: the picture, texts and cards of the Fitness home page. */
export const FitnessHomeSection: React.FC<{ onOpenPage: () => void }> = ({ onOpenPage }) => {
  const { user } = useAuth();
  const [page, setPage] = useState<FitnessPageContent | null>(null);
  const [isOwn, setIsOwn] = useState(false);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState<'' | 'load' | 'file' | 'save' | 'delete'>('load');
  const [ask, setAsk] = useState<null | 'page' | FitnessOffer>(null);
  const [note, setNote] = useState<AdminNote>(null);

  const load = async () => {
    setBusy('load');
    setNote(null);
    try {
      const r = await fitnessPageService.load();
      setPage(r.content);
      setIsOwn(r.isOwn);
    } catch (err) {
      setNote({ ok: false, text: getReadableErrorMessage(err, 'The page could not be loaded. Please try again.') });
    } finally {
      setBusy('');
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const change = (part: Partial<FitnessPageContent>) => {
    setPage((p) => p && { ...p, ...part });
    setChanged(true);
    setNote(null);
  };

  if (!page) return <AdminWaiting error={busy === 'load' ? '' : note?.text || 'The page could not be loaded. Please try again.'} text="Loading…" onRetry={() => void load()} />;

  const setOffer = (id: string, part: Partial<FitnessOffer>) => change({ offers: page.offers.map((o) => (o.id === id ? { ...o, ...part } : o)) });
  const move = (i: number, by: number) => {
    const offers = [...page.offers];
    [offers[i], offers[i + by]] = [offers[i + by], offers[i]];
    change({ offers });
  };

  const pickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('file');
    try {
      const picture = await readAndCompressImage(file, 1280, 0.72);
      change({ heroImageUrl: picture.dataUrl });
    } catch (err) {
      setNote({ ok: false, text: getReadableErrorMessage(err, 'This picture could not be used. Please choose a PNG, JPG or WebP picture.') });
    } finally {
      setBusy('');
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!page.headline.trim() || page.offers.some((o) => !o.title.trim())) {
      setNote({ ok: false, text: 'Please fill in the page title and a title on every card.' });
      return;
    }
    setBusy('save');
    try {
      setPage(await fitnessPageService.save(page, user.uid));
      setIsOwn(true);
      setChanged(false);
      setNote({ ok: true, text: 'Saved. The Fitness page shows your changes.' });
    } catch (err) {
      setNote({ ok: false, text: getReadableErrorMessage(err, 'The changes were not saved. Please try again.') });
    } finally {
      setBusy('');
    }
  };

  const confirmDelete = async () => {
    if (ask && ask !== 'page') {
      change({ offers: page.offers.filter((o) => o.id !== ask.id) });
      setAsk(null);
      return;
    }
    setBusy('delete');
    try {
      await fitnessPageService.remove();
      setPage(DEFAULT_FITNESS_PAGE);
      setIsOwn(false);
      setChanged(false);
      setNote({ ok: true, text: 'Deleted. The standard page is back.' });
    } catch (err) {
      setNote({ ok: false, text: getReadableErrorMessage(err, 'The page could not be deleted. Please try again.') });
    } finally {
      setBusy('');
      setAsk(null);
    }
  };

  const textField = (key: TextKey, label: string, long = false) => (
    <div>
      <label htmlFor={`fit-${key}`} className={fieldLabel}>{label}</label>
      {long
        ? <textarea id={`fit-${key}`} rows={3} value={page[key]} maxLength={FITNESS_LIMITS[key]} onChange={(e) => change({ [key]: e.target.value })} className={fieldInput({ extra: 'min-h-[72px]' })} />
        : <input id={`fit-${key}`} value={page[key]} maxLength={FITNESS_LIMITS[key]} onChange={(e) => change({ [key]: e.target.value })} className={fieldInput()} />}
    </div>
  );

  return (
    <form onSubmit={save} className="space-y-6">
      <AdminHead title="Fitness Home Page" badges={<AdminBadge tone={isOwn ? 'green' : 'slate'}>{isOwn ? 'Your own page' : 'Standard page'}</AdminBadge>} text="Edit the picture, texts and cards that visitors see on the Fitness home page.">
        <button type="button" onClick={onOpenPage} disabled={changed} title={changed ? 'Save first to see your changes' : undefined} className={`${adminPlain} !py-2`}><ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />See the page</button>
      </AdminHead>

      <section className={adminCard}>
        <h3 className="border-b border-slate-100 pb-3 text-base font-bold text-slate-900">Top of the page</h3>
        <div>
          <span className={fieldLabel}>Picture</span>
          <div className="overflow-hidden rounded-xl bg-slate-900">
            {page.heroImageUrl ? <img src={page.heroImageUrl} alt="Picture at the top of the Fitness page" referrerPolicy="no-referrer" className="h-44 w-full object-cover sm:h-60" /> : <p className="flex h-32 items-center justify-center text-xs text-white">No picture</p>}
          </div>
          <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
            <label className={`${adminUpload} flex-1 !py-2.5`}>
              <Upload className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />{busy === 'file' ? 'Opening the picture…' : 'Choose another picture'}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void pickFile(e)} disabled={busy !== ''} className="sr-only" />
            </label>
            <button type="button" onClick={() => change({ heroImageUrl: '' })} disabled={!page.heroImageUrl || busy !== ''} className={`${adminDelete} !px-4 !py-2`}><Trash2 className="h-4 w-4" aria-hidden="true" />Remove picture</button>
          </div>
        </div>
        {textField('headline', 'Page title')}
        {textField('subtitle', 'Line under the title')}
      </section>

      <section className={adminCard}>
        <h3 className="border-b border-slate-100 pb-3 text-base font-bold text-slate-900">Message</h3>
        {textField('noticeTitle', 'Title')}
        {textField('noticeText', 'Text', true)}
      </section>

      <section className={adminCard}>
        <h3 className="border-b border-slate-100 pb-3 text-base font-bold text-slate-900">Cards ({page.offers.length} of {FITNESS_MAX_OFFERS})</h3>
        {textField('offersTitle', 'Title above the cards')}
        <ul className="space-y-3">
          {page.offers.map((o, i) => (
            <li key={o.id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
                <div>
                  <label htmlFor={`fit-o-${o.id}`} className={fieldLabel}>Card {i + 1}: title</label>
                  <input id={`fit-o-${o.id}`} value={o.title} maxLength={FITNESS_LIMITS.offerTitle} onChange={(e) => setOffer(o.id, { title: e.target.value })} className={fieldInput()} />
                </div>
                <div>
                  <label htmlFor={`fit-i-${o.id}`} className={fieldLabel}>Icon</label>
                  <select id={`fit-i-${o.id}`} value={o.icon} onChange={(e) => setOffer(o.id, { icon: e.target.value as FitnessOfferIcon })} className={fieldSelect()}>
                    {FITNESS_OFFER_ICONS.map((k) => <option key={k} value={k}>{FITNESS_ICONS[k].label}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor={`fit-t-${o.id}`} className={fieldLabel}>Text</label>
                <input id={`fit-t-${o.id}`} value={o.text} maxLength={FITNESS_LIMITS.offerText} onChange={(e) => setOffer(o.id, { text: e.target.value })} className={fieldInput()} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move card ${i + 1} up`} className={adminIcon}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === page.offers.length - 1} aria-label={`Move card ${i + 1} down`} className={adminIcon}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                <button type="button" onClick={() => setAsk(o)} aria-label={`Delete card ${i + 1}`} className={adminIconRed}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={page.offers.length >= FITNESS_MAX_OFFERS}
          onClick={() => change({ offers: [...page.offers, { id: `offer-${Date.now()}`, icon: 'programme', title: '', text: '' }] })}
          className={`${adminEdit} !py-2`}
        ><Plus className="h-4 w-4" aria-hidden="true" />Add a card</button>
      </section>

      <AdminNotice note={note} onClose={() => setNote(null)} />
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
        {changed && !note && <p role="status" className="w-full text-xs font-medium text-amber-800 sm:mr-auto sm:w-auto">You have changes that are not saved yet.</p>}
        <button type="button" onClick={() => setAsk('page')} disabled={!isOwn || busy !== ''} className={`${adminDelete} !px-4 !py-2`}><Trash2 className="w-3.5 h-3.5" aria-hidden="true" />Delete my page</button>
        <button type="submit" disabled={busy !== ''} className={adminPrimary}><Save className="w-3.5 h-3.5" aria-hidden="true" />{busy === 'save' ? 'Saving…' : 'Save Changes'}</button>
      </div>

      <ConfirmDialogModal
        isOpen={ask !== null}
        serviceName="Sportech Fitness"
        title={ask === 'page' ? 'Delete your page?' : 'Delete this card?'}
        message={ask === 'page' || !ask ? 'Your picture, texts and cards are deleted. The standard page comes back.' : `“${ask.title || 'This card'}” is taken off. Press Save afterwards to keep this change.`}
        confirmLabel="Delete"
        isProcessing={busy === 'delete'}
        onConfirm={() => void confirmDelete()}
        onClose={() => setAsk(null)}
      />
    </form>
  );
};
