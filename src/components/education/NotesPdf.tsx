import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Clock, Download, FileText, Loader2, Printer, X } from 'lucide-react';
import { getReadableErrorMessage } from '../../firebase/errors';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useContentDownloads, usePrintGuard } from '../../hooks/useContentDownloads';
import { useReadingLook } from '../../hooks/useReadingLook';
import { loadMeasure, loadNoteLogos, loadTextures, type NoteLogos } from '../../documents/assets';
import { notePages, type NoteDoc, type NoteLook } from '../../documents/notesLayout';
import { PaperView } from '../../documents/PaperView';
import type { Measure, Textures } from '../../documents/shapes';
import { minutesLabel, pagesLabel, studyMinutes } from '../../utils/noteText';
import type { ServiceId } from '../../types';
import type { NotePart } from '../../utils/studyParts';
import { NoteText, ReadingLookBar } from './NoteText';
import { ReadMark, useNoteReading } from './NoteReader';

/** Where the notes stand in the course. */
export interface NotePlace {
  /** The academy, for its logo behind the text. */
  serviceId: ServiceId;
  course: string;
  module: string;
  subModule: string;
  /** The names of the topics, by id. */
  topics: { id: string; number: string; title: string }[];
}

export const noteDoc = (parts: NotePart[], place: NotePlace, isWholeTopic = false): NoteDoc => {
  const topic = place.topics.find((t) => t.id === parts[0]?.topicId);
  return {
    course: place.course,
    module: place.module,
    subModule: place.subModule,
    topic: topic && topic.title !== parts[0]?.title ? topic.title : undefined,
    cover: isWholeTopic && topic ? { number: topic.number, title: topic.title } : undefined,
    parts: parts.map(({ number, title, text }) => ({ number, title, text })),
  };
};
const docTitle = (doc: NoteDoc) => (doc.cover ? `${doc.cover.number} ${doc.cover.title}` : `${doc.parts[0].number} ${doc.parts[0].title}`).trim();
const minutesOf = (doc: NoteDoc) => doc.parts.reduce((n, p) => n + studyMinutes(p.text), 0);

/** The letters of the documents are only loaded when a list of PDFs is on the screen. */
function useMeasure(): Measure | null {
  const [measure, setMeasure] = useState<Measure | null>(null);
  useEffect(() => {
    let active = true;
    loadMeasure().then((m) => active && setMeasure(() => m)).catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return measure;
}

const pageCount = (doc: NoteDoc, look: NoteLook, measure: Measure | null) => (measure ? notePages(doc, look, { measure }).length : 0);

/** The PDF of one note, below its text. */
export const NotePdfButton: React.FC<{ part: NotePart; place: NotePlace; onOpen: () => void }> = ({ part, place, onOpen }) => {
  const [look] = useReadingLook();
  const measure = useMeasure();
  const pages = useMemo(() => pageCount(noteDoc([part], place), look, measure), [part, place, look, measure]);
  return (
    <button type="button" onClick={onOpen} className="flex min-h-[56px] w-full cursor-pointer items-center gap-3 rounded-[14px] border border-[#C9CAC2] bg-[#F7F7F2] px-3.5 py-2.5 text-left hover:border-black">
      <FileText className="h-6 w-6 shrink-0 text-[#245BFF]" aria-hidden="true" />
      <span className="min-w-0">
        <span className="block text-[15px] font-semibold text-black">Open these notes as a PDF</span>
        <span className="block text-[14px] text-[#3A3D44]">{[pages ? pagesLabel(pages) : '', `${minutesLabel(studyMinutes(part.text))} to read`].filter(Boolean).join(', ')}</span>
      </span>
    </button>
  );
};

/** The PDF notes of a sub-module, by topic. */
export const NotesPdfList: React.FC<{ notes: NotePart[]; place: NotePlace; isRead: (id: string) => boolean; isStaff: boolean; onOpen: (parts: NotePart[], isWholeTopic: boolean) => void }> = ({ notes, place, isRead, isStaff, onOpen }) => {
  const [look] = useReadingLook();
  const measure = useMeasure();
  const groups = useMemo(() => {
    const list = place.topics.map((t) => ({ id: t.id, name: `${t.number} ${t.title}`.trim(), parts: notes.filter((n) => n.topicId === t.id) }));
    const own = notes.filter((n) => !n.topicId);
    return [...(own.length ? [{ id: 'own', name: place.subModule, parts: own }] : []), ...list].filter((g) => g.parts.length);
  }, [notes, place]);
  const [openId, setOpenId] = useState<string | null>(groups[0]?.id ?? null);

  return (
    <div className="space-y-3">
      <p className="max-w-[72ch] text-[15px] text-[#3A3D44]">Every note is also a PDF that you read here, page by page. The time is what most learners need to read it with care.</p>
      {groups.map((g) => {
        const isOpen = openId === g.id;
        const whole = g.parts.length > 1 ? noteDoc(g.parts, place, true) : null;
        return (
          <section key={g.id} className={`rounded-[14px] border bg-white ${isOpen ? 'border-[#9DB4FF]' : 'border-[#E2E2DC]'}`}>
            <button type="button" aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : g.id)} className="flex min-h-[52px] w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left">
              <span className="min-w-0 flex-1">
                <span className="block wrap-break-word text-[16px] font-bold leading-snug text-black">{g.name}</span>
                <span className="block text-[14px] text-[#3A3D44]">{g.parts.length} PDF{g.parts.length === 1 ? '' : 's'}, {minutesLabel(g.parts.reduce((n, p) => n + studyMinutes(p.text), 0))}</span>
              </span>
              <ChevronDown className={`h-5 w-5 shrink-0 text-[#5E6168] transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {isOpen && (
              <ul className="border-t border-[#E2E2DC]">
                {g.parts.map((p) => {
                  const pages = pageCount(noteDoc([p], place), look, measure);
                  return (
                    <li key={p.id} className="border-b border-[#E2E2DC] last:border-b-0">
                      <button type="button" onClick={() => onOpen([p], false)} className="flex min-h-[60px] w-full cursor-pointer items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[#F7F7F2]">
                        <FileText className="h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block wrap-break-word text-[15px] font-semibold leading-snug text-black">{p.number} {p.title}</span>
                          <span className="flex flex-wrap items-center gap-x-1.5 text-[14px] text-[#3A3D44]">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {minutesLabel(studyMinutes(p.text)).replace('a', 'A')}{pages ? `, ${pagesLabel(pages)}` : ''}
                          </span>
                        </span>
                        {!isStaff && <ReadMark state={isRead(p.id) ? 'read' : 'todo'} />}
                      </button>
                    </li>
                  );
                })}
                {whole && (
                  <li className="border-t border-[#E2E2DC] p-3.5">
                    <button type="button" onClick={() => onOpen(g.parts, true)} className="btn-secondary min-h-[44px] w-full gap-2 px-4 text-[15px] sm:w-auto">
                      <FileText className="h-4 w-4" aria-hidden="true" />
                      The whole topic in one PDF
                    </button>
                  </li>
                )}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
};

/** The pages of a PDF, with the choices for easier reading, and for those who may, the buttons to keep or print it. */
export const NotesPdfModal: React.FC<{ parts: NotePart[]; isWholeTopic: boolean; place: NotePlace; isRead: (id: string) => boolean; onRead?: (id: string) => void; onClose: () => void }> = ({ parts, isWholeTopic, place, isRead, onRead, onClose }) => {
  const [look, setLook] = useReadingLook();
  const canDownload = useContentDownloads();
  usePrintGuard(!canDownload);
  const [tools, setTools] = useState<{ measure: Measure; textures: Textures; logos: NoteLogos } | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  const doc = useMemo(() => noteDoc(parts, place, isWholeTopic), [parts, place, isWholeTopic]);
  const title = docTitle(doc);

  useEffect(() => {
    let active = true;
    Promise.all([loadMeasure(), loadTextures('note'), loadNoteLogos(place.serviceId)])
      .then(([measure, textures, logos]) => active && setTools({ measure, textures, logos }))
      .catch((err) => active && setProblem(getReadableErrorMessage(err, 'The PDF could not be shown. Please close it and try again.')));
    return () => {
      active = false;
    };
  }, [place.serviceId]);
  const pages = useMemo(() => (tools ? notePages(doc, look, tools) : null), [doc, look, tools]);

  // On paper always white: a black page costs a lot of ink.
  const sheets = useMemo(() => (tools && printing ? notePages(doc, { ...look, paper: 'white' }, tools) : null), [doc, look, tools, printing]);

  // Reading the PDF of one note counts the same as reading its text.
  const single = isWholeTopic ? null : parts[0];
  const { end } = useNoteReading(single, single ? isRead(single.id) : true, onRead);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: true, onClose });

  useEffect(() => {
    if (!printing) return;
    const stop = () => {
      document.body.classList.remove('printing-document');
      setPrinting(false);
    };
    document.body.classList.add('printing-document');
    window.addEventListener('afterprint', stop, { once: true });
    const timer = window.setTimeout(() => window.print(), 50);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', stop);
      document.body.classList.remove('printing-document');
    };
  }, [printing]);

  const download = async () => {
    setBusy(true);
    setProblem('');
    try {
      const { documentPdf } = await import('../../documents/pdf');
      const pdf = await documentPdf(pages!, { title, subject: `${doc.subModule}, ${doc.course}`, number: 'notes' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(pdf.output('blob'));
      a.download = `Sportech_Notes_${title.replace(/[^\p{L}\p{N}.]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60)}.pdf`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The PDF could not be made. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return createPortal(
    <>
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-5" onClick={onClose}>
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`PDF notes: ${title}`}
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-hidden bg-[#F7F7F2] shadow-2xl sm:max-h-[calc(100dvh-2.5rem)] sm:rounded-[24px]"
        >
          <div className="flex shrink-0 items-center gap-3 border-b border-[#DEDED6] bg-white px-4 py-3 sm:px-6">
            <div className="min-w-0 flex-1">
              <h3 className="wrap-break-word text-[17px] font-extrabold leading-snug text-black">{title}</h3>
              <p className="text-[14px] text-[#3A3D44]">{[pages ? pagesLabel(pages.length) : '', `${minutesLabel(minutesOf(doc))} to read`].filter(Boolean).join(', ')}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[#C9CAC2] bg-white hover:border-black">
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-3 py-4 sm:px-6">
            <ReadingLookBar look={look} onChange={setLook} />
            {problem && <p role="alert" className="rounded-2xl bg-[#FBE9EA] px-4 py-3 text-sm font-semibold text-[#A3121D]">{problem}</p>}
            {pages ? (
              <>
                {/* A screen reader gets the text itself, with its headings and tables, not the picture of the pages. */}
                <div className="sr-only">
                  {parts.map((p) => (
                    <section key={p.id}>
                      <h4>{p.number} {p.title}</h4>
                      <NoteText text={p.text} look={{ size: 'normal', paper: 'white' }} />
                    </section>
                  ))}
                </div>
                <div aria-hidden="true" onContextMenu={canDownload ? undefined : (e) => e.preventDefault()} className="mx-auto max-w-[620px]"><PaperView pages={pages} label={title} /></div>
              </>
            ) : (
              !problem && (
                <div className="flex flex-col items-center gap-3 py-24 text-sm font-semibold text-[#5E6168]" role="status">
                  <Loader2 className="h-7 w-7 animate-spin text-[#245BFF]" aria-hidden="true" />
                  One moment…
                </div>
              )
            )}
            {pages && <div ref={end} className="h-px" aria-hidden="true" />}
          </div>
          {canDownload && <div className="flex shrink-0 flex-wrap gap-2 border-t border-[#DEDED6] bg-white px-4 py-3 sm:px-6">
            <button type="button" disabled={!pages || busy} onClick={() => void download()} className="btn-primary min-h-[44px] flex-1 gap-2 px-4 text-sm sm:flex-none">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Download className="h-4 w-4" aria-hidden="true" />} Download PDF
            </button>
            <button type="button" disabled={!pages} onClick={() => setPrinting(true)} className="btn-secondary hidden min-h-[44px] gap-2 px-4 text-sm sm:inline-flex">
              <Printer className="h-4 w-4" aria-hidden="true" /> Print
            </button>
          </div>}
        </div>
      </div>
      {sheets && <div className="document-print is-notes"><PaperView pages={sheets} label={title} /></div>}
    </>,
    document.body
  );
};
