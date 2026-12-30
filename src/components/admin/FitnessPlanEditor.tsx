import React, { useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, Copy, Plus, Trash2 } from 'lucide-react';
import type { FitnessExercise } from '../../services/fitness/fitnessExercisesService';
import {
  ITEM_RANGE, PROGRAMME_LIMITS, copyDay, copyWeek, insertAfter, moveItem, newDay, newItem, newWeek,
  type PlanDay, type PlanItem, type PlanWeek,
} from '../../services/fitness/fitnessProgrammesService';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { adminEdit, adminIcon, adminIconRed, adminPanel, fieldInput, fieldLabel, fieldSelect } from './fitnessAdminUi';
import type { SessionLanguage } from '../../services/fitness/fitnessLanguages';
import { FitnessExercisePicker } from './FitnessExercisePicker';


const NumberField: React.FC<{ label: string; name: string; value: number; range: readonly [number, number]; onChange: (n: number) => void }> = ({ label, name, value, range, onChange }) => (
  <label className="block min-w-0">
    <span className={fieldLabel}>{label}</span>
    <input type="number" inputMode="numeric" aria-label={`${label}: ${name}`} min={range[0]} max={range[1]} step={1} value={Number.isNaN(value) ? '' : value} onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))} className={fieldInput({ invalid: !Number.isInteger(value) || value < range[0] || value > range[1], extra: '!px-2.5' })} />
  </label>
);

/** The weeks, days and exercises of one programme. */
export const FitnessPlanEditor: React.FC<{ plan: PlanWeek[]; exercises: FitnessExercise[]; language: SessionLanguage; onChange: (plan: PlanWeek[]) => void }> = ({ plan, exercises, language, onChange }) => {
  const [openDay, setOpenDay] = useState(plan[0]?.days[0]?.id || '');
  const [picking, setPicking] = useState<{ week: number; day: number } | null>(null);
  const [ask, setAsk] = useState<{ week: number; day?: number } | null>(null);
  const byId = new Map(exercises.map((e) => [e.id, e]));

  const setDays = (w: number, days: PlanDay[]) => onChange(plan.map((x, i) => (i === w ? { ...x, days } : x)));
  const setDay = (w: number, d: number, part: Partial<PlanDay>) => setDays(w, plan[w].days.map((x, i) => (i === d ? { ...x, ...part } : x)));
  const setItem = (w: number, d: number, id: string, part: Partial<PlanItem>) => setDay(w, d, { items: plan[w].days[d].items.map((x) => (x.id === id ? { ...x, ...part } : x)) });
  const removeNow = (at: { week: number; day?: number }) => (at.day === undefined ? onChange(plan.filter((_, i) => i !== at.week)) : setDays(at.week, plan[at.week].days.filter((_, i) => i !== at.day)));
  const remove = (at: { week: number; day?: number }) => {
    const days = at.day === undefined ? plan[at.week].days : [plan[at.week].days[at.day]];
    if (days.some((d) => d.items.length)) setAsk(at);
    else removeNow(at);
  };

  return (
    <div className="space-y-3">
      {plan.map((week, w) => (
        <section key={week.id} aria-label={`Week ${w + 1}`} className={adminPanel}>
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-900">Week {w + 1}</h4>
            <div className="flex gap-2">
              <button type="button" disabled={plan.length >= PROGRAMME_LIMITS.weeks} onClick={() => onChange(insertAfter(plan, w, copyWeek(week)))} className={adminEdit}><Copy className="h-4 w-4" aria-hidden="true" />Copy week</button>
              <button type="button" onClick={() => remove({ week: w })} aria-label={`Delete week ${w + 1}`} className={adminIconRed}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </div>

          <ol className="space-y-2.5">
            {week.days.map((day, d) => {
              const open = openDay === day.id;
              const label = `Week ${w + 1}, day ${d + 1}`;
              return (
                <li key={day.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <button type="button" onClick={() => setOpenDay(open ? '' : day.id)} aria-expanded={open} className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left">
                    <span className="min-w-0"><span className="block break-words text-xs font-bold text-slate-900">Day {d + 1}{day.title.trim() ? `: ${day.title}` : ''}</span><span className="block text-xs text-slate-500">{day.rest ? 'Rest day' : `${day.items.length} ${day.items.length === 1 ? 'exercise' : 'exercises'}`}</span></span>
                    <ChevronDown className={`h-5 w-5 shrink-0 text-blue-600 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                  {open && (
                    <div className="space-y-4 border-t border-slate-200 p-3 sm:p-4">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor={`day-t-${day.id}`} className={fieldLabel}>Name of the day (optional)</label>
                          <input id={`day-t-${day.id}`} value={day.title} maxLength={PROGRAMME_LIMITS.dayTitle} placeholder={day.rest ? 'For example: Easy walk' : 'For example: Legs'} onChange={(e) => setDay(w, d, { title: e.target.value })} className={fieldInput()} />
                        </div>
                        <div>
                          <label htmlFor={`day-r-${day.id}`} className={fieldLabel}>Kind of day</label>
                          <select id={`day-r-${day.id}`} value={day.rest ? 'rest' : 'training'} disabled={!day.rest && day.items.length > 0} onChange={(e) => setDay(w, d, { rest: e.target.value === 'rest' })} className={fieldSelect()}><option value="training">Training day</option><option value="rest">Rest day</option></select>
                          {!day.rest && day.items.length > 0 && <p className="mt-1.5 text-[11px] text-slate-500">To make this a rest day, take out the exercises first.</p>}
                        </div>
                      </div>

                      {!day.rest && (
                        <>
                          <ol className="space-y-2.5">
                            {day.items.map((item, i) => {
                              const name = byId.get(item.exercise)?.name || 'Deleted exercise';
                              return (
                                <li key={item.id} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                                  <p className="break-words text-xs font-semibold text-slate-900">{i + 1}. {name}{byId.get(item.exercise)?.isShown ? '' : ' (hidden)'}</p>
                                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                                    <NumberField label="Sets" name={name} value={item.sets} range={ITEM_RANGE.sets} onChange={(sets) => setItem(w, d, item.id, { sets })} />
                                    <label className="block min-w-0"><span className={fieldLabel}>Count in</span><select aria-label={`Count in: ${name}`} value={item.kind} onChange={(e) => setItem(w, d, item.id, e.target.value === 'seconds' ? { kind: 'seconds', amount: 30 } : { kind: 'reps', amount: 10 })} className={fieldSelect()}><option value="reps">Repetitions</option><option value="seconds">Seconds</option></select></label>
                                    <NumberField label={item.kind === 'reps' ? 'Repetitions' : 'Seconds'} name={name} value={item.amount} range={ITEM_RANGE[item.kind]} onChange={(amount) => setItem(w, d, item.id, { amount })} />
                                    <NumberField label="Rest (seconds)" name={name} value={item.pause} range={ITEM_RANGE.pause} onChange={(pause) => setItem(w, d, item.id, { pause })} />
                                  </div>
                                  <div className="flex justify-end gap-2">
                                    <button type="button" disabled={i === 0} onClick={() => setDay(w, d, { items: moveItem(day.items, i, -1) })} aria-label={`Move ${name} up`} className={adminIcon}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                                    <button type="button" disabled={i === day.items.length - 1} onClick={() => setDay(w, d, { items: moveItem(day.items, i, 1) })} aria-label={`Move ${name} down`} className={adminIcon}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                                    <button type="button" onClick={() => setDay(w, d, { items: day.items.filter((x) => x.id !== item.id) })} aria-label={`Take out ${name}`} className={adminIconRed}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                                  </div>
                                </li>
                              );
                            })}
                          </ol>
                          <button type="button" disabled={day.items.length >= PROGRAMME_LIMITS.items} onClick={() => setPicking({ week: w, day: d })} className={`${adminEdit} w-full`}><Plus className="h-4 w-4" aria-hidden="true" />Add exercises</button>
                        </>
                      )}

                      <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 pt-3">
                        <button type="button" disabled={week.days.length >= PROGRAMME_LIMITS.days} onClick={() => { const copy = copyDay(day); setDays(w, insertAfter(week.days, d, copy)); setOpenDay(copy.id); }} className={adminEdit}><Copy className="h-4 w-4" aria-hidden="true" />Copy day</button>
                        <div className="flex gap-2">
                          <button type="button" disabled={d === 0} onClick={() => setDays(w, moveItem(week.days, d, -1))} aria-label={`Move ${label} up`} className={adminIcon}><ArrowUp className="h-4 w-4" aria-hidden="true" /></button>
                          <button type="button" disabled={d === week.days.length - 1} onClick={() => setDays(w, moveItem(week.days, d, 1))} aria-label={`Move ${label} down`} className={adminIcon}><ArrowDown className="h-4 w-4" aria-hidden="true" /></button>
                          <button type="button" onClick={() => remove({ week: w, day: d })} aria-label={`Delete ${label}`} className={adminIconRed}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
                        </div>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
          <button type="button" disabled={week.days.length >= PROGRAMME_LIMITS.days} onClick={() => { const day = newDay(); setDays(w, [...week.days, day]); setOpenDay(day.id); }} className={`${adminEdit} w-full sm:w-auto`}><Plus className="h-4 w-4" aria-hidden="true" />Add a day</button>
        </section>
      ))}
      <button type="button" disabled={plan.length >= PROGRAMME_LIMITS.weeks} onClick={() => { const week = newWeek(); onChange([...plan, week]); setOpenDay(week.days[0].id); }} className={`${adminEdit} w-full`}><Plus className="h-4 w-4" aria-hidden="true" />Add a week</button>

      {picking && (
        <FitnessExercisePicker
          title={`Week ${picking.week + 1}, day ${picking.day + 1}`}
          exercises={exercises}
          language={language}
          room={PROGRAMME_LIMITS.items - plan[picking.week].days[picking.day].items.length}
          onAdd={(ids) => {
            setDay(picking.week, picking.day, { items: [...plan[picking.week].days[picking.day].items, ...ids.map(newItem)] });
            setPicking(null);
          }}
          onClose={() => setPicking(null)}
        />
      )}
      <ConfirmDialogModal
        isOpen={ask !== null}
        serviceName="Sportech Fitness"
        title={ask?.day === undefined ? 'Delete this week?' : 'Delete this day?'}
        message={`Week ${(ask?.week ?? 0) + 1}${ask?.day === undefined ? ' and all its days are' : `, day ${ask.day + 1} is`} taken out of the programme. Your exercises stay in the library.`}
        confirmLabel="Delete"
        onConfirm={() => { if (ask) removeNow(ask); setAsk(null); }}
        onClose={() => setAsk(null)}
      />
    </div>
  );
};
