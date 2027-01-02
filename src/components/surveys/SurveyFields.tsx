import React, { useId } from 'react';
import { Star } from 'lucide-react';
import type { SurveyAnswers, SurveyQuestion, SurveyValue } from '../../utils/surveys';

const pick = 'flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border px-4 py-2.5 text-[15px] leading-snug text-black transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#245BFF]';
const look = (on: boolean) => (on ? 'border-[#245BFF] bg-[#EEF2FF] font-semibold' : 'border-[#C9CAC4] bg-white hover:border-[#8A8D93]');

/** The questions of a survey. The same fields are used in the application, on the link page, and on leaving. */
export const SurveyFields: React.FC<{ questions: SurveyQuestion[]; answers: SurveyAnswers; onChange: (answers: SurveyAnswers) => void }> = ({ questions, answers, onChange }) => {
  const base = useId();
  const set = (id: string, value: SurveyValue | undefined) => {
    const next = { ...answers };
    if (value === undefined) delete next[id];
    else next[id] = value;
    onChange(next);
  };
  return (
    <div className="space-y-7">
      {questions.map((q) => {
        const value = answers[q.id];
        const name = `${base}-${q.id}`;
        const title = <>{q.text}{q.must && <span className="font-normal text-[#5E6168]"> (please answer)</span>}</>;
        if (q.kind === 'text') return (
          <div key={q.id}>
            <label htmlFor={name} className="block text-[16px] font-bold leading-snug text-black">{title}</label>
            <textarea id={name} rows={3} maxLength={1000} value={typeof value === 'string' ? value : ''} onChange={(e) => set(q.id, e.target.value || undefined)} className="mt-2.5 block w-full rounded-[12px] border border-[#C9CAC4] bg-white px-3.5 py-3 text-[16px] leading-relaxed text-black focus:border-[#245BFF] focus:outline-none focus:ring-[3px] focus:ring-[#245BFF]/20" />
          </div>
        );
        const radio = (v: number | boolean) => <input type="radio" name={name} checked={value === v} onChange={() => set(q.id, v)} className="sr-only" />;
        return (
          <fieldset key={q.id}>
            <legend className="text-[16px] font-bold leading-snug text-black">{title}</legend>
            {q.kind === 'stars' && (
              <div className="mt-2 flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="cursor-pointer rounded-[10px] p-1.5 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-[#245BFF]">
                    {radio(n)}<span className="sr-only">{n} {n === 1 ? 'star' : 'stars'}</span>
                    <Star className={`h-9 w-9 ${typeof value === 'number' && n <= value ? 'fill-[#245BFF] text-[#245BFF]' : 'text-[#8A8D93]'}`} strokeWidth={1.75} aria-hidden="true" />
                  </label>
                ))}
              </div>
            )}
            {q.kind === 'score' && (
              <>
                <div className="mt-2.5 grid grid-cols-6 gap-1.5 sm:grid-cols-11">
                  {Array.from({ length: 11 }, (_, n) => <label key={n} className={`flex h-12 cursor-pointer items-center justify-center rounded-[10px] border text-[16px] has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#245BFF] ${value === n ? 'border-[#245BFF] bg-[#245BFF] font-bold text-white' : 'border-[#C9CAC4] bg-white text-black hover:border-[#8A8D93]'}`}>{radio(n)}{n}</label>)}
                </div>
                <p className="mt-1.5 flex justify-between text-[13px] text-[#5E6168]"><span>0: not at all</span><span>10: very likely</span></p>
              </>
            )}
            {q.kind === 'yesno' && <div className="mt-2.5 grid grid-cols-2 gap-2">{[true, false].map((v) => <label key={String(v)} className={`${pick} justify-center ${look(value === v)}`}>{radio(v)}{v ? 'Yes' : 'No'}</label>)}</div>}
            {q.kind === 'choice' && <div className="mt-2.5 grid gap-2 sm:grid-cols-2">{q.options?.map((o, i) => <label key={o} className={`${pick} ${look(value === i)}`}>{radio(i)}{o}</label>)}</div>}
            {q.kind === 'choices' && (
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                {q.options?.map((o, i) => {
                  const chosen = Array.isArray(value) ? value : [];
                  const on = chosen.includes(i);
                  return <label key={o} className={`${pick} ${look(on)}`}><input type="checkbox" checked={on} onChange={() => { const next = on ? chosen.filter((x) => x !== i) : [...chosen, i]; set(q.id, next.length ? next : undefined); }} className="h-5 w-5 shrink-0 accent-[#245BFF]" />{o}</label>;
                })}
              </div>
            )}
          </fieldset>
        );
      })}
    </div>
  );
};
