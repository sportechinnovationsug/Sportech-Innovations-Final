import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Search, ShieldAlert, ShieldX } from 'lucide-react';
import type { CheckedDocument } from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { ACADEMY_CERTIFICATE_THEMES, normalizeCertificateId } from '../../utils/certificateConfig';
import { isTranscriptCredentialId, normalizeTranscriptId } from '../../utils/transcriptConfig';
import { documentDate } from '../../documents/certificateLayout';
import { pitchLines } from '../../documents/shapes';
import { gpaLabel } from '../../utils/gradeScale';

export interface CertificateVerificationPageProps {
  initialCertificateId?: string;
  onBackHome?: () => void;
}

const clean = (raw: string) => (raw.includes('verifyTranscript=') || isTranscriptCredentialId(raw) ? normalizeTranscriptId(raw) : normalizeCertificateId(raw));

const KIND = { course: 'Certificate of a whole course', module: 'Certificate of one module', transcript: 'Transcript of a whole course', training: 'Introductory letter for industrial training' } as const;

type Answer = { number: string; found: CheckedDocument | null };

const Pitch: React.FC = () => (
  <svg aria-hidden="true" viewBox="0 0 200 60" preserveAspectRatio="xMaxYMid slice" className="hidden sm:block absolute inset-y-0 right-0 h-full w-[38%]">
    {pitchLines(4, 4, 192, 52, '#444444', 0.3, false).map((s, i) =>
      s.kind === 'rect' ? <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.r} fill="none" stroke={s.stroke} strokeWidth={s.line} />
        : s.kind === 'circle' ? <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="none" stroke={s.stroke} strokeWidth={s.line} />
          : s.kind === 'line' ? <line key={i} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={s.stroke} strokeWidth={s.line} /> : null
    )}
  </svg>
);

const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-sm text-[#5E6168]">{label}</dt>
    <dd className="mt-0.5 text-[17px] font-bold text-black wrap-break-word">{children}</dd>
  </div>
);

/** Anyone can check here whether a certificate or transcript is real and still valid. */
export const CertificateVerificationPage: React.FC<CertificateVerificationPageProps> = ({ initialCertificateId = '' }) => {
  const [value, setValue] = useState(initialCertificateId);
  const [loading, setLoading] = useState(Boolean(initialCertificateId.trim()));
  const [problem, setProblem] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);

  const check = useCallback(async (raw: string, how: 'qr_scan' | 'manual_id') => {
    const number = clean(raw);
    setAnswer(null);
    if (!number) {
      setLoading(false);
      setProblem('Type the number that stands on the document, or paste the link of its code.');
      return;
    }
    setValue(number);
    setProblem('');
    setLoading(true);
    try {
      setAnswer({ number, found: await educationService.checkDocument(number, how) });
      const url = new URL(window.location.href);
      const isTranscript = isTranscriptCredentialId(number);
      url.searchParams.delete(isTranscript ? 'verify' : 'verifyTranscript');
      url.searchParams.set(isTranscript ? 'verifyTranscript' : 'verify', number);
      window.history.replaceState({}, '', url.toString());
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'The register cannot be reached right now. Please try again in a moment.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCertificateId.trim()) void check(initialCertificateId, 'qr_scan');
  }, [initialCertificateId, check]);

  const d = answer?.found;
  const isValid = d?.status === 'active';

  return (
    <div className="min-h-[70vh] py-6 sm:py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-5">
        <section className="relative overflow-hidden rounded-[24px] bg-black text-white p-6 sm:p-9">
          <Pitch />
          <div className="relative">
            <h1 className="text-[28px] sm:text-4xl font-extrabold leading-tight tracking-tight text-white">Check a certificate, transcript or letter</h1>
            <p className="mt-2 max-w-xl text-[15px] leading-relaxed text-white/85">Every document of Sportech Education is in our register. Only this page shows whether it is real and still valid.</p>
            <form onSubmit={(e) => { e.preventDefault(); void check(value, 'manual_id'); }} className="mt-6 space-y-2">
              <label htmlFor="document-number" className="block text-sm font-semibold text-white">Number on the document</label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  id="document-number"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder="SPT-…"
                  className="flex-1 min-w-0 min-h-[48px] rounded-[14px] bg-white px-3 text-base tracking-tight text-black placeholder:text-[#5E6168] focus:outline-3 focus:outline-offset-2 focus:outline-[#245BFF]"
                />
                <button type="submit" disabled={loading} className="btn-primary min-h-[48px] px-6 gap-2 text-[15px]">
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Search className="w-5 h-5" aria-hidden="true" />}
                  {loading ? 'Checking…' : 'Check'}
                </button>
              </div>
            </form>
          </div>
        </section>

        <div aria-live="polite" className="space-y-5">
          {problem && <p className="rounded-[20px] bg-white border border-[#DEDED6] p-5 text-[15px] font-semibold text-black">{problem}</p>}

          {answer && !d && (
            <section className="rounded-[24px] bg-[#FBE9EA] p-6 flex gap-4">
              <ShieldX className="w-8 h-8 shrink-0 text-[#D21F2B]" aria-hidden="true" />
              <div className="min-w-0">
                <h2 className="text-xl font-extrabold text-black">Not in our register</h2>
                <p className="mt-1 text-[15px] leading-relaxed text-black">
                  There is no document with the number <strong className="break-all">{answer.number}</strong>. Look at the number again. If it is the same as on the document, the document is not from Sportech Education.
                </p>
              </div>
            </section>
          )}

          {d && (
            <section className="rounded-[24px] bg-white border border-[#DEDED6] overflow-hidden">
              <div className={`p-6 flex gap-4 ${isValid ? 'bg-[#E7F3EC]' : 'bg-[#FBE9EA]'}`}>
                {isValid ? <CheckCircle2 className="w-8 h-8 shrink-0 text-[#10803F]" aria-hidden="true" /> : <ShieldAlert className="w-8 h-8 shrink-0 text-[#D21F2B]" aria-hidden="true" />}
                <div>
                  <h2 className="text-xl font-extrabold text-black">{isValid ? 'Real and valid' : 'Cancelled, not valid'}</h2>
                  <p className="mt-1 text-[15px] text-black">
                    {isValid
                      ? `Compare the name, the ${d.kind === 'training' ? 'module and the dates' : 'course and the date'} below with those on the document. They must be the same.`
                      : `Sportech Education cancelled this document${d.revokedAt ? ` on ${documentDate(d.revokedAt)}` : ''}. Do not accept it.`}
                  </p>
                </div>
              </div>
              <dl className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
                <Fact label="Name">{d.name}</Fact>
                <Fact label="Document">{KIND[d.kind]}</Fact>
                <Fact label={d.module ? 'Module' : 'Course'}>
                  {d.module || d.course}
                  {d.module && (
                    <span className="block mt-1 text-[15px] font-normal text-black">
                      {[d.moduleCode, d.moduleTerm].filter(Boolean).join(', ')}
                      {d.moduleCode || d.moduleTerm ? '. ' : ''}One module of the course <strong>{d.course}</strong>{d.kind === 'training' ? '.' : ', not the whole course.'}
                    </span>
                  )}
                </Fact>
                <Fact label="Academy">{ACADEMY_CERTIFICATE_THEMES[d.serviceId]?.academyDefaultName || 'Sportech Education'}</Fact>
                {d.startsOn && d.endsOn && <Fact label="Time of the training">{documentDate(d.startsOn)} to {documentDate(d.endsOn)}</Fact>}
                <Fact label="Issued">{documentDate(d.issuedAt)}</Fact>
                <Fact label="Number"><span className="text-[15px] break-all">{d.number}</span></Fact>
                {d.letter && <Fact label="Grade">{d.letter}</Fact>}
                {typeof d.gpa === 'number' && <Fact label="CGPA">{gpaLabel(d.gpa)}</Fact>}
                {d.standing && <Fact label="Class of the award">{d.standing}</Fact>}
              </dl>
              {d.modules && (
                <div className="border-t border-[#DEDED6] px-6 py-5">
                  <h3 className="text-base font-extrabold text-black">Modules</h3>
                  <ul className="mt-2 divide-y divide-[#DEDED6]">
                    {d.modules.map((m) => (
                      <li key={m.number} className="py-2.5 flex items-baseline gap-3 text-[15px] text-black">
                        <span className="w-7 shrink-0 text-[#5E6168]">{m.number}</span>
                        <span className="min-w-0 flex-1 wrap-break-word">{m.title}</span>
                        <strong className="shrink-0">{m.letter === 'P' ? 'Completed' : m.letter}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="border-t border-[#DEDED6] px-6 py-4 text-sm text-[#5E6168]">
                {d.kind === 'training' ? 'This letter asks for a place. It is not a certificate and says nothing about grades.' : d.letter || typeof d.gpa === 'number' ? 'The learner allows you to see these grades.' : 'This page does not show grades unless the learner allows it. Ask the learner when you need them.'}
              </p>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
