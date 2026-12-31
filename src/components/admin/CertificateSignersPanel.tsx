import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eraser, Loader2, PenLine, Trash2, Upload } from 'lucide-react';
import { educationService, type CertificateSigner } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import type { ServiceId } from '../../types';
import { sampleCertificate } from '../../documents/sample';
import { inkOnly, trimmedPng } from '../../documents/signature';
import { DocumentModal } from '../education/DocumentModal';

const PLACES = [
  { slot: 1, name: 'First signature (left)', hint: 'For example the head of Sportech Education.' },
  { slot: 2, name: 'Second signature (right)', hint: 'For example the head of the academy. You can leave it empty.' },
];
const field = 'w-full min-h-[48px] rounded-[14px] border border-[#C9CAC2] bg-white px-4 text-base text-black focus:outline-3 focus:outline-offset-1 focus:outline-[#245BFF]';

/** Draw with a finger, a pen or the mouse. */
const SignaturePad: React.FC<{ onChange: (png: string | null) => void }> = ({ onChange }) => {
  const canvas = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);
  const point = (e: React.PointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 900, y: ((e.clientY - r.top) / r.height) * 300 };
  };
  const line = (to: { x: number; y: number }) => {
    const g = canvas.current!.getContext('2d')!;
    g.strokeStyle = '#000000';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(last.current!.x, last.current!.y);
    g.lineTo(to.x + 0.01, to.y);
    g.stroke();
    last.current = to;
  };
  const stop = () => {
    if (!last.current) return;
    last.current = null;
    onChange(trimmedPng(canvas.current!));
  };
  return (
    <div>
      <div className="relative">
        <canvas
          ref={canvas}
          width={900}
          height={300}
          role="img"
          aria-label="Field to draw the signature in"
          onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); last.current = point(e); line(last.current); setEmpty(false); }}
          onPointerMove={(e) => last.current && line(point(e))}
          onPointerUp={stop}
          onPointerCancel={stop}
          className="block w-full aspect-[3/1] rounded-[14px] border-2 border-dashed border-[#C9CAC2] bg-white touch-none cursor-crosshair"
        />
        {empty && <span className="absolute inset-0 flex items-center justify-center gap-2 text-[15px] text-[#5E6168] pointer-events-none"><PenLine className="w-4 h-4" aria-hidden="true" /> Sign here with your finger</span>}
      </div>
      {!empty && (
        <button type="button" onClick={() => { canvas.current!.getContext('2d')!.clearRect(0, 0, 900, 300); setEmpty(true); onChange(null); }} className="mt-2 min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-black cursor-pointer">
          <Eraser className="w-4 h-4" aria-hidden="true" /> Clear and sign again
        </button>
      )}
    </div>
  );
};

/** Who signs new certificates and transcripts, and with which signature. */
export const CertificateSignersPanel: React.FC = () => {
  const [signers, setSigners] = useState<CertificateSigner[] | null>(null);
  const [problem, setProblem] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<{ slot: number; fullName: string; jobTitle: string; signature: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const [preview, setPreview] = useState<ServiceId | null>(null);

  const load = useCallback(async () => {
    try {
      setSigners(await educationService.getActiveSigners());
    } catch (err) {
      setSigners([]);
      setProblem(getReadableErrorMessage(err, 'The signatures could not be loaded.'));
    }
  }, []);
  useEffect(() => void load(), [load]);

  const act = async (job: () => Promise<void>, done: string) => {
    setBusy(true);
    setProblem('');
    setNotice('');
    try {
      await job();
      setNotice(done);
      setEditing(null);
      setRemoving(null);
      await load();
    } catch (err) {
      setProblem(getReadableErrorMessage(err, 'This could not be saved. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const choosePicture = async (file: File | undefined) => {
    if (!file || !editing) return;
    try {
      setEditing({ ...editing, signature: await inkOnly(file) });
      setProblem('');
    } catch {
      setProblem('This picture could not be used. Take a photo of a dark signature on white paper.');
    }
  };
  const ready = editing && editing.fullName.trim().length >= 3 && editing.jobTitle.trim().length >= 2 && editing.signature;
  const sample = useMemo(() => (preview ? sampleCertificate(preview) : null), [preview]);

  return (
    <section className="rounded-[24px] bg-white border border-[#DEDED6] p-5 sm:p-7 space-y-5">
      <div>
        <h3 className="text-xl font-extrabold text-black">Who signs</h3>
        <p className="mt-1 text-[15px] text-[#5E6168] max-w-2xl">
          The real names and signatures on every new certificate and transcript. Add a signature only when that person agrees. A document that is already signed keeps its signature when you change this.
        </p>
      </div>
      {problem && <p role="alert" className="rounded-2xl bg-[#FBE9EA] px-4 py-3 text-sm font-semibold text-[#A3121D]">{problem}</p>}
      {notice && <p role="status" className="rounded-2xl bg-[#E7F3EC] px-4 py-3 text-sm font-semibold text-[#0B5E2E]">{notice}</p>}

      {!signers ? (
        <Loader2 className="w-6 h-6 animate-spin text-[#245BFF]" aria-label="Loading" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {PLACES.map((place) => {
            const now = signers.find((s) => s.slot === place.slot);
            const form = editing?.slot === place.slot ? editing : null;
            return (
              <div key={place.slot} className="rounded-[20px] border border-[#DEDED6] bg-[#F7F7F2] p-4 sm:p-5 space-y-3">
                <h4 className="text-base font-extrabold text-black">{place.name}</h4>
                {form ? (
                  <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (ready) void act(() => educationService.saveSigner({ slot: form.slot, fullName: form.fullName.trim(), jobTitle: form.jobTitle.trim(), signature: form.signature! }), 'The signature is saved. It stands on every new document.'); }}>
                    <label className="block text-sm font-semibold text-black">Full name
                      <input className={`${field} mt-1 font-normal`} maxLength={60} required value={form.fullName} onChange={(e) => setEditing({ ...form, fullName: e.target.value })} />
                    </label>
                    <label className="block text-sm font-semibold text-black">Job title
                      <input className={`${field} mt-1 font-normal`} maxLength={60} required value={form.jobTitle} onChange={(e) => setEditing({ ...form, jobTitle: e.target.value })} />
                    </label>
                    <div>
                      <span className="block mb-1 text-sm font-semibold text-black">Signature</span>
                      <SignaturePad onChange={(signature) => setEditing((old) => old && { ...old, signature })} />
                      <label className="mt-2 min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[#245BFF] cursor-pointer">
                        <Upload className="w-4 h-4" aria-hidden="true" /> Or choose a photo of the signature
                        <input type="file" accept="image/*" className="sr-only" onChange={(e) => void choosePicture(e.target.files?.[0])} />
                      </label>
                      {form.signature && <img src={form.signature} alt="The signature as it will stand on the document" className="mt-1 h-16 max-w-full object-contain object-left" />}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" disabled={!ready || busy} className="btn-primary min-h-[44px] px-5 text-sm">{busy ? 'Saving…' : 'Save signature'}</button>
                      <button type="button" onClick={() => setEditing(null)} className="btn-secondary min-h-[44px] px-5 text-sm">Cancel</button>
                    </div>
                  </form>
                ) : now ? (
                  <>
                    <img src={now.signature} alt={`Signature of ${now.fullName}`} className="h-16 max-w-full object-contain object-left" />
                    <p className="border-t border-black pt-2 text-[15px] text-black"><strong className="block font-extrabold">{now.fullName}</strong>{now.jobTitle}</p>
                    {removing === place.slot ? (
                      <div className="space-y-2">
                        <p className="text-sm text-black">New documents will not have this signature. Remove it?</p>
                        <div className="flex flex-wrap gap-2">
                          <button type="button" disabled={busy} onClick={() => void act(() => educationService.removeSigner(place.slot), 'The signature is removed from new documents.')} className="min-h-[44px] px-5 rounded-[14px] bg-[#D21F2B] text-white text-sm font-bold cursor-pointer">Yes, remove</button>
                          <button type="button" onClick={() => setRemoving(null)} className="btn-secondary min-h-[44px] px-5 text-sm">No</button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => setEditing({ slot: place.slot, fullName: now.fullName, jobTitle: now.jobTitle, signature: null })} className="btn-secondary min-h-[44px] px-5 text-sm">Change</button>
                        <button type="button" onClick={() => setRemoving(place.slot)} className="btn-secondary min-h-[44px] px-4 text-sm gap-2"><Trash2 className="w-4 h-4" aria-hidden="true" /> Remove</button>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-[15px] text-[#5E6168]">{place.hint}</p>
                    <button type="button" onClick={() => setEditing({ slot: place.slot, fullName: '', jobTitle: '', signature: null })} className="btn-primary min-h-[44px] px-5 text-sm gap-2"><PenLine className="w-4 h-4" aria-hidden="true" /> Add signature</button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      <button type="button" disabled={!signers} onClick={() => setPreview('code-academy')} className="btn-secondary min-h-[44px] px-5 text-sm">See how a certificate looks</button>
      {sample && preview && <DocumentModal certificate={sample} onClose={() => setPreview(null)} sample={{ signers: signers || [], service: preview, onService: setPreview }} />}
    </section>
  );
};
