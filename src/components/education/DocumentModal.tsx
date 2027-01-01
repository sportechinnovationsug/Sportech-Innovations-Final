import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, Check, Copy, Download, Linkedin, Loader2, Printer, ShieldCheck, X } from 'lucide-react';
import type { IssuedCertificate, IssuedTranscript, ServiceId } from '../../types';
import { educationService, type CertificateSigner } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { useAccountRules } from '../../hooks/useAccountRules';
import { getCustomBranding, subscribeToBrandingChanges, type BrandingConfig } from '../../utils/branding';
import { buildCertificateVerifyUrl, resolveCertificateBranding } from '../../utils/certificateConfig';
import { generateCertificateQrDataUrl, generateTranscriptQrDataUrl } from '../../utils/qrCodeHelper';
import { buildCertificateSharePayload, buildTranscriptSharePayload } from '../../utils/shareHelpers';
import { getCachedSiteContent } from '../../utils/siteContent';
import { getSiteHostLabel } from '../../utils/siteOrigin';
import { ShareButton } from '../common/ShareButton';
import { loadAcademyLogo, loadMeasure, loadNoteLogos, loadPicture, loadTextures } from '../../documents/assets';
import { badgeFile, linkedInAddress } from '../../documents/badgeImage';
import { certificatePage, documentDate, type DocumentExtras } from '../../documents/certificateLayout';
import { transcriptPages } from '../../documents/transcriptLayout';
import { trainingLetterPages, type TrainingLetter } from '../../documents/trainingLetterLayout';
import { logbookPages, skillsListPages, supervisorFormPages } from '../../documents/trainingPapersLayout';
import { PaperView } from '../../documents/PaperView';
import type { PaperPage } from '../../documents/shapes';
import { gpaLabel } from '../../utils/gradeScale';

export type TrainingPaper = 'letter' | 'form' | 'logbook' | 'skills';
const PAPERS: Record<TrainingPaper, { name: string; file: string; pages: (l: TrainingLetter, x: DocumentExtras) => PaperPage[] }> = {
  letter: { name: 'Introductory letter', file: 'Letter', pages: (l, x) => trainingLetterPages(l, letterContact(), x) },
  form: { name: 'Form of the supervisor', file: 'Supervisor_Form', pages: (l, x) => supervisorFormPages(l, letterContact(), x) },
  logbook: { name: 'Logbook', file: 'Logbook', pages: logbookPages },
  skills: { name: 'List of skills', file: 'Skills', pages: skillsListPages },
};

export interface DocumentModalProps {
  certificate?: IssuedCertificate | null;
  transcript?: IssuedTranscript | null;
  /** The introductory letter for industrial training. */
  letter?: TrainingLetter | null;
  /** Which paper of the training opens first. */
  paper?: TrainingPaper;
  onClose: () => void;
  /** The learner whose document it is: only that person shows the marks, and gets the badge. */
  isOwner?: boolean;
  onVerify?: (number: string) => void;
  brandingOverride?: BrandingConfig;
  /** The picture in the admin pages, with the choice of the academy. */
  sample?: { signers?: CertificateSigner[]; service?: ServiceId; onService?: (id: ServiceId) => void };
}

const ACADEMIES: [ServiceId, string][] = [
  ['code-academy', 'Code'],
  ['athlete-education', 'Athlete'],
  ['coach-education', 'Coaches'],
  ['referees-academy', 'Referees'],
];

const letterContact = () => {
  const { primaryEmail, phoneNumbers } = getCachedSiteContent().contact;
  return { email: primaryEmail || 'sportechinnovationsug@gmail.com', phone: phoneNumbers };
};

const save = (blob: Blob, name: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
};
const fileName = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60);

/** Shows a certificate, a transcript or a letter, exactly as it is in the PDF. */
export const DocumentModal: React.FC<DocumentModalProps> = ({ certificate, transcript, letter, paper = 'letter', onClose, isOwner = false, onVerify, brandingOverride, sample }) => {
  const doc = certificate || transcript || letter!;
  const number = letter ? letter.number : (certificate || transcript)!.verificationId;
  const serviceId = transcript ? transcript.courses[0]?.serviceId : (certificate || letter)!.serviceId;
  const isActive = doc.status === 'active' && !sample;
  const { isChild } = useAccountRules();
  const [shownPaper, setShownPaper] = useState<TrainingPaper>(paper);

  const [branding, setBranding] = useState<BrandingConfig>(() => getCustomBranding());
  useEffect(() => subscribeToBrandingChanges(setBranding), []);
  const brand = brandingOverride || branding;

  const [extras, setExtras] = useState<DocumentExtras | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState<'pdf' | 'badge' | 'marks' | null>(null);
  const [copied, setCopied] = useState(false);
  const [marks, setMarks] = useState(Boolean((certificate || transcript)?.showMarks));
  const [printing, setPrinting] = useState(false);
  const isTranscript = Boolean(transcript);
  const isLetter = Boolean(letter);
  const kind = transcript || letter ? 'transcript' : certificate?.moduleTitle ? 'module' : 'course';
  const sampleSigners = sample?.signers;
  const isSample = Boolean(sample);

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [measure, logo, qr, signers, textures, logos] = await Promise.all([
        loadMeasure(),
        loadAcademyLogo(serviceId, brand),
        (isTranscript ? generateTranscriptQrDataUrl : generateCertificateQrDataUrl)(number, { width: 480, darkColor: '#000000' }).catch(() => null),
        isSample ? sampleSigners || [] : educationService.getDocumentSigners(number),
        loadTextures(kind),
        isLetter ? loadNoteLogos(serviceId) : null,
      ]);
      const withPictures = await Promise.all(signers.map(async (s) => ({ ...s, picture: await loadPicture(s.signature) })));
      if (active) setExtras({ logos, textures, measure, logo, qr, signers: withPictures, site: getSiteHostLabel(), isSample });
    };
    load().catch((err) => active && setProblem(getReadableErrorMessage(err, 'The document could not be shown. Please close it and try again.')));
    return () => {
      active = false;
    };
  }, [number, serviceId, brand, isTranscript, isLetter, kind, isSample, sampleSigners]);

  const pages = useMemo(() => (extras ? (certificate ? [certificatePage(certificate, extras)] : letter ? PAPERS[shownPaper].pages(letter, extras) : transcriptPages(transcript!, extras)) : null), [certificate, transcript, letter, shownPaper, extras]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: true, onClose });

  // Printing: the pages stand alone in the document, each on its own sheet.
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

  const person = certificate ? certificate.recipientName : (transcript || letter)!.studentName;
  const what = letter ? letter.moduleTitle : certificate ? certificate.moduleTitle || certificate.courseTitle : transcript!.courses[0]?.courseTitle || transcript!.scopeLabel;
  const heading = sample ? 'How a certificate looks' : letter ? PAPERS[shownPaper].name : transcript ? 'Transcript' : certificate!.moduleTitle ? 'Module certificate' : 'Certificate of completion';
  const label = `${heading} of ${person}: ${what}`;

  const run = async (kind: 'pdf' | 'badge' | 'marks', job: () => Promise<void>, fallback: string) => {
    setBusy(kind);
    setProblem('');
    try {
      await job();
    } catch (err) {
      setProblem(getReadableErrorMessage(err, fallback));
    } finally {
      setBusy(null);
    }
  };
  const downloadPdf = () =>
    run('pdf', async () => {
      // The PDF tool is downloaded only when needed (task 9.6b).
      const { documentPdf } = await import('../../documents/pdf');
      const pdf = await documentPdf(pages!, { title: label, subject: what, number });
      save(pdf.output('blob'), `Sportech_${letter ? PAPERS[shownPaper].file : transcript ? 'Transcript' : certificate!.moduleTitle ? 'Module_Certificate' : 'Certificate'}_${fileName(letter ? letter.workplace : what)}.pdf`);
    }, 'The PDF could not be made. Please try again.');
  const downloadBadge = () =>
    run('badge', async () => save(await badgeFile(certificate!, extras!.measure), `Sportech_Badge_${fileName(what)}.png`), 'The badge could not be made. Please try again.');
  const changeMarks = (on: boolean) =>
    run('marks', async () => setMarks(await educationService.setDocumentMarksVisible(doc.id, on)), 'This could not be saved. Please try again.');

  const facts: [string, string][] = [
    ['Name', person],
    [certificate?.moduleTitle || letter ? 'Module' : 'Course', what],
    ...(letter ? ([['Workplace', `${letter.workplace}, ${letter.town}`], ['Time', `${documentDate(letter.from)} to ${documentDate(letter.until)}`]] as [string, string][]) : []),
    ...(certificate?.moduleTitle ? ([['Part of the course', certificate.courseTitle]] as [string, string][]) : []),
    ['Issued', documentDate(doc.issuedAt)],
    ...(certificate?.moduleTitle && certificate.approvedGradeLetter ? ([['Grade', certificate.approvedGradeLetter]] as [string, string][]) : []),
    ...(certificate?.awardClass ? ([['Class of the award', certificate.awardClass]] as [string, string][]) : []),
    ...(typeof certificate?.cgpa === 'number' ? ([['CGPA', gpaLabel(certificate.cgpa)]] as [string, string][]) : []),
    ...(transcript && typeof transcript.cgpa === 'number' ? ([['Grade point average', gpaLabel(transcript.cgpa)]] as [string, string][]) : []),
    ['Number', number],
  ];
  const button = 'min-h-[44px] px-4 text-sm gap-2';

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-5 bg-black/60" onClick={onClose}>
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={heading}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-5xl max-h-[100dvh] sm:max-h-[calc(100dvh-2.5rem)] flex flex-col bg-[#F7F7F2] sm:rounded-[24px] shadow-2xl overflow-hidden"
        >
          <div className="shrink-0 bg-white border-b border-[#DEDED6] px-4 sm:px-6 py-3 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <h3 className="text-[17px] font-extrabold text-black">{heading}</h3>
              {doc.status === 'revoked' && !sample && <p className="text-[13px] font-semibold text-[#D21F2B]">This document was cancelled. It is not valid.</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="w-11 h-11 shrink-0 rounded-full border border-[#C9CAC2] bg-white inline-flex items-center justify-center cursor-pointer hover:border-black">
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-4">
            {sample?.onService && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Academy">
                {ACADEMIES.map(([id, name]) => (
                  <button key={id} type="button" aria-pressed={sample.service === id} onClick={() => sample.onService!(id)} className={`min-h-[44px] px-4 rounded-full text-sm font-semibold cursor-pointer ${sample.service === id ? 'bg-black text-white' : 'bg-white text-black border border-[#C9CAC2]'}`}>
                    {name}
                  </button>
                ))}
              </div>
            )}

            {letter && letter.status === 'active' && (
              <div className="flex flex-wrap gap-2" role="group" aria-label="Papers of the training">
                {(Object.keys(PAPERS) as TrainingPaper[]).map((k) => (
                  <button key={k} type="button" aria-pressed={shownPaper === k} onClick={() => setShownPaper(k)} className={`min-h-[44px] px-4 rounded-full text-sm font-semibold cursor-pointer ${shownPaper === k ? 'bg-black text-white' : 'bg-white text-black border border-[#C9CAC2]'}`}>
                    {PAPERS[k].name}
                  </button>
                ))}
              </div>
            )}

            {problem && <p role="alert" className="rounded-2xl bg-[#FBE9EA] px-4 py-3 text-sm font-semibold text-[#A3121D]">{problem}</p>}

            {pages ? (
              <PaperView pages={pages} label={label} />
            ) : (
              !problem && (
                <div className="py-24 flex flex-col items-center gap-3 text-sm font-semibold text-[#5E6168]">
                  <Loader2 className="w-7 h-7 animate-spin text-[#245BFF]" aria-hidden="true" />
                  One moment…
                </div>
              )
            )}

            {/* On a phone the letters of the picture are small, so the facts stand here too. */}
            <dl className="sm:hidden rounded-[20px] bg-white border border-[#DEDED6] px-4 divide-y divide-[#DEDED6]">
              {facts.map(([k, v]) => (
                <div key={k} className="py-2.5">
                  <dt className="text-[13px] text-[#5E6168]">{k}</dt>
                  <dd className="text-[15px] font-semibold text-black wrap-break-word">{v}</dd>
                </div>
              ))}
            </dl>

            {isOwner && isActive && !letter && (
              <div className="rounded-[20px] bg-white border border-[#DEDED6] p-4 space-y-3">
                {isChild ? (
                  <p className="text-sm text-[#5E6168]">Someone who checks this document sees your name, the course and the date. Your grades stay private.</p>
                ) : (
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" checked={marks} disabled={busy === 'marks'} onChange={(e) => void changeMarks(e.target.checked)} className="mt-0.5 w-5 h-5 accent-[#245BFF] shrink-0" />
                    <span className="text-sm text-black">
                      <strong className="font-semibold">Show my grades when someone checks this document</strong>
                      <span className="block text-[#5E6168]">Without this, they see your name, the course and the date only.</span>
                    </span>
                  </label>
                )}
                {certificate && !isChild && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <a href={linkedInAddress(certificate, buildCertificateVerifyUrl(number))} target="_blank" rel="noopener noreferrer" className={`btn-secondary ${button}`}>
                      <Linkedin className="w-4 h-4" aria-hidden="true" /> Add to LinkedIn
                    </a>
                    <button type="button" disabled={!extras || busy === 'badge'} onClick={() => void downloadBadge()} className={`btn-secondary ${button}`}>
                      {busy === 'badge' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Award className="w-4 h-4" aria-hidden="true" />} Get digital badge
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="shrink-0 bg-white border-t border-[#DEDED6] px-4 sm:px-6 py-3 flex flex-wrap gap-2">
            <button type="button" disabled={!pages || busy === 'pdf'} onClick={() => void downloadPdf()} className={`btn-primary ${button} flex-1 sm:flex-none`}>
              {busy === 'pdf' ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Download className="w-4 h-4" aria-hidden="true" />} Download PDF
            </button>
            <button type="button" disabled={!pages} onClick={() => setPrinting(true)} className={`btn-secondary ${button} hidden sm:inline-flex`}>
              <Printer className="w-4 h-4" aria-hidden="true" /> Print
            </button>
            {!sample && (
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(number).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2000); }).catch(() => {})}
                className={`btn-secondary ${button}`}
              >
                {copied ? <Check className="w-4 h-4 text-[#10803F]" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />} {copied ? 'Copied' : 'Copy number'}
              </button>
            )}
            {onVerify && !sample && (
              <button type="button" onClick={() => { onClose(); onVerify(number); }} className={`btn-secondary ${button}`}>
                <ShieldCheck className="w-4 h-4" aria-hidden="true" /> Check it
              </button>
            )}
            {isActive && isOwner && !letter && (
              <ShareButton
                label="Share"
                size="md"
                payload={certificate
                  ? buildCertificateSharePayload({ verificationId: number, courseTitle: what, recipientName: person, academyName: resolveCertificateBranding(serviceId, brand).academyDisplayName, serviceId })
                  : buildTranscriptSharePayload(transcript!)}
              />
            )}
          </div>
        </div>
      </div>
      {printing && pages && createPortal(<div className="document-print"><PaperView pages={pages} label={label} /></div>, document.body)}
    </>
  );
};
