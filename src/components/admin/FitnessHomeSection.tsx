import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, ExternalLink, Plus, Save, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { getReadableErrorMessage } from '../../firebase/errors';
import {
  DEFAULT_FITNESS_PAGE, FITNESS_LIMITS, FITNESS_MAX_OFFERS, FITNESS_OFFER_ICONS, fitnessPageService,
  type FitnessOffer, type FitnessOfferIcon, type FitnessPageContent,
} from '../../services/fitness/fitnessPageService';
import { readAndCompressImage } from '../../utils/fileUpload';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { fieldInput, fieldLabel, fieldSelect } from '../common/formStyles';
import { FITNESS_ICONS } from '../fitness/fitnessIcons';

type TextKey = 'headline' | 'subtitle' | 'noticeTitle' | 'noticeText' | 'offersTitle';
const box = 'space-y-4 rounded-2xl border border-[#E2E2DC] bg-white p-5 sm:p-6';
const small = 'inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border border-[#C9CAC4] text-black hover:bg-[#F7F7F2] disabled:cursor-not-allowed disabled:opacity-40';

/** Sportech Fitness, piece F2: the picture, texts and cards of the Fitness home page. */
export const FitnessHomeSection: React.FC<{ onOpenPage: () => void }> = ({ onOpenPage }) => {
  const { user } = useAuth();
  const [page, setPage] = useState<FitnessPageContent | null>(null);
  const [isOwn, setIsOwn] = useState(false);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState<'' | 'load' | 'file' | 'save' | 'delete'>('load');
  const [ask, setAsk] = useState<null | 'page' | FitnessOffer>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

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

  if (!page) {
    return (
      <section className={`${box} text-center`}>
        {busy === 'load' ? <p role="status" className="text-[14px] text-[#5E6168]">Loading…</p> : (
          <>
            <p role="alert" className="text-[14px] text-[#A5131D]">{note?.text}</p>
            <button type="button" onClick={() => void load()} className="btn-primary min-h-[44px] px-5 text-[14px]">Try again</button>
          </>
        )}
      </section>
    );
  }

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
        ? <textarea id={`fit-${key}`} rows={3} value={page[key]} maxLength={FITNESS_LIMITS[key]} onChange={(e) => change({ [key]: e.target.value })} className={fieldInput({ extra: '!h-auto min-h-[96px] py-2.5' })} />
        : <input id={`fit-${key}`} value={page[key]} maxLength={FITNESS_LIMITS[key]} onChange={(e) => change({ [key]: e.target.value })} className={fieldInput()} />}
    </div>
  );

  return (
    <form onSubmit={save} className="space-y-5">
      <section className={box}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[17px] font-bold text-black">Top of the page</h3>
            <p className="mt-1 text-[14px] text-[#5E6168]">{isOwn ? 'You are using your own page.' : 'You are using the standard page.'}</p>
          </div>
          <button type="button" onClick={onOpenPage} disabled={changed} title={changed ? 'Save first to see your changes' : undefined} className="disabled:cursor-not-allowed disabled:opacity-50 inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-[#245BFF] px-4 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]"><ExternalLink className="h-4 w-4" aria-hidden="true" />See the page</button>
        </div>
        <div>
          <span className={fieldLabel}>Picture</span>
          <div className="overflow-hidden rounded-[14px] bg-[#0c1427]">
            {page.heroImageUrl ? <img src={page.heroImageUrl} alt="Picture at the top of the Fitness page" referrerPolicy="no-referrer" className="h-44 w-full object-cover sm:h-60" /> : <p className="flex h-32 items-center justify-center text-[14px] text-white">No picture</p>}
          </div>
          <div className="mt-2.5 flex flex-col gap-2.5 sm:flex-row">
            <label className="flex min-h-[46px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-dashed border-[#8A8D93] px-4 text-center text-[14px] font-semibold text-[#245BFF] focus-within:ring-[3px] focus-within:ring-[#245BFF]/30 hover:bg-[#EEF2FF]">
              <Upload className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />{busy === 'file' ? 'Opening the picture…' : 'Choose another picture'}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void pickFile(e)} disabled={busy !== ''} className="sr-only" />
            </label>
            <button type="button" onClick={() => change({ heroImageUrl: '' })} disabled={!page.heroImageUrl || busy !== ''} className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#D21F2B]/40 px-5 text-[14px] font-semibold text-[#D21F2B] hover:bg-[#FBE9EA] disabled:cursor-not-allowed disabled:opacity-50"><Trash2 className="h-4 w-4" aria-hidden="true" />Remove picture</button>
          </div>
        </div>
        {textField('headline', 'Page title')}
        {textField('subtitle', 'Line under the title')}
      </section>

      <section className={box}>
        <h3 className="text-[17px] font-bold text-black">Message</h3>
        {textField('noticeTitle', 'Title')}
        {textField('noticeText', 'Text', true)}
      </section>

      <section className={box}>
        <h3 className="text-[17px] font-bold text-black">Cards ({page.offers.length} of {FITNESS_MAX_OFFERS})</h3>
        {textField('offersTitle', 'Title above the cards')}
        <ul className="space-y-3">
          {page.offers.map((o, i) => (
            <li key={o.id} className="space-y-3 rounded-[14px] border border-[#E2E2DC] bg-[#F7F7F2] p-4">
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
                <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move card ${i + 1} up`} className={small}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                <button type="button" onClick={() => move(i, 1)} disabled={i === page.offers.length - 1} aria-label={`Move card ${i + 1} down`} className={small}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                <button type="button" onClick={() => setAsk(o)} aria-label={`Delete card ${i + 1}`} className={`${small} !text-[#D21F2B]`}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
              </div>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={page.offers.length >= FITNESS_MAX_OFFERS}
          onClick={() => change({ offers: [...page.offers, { id: `offer-${Date.now()}`, icon: 'programme', title: '', text: '' }] })}
          className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#245BFF] px-5 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        ><Plus className="h-4 w-4" aria-hidden="true" />Add a card</button>
      </section>

      <section className={box}>
        {note ? (
          <p role={note.ok ? 'status' : 'alert'} className={`flex items-start gap-2 rounded-[12px] p-3 text-[14px] font-medium ${note.ok ? 'bg-[#E7F3EC] text-[#0B5A2C]' : 'bg-[#FBE9EA] text-[#A5131D]'}`}>
            {note.ok && <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />}{note.text}
          </p>
        ) : changed && <p role="status" className="text-[14px] font-medium text-[#8A5A00]">You have changes that are not saved yet.</p>}
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-between">
          <button type="button" onClick={() => setAsk('page')} disabled={!isOwn || busy !== ''} className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#D21F2B]/40 px-5 text-[14px] font-semibold text-[#D21F2B] hover:bg-[#FBE9EA] disabled:cursor-not-allowed disabled:opacity-50"><Trash2 className="h-4 w-4" aria-hidden="true" />Delete my page</button>
          <button type="submit" disabled={busy !== ''} className="btn-primary min-h-[46px] gap-2 px-6 text-[14px] disabled:opacity-60"><Save className="h-4 w-4" aria-hidden="true" />{busy === 'save' ? 'Saving…' : 'Save'}</button>
        </div>
      </section>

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
