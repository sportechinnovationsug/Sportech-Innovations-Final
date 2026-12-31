import React, { useCallback, useEffect, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import { ArrowRight, CalendarDays, ClipboardList, Dumbbell, Languages, Search } from 'lucide-react';
import { EXERCISE_EQUIPMENT, EXERCISE_LEVELS } from '../../services/fitness/fitnessExercisesService';
import {
  NO_CARD_FILTER, filterCards, fitnessListService, isFiltering, priceText, type CardFilter, type ProgrammeCard,
} from '../../services/fitness/fitnessListService';
import { PROGRAMME_AUDIENCES, PROGRAMME_GOALS } from '../../services/fitness/fitnessProgrammesService';
import { SESSION_LANGUAGES, languageText, type SessionLanguage } from '../../services/fitness/fitnessLanguages';
import { cardInteractiveWithin, cardStretchedButton, cardSurface } from '../common/cardStyles';
import { fieldIconLeft, fieldInput, fieldSelect, fieldWrap } from '../common/formStyles';
import { LanguageFilter } from './LanguageFilter';
import { exercisePicture } from './FitnessVideo';

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const plainButton = 'inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[12px] border border-[#245BFF] bg-white px-5 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]';

/** Sportech Fitness, piece F7: the programmes that are approved and shown, with search and filters. */
export const FitnessProgrammeList: React.FC<{ onOpen: (id: string) => void }> = ({ onOpen }) => {
  const [all, setAll] = useState<ProgrammeCard[] | null>(null);
  const [failed, setFailed] = useState('');
  const [filter, setFilter] = useState<CardFilter>(NO_CARD_FILTER);

  const load = useCallback(async () => {
    setFailed('');
    try {
      setAll(await fitnessListService.list());
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'The programmes could not be loaded.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (failed) {
    return <div role="alert" className={`${cardSurface} mt-4 p-6 text-center text-[15px]`}><p>{failed}</p><button type="button" onClick={() => void load()} className={`${plainButton} mt-4`}>Try again</button></div>;
  }
  if (!all) return <div role="status" aria-label="Loading programmes" className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className={`${cardSurface} h-72 animate-pulse`} />)}</div>;
  if (all.length === 0) {
    return (
      <div className={`${cardSurface} mt-4 p-8 text-center`}>
        <ClipboardList className="mx-auto h-9 w-9 text-[#245BFF]" aria-hidden="true" />
        <h3 className="mt-3 text-[17px] font-bold">Our first programmes are on their way</h3>
        <p className="mt-1 text-[14px] text-[#5E6168]">They will appear here as soon as our trainers have checked them.</p>
      </div>
    );
  }

  const shown = filterCards(all, filter);
  const pick = (key: keyof CardFilter, label: string, options: Record<string, string>) => (
    <select aria-label={label} value={filter[key]} onChange={(e) => setFilter({ ...filter, [key]: e.target.value })} className={fieldSelect()}>
      <option value="">{label}: all</option>
      {Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
    </select>
  );

  return (
    <div className="mt-4 space-y-4">
      <div className="space-y-2.5">
        <LanguageFilter value={filter.language} onChange={(language) => setFilter({ ...filter, language })} />
        <div className={fieldWrap}>
          <Search className={fieldIconLeft} aria-hidden="true" />
          <input type="search" aria-label="Search programmes" placeholder="Search programmes" value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value })} className={fieldInput({ iconLeft: true })} />
        </div>
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {pick('level', 'Level', EXERCISE_LEVELS)}
          {pick('goal', 'Goal', PROGRAMME_GOALS)}
          {pick('audience', 'For whom', { athletes: PROGRAMME_AUDIENCES.athletes, teams: PROGRAMME_AUDIENCES.teams })}
          {pick('equipment', 'I have', { none: 'No equipment', simple: 'Simple equipment', field: 'A sports field' })}
        </div>
        <p role="status" className="text-[14px] text-[#5E6168]">{isFiltering(filter) ? `${shown.length} of ${count(all.length, 'programme')}` : count(all.length, 'programme')}</p>
      </div>

      {shown.length === 0 ? (
        <div className={`${cardSurface} p-8 text-center`}>
          <p className="text-[15px]">{filter.language && !all.some((p) => p.language === filter.language) ? `There are no programmes in ${SESSION_LANGUAGES[filter.language as SessionLanguage]} yet.` : 'No programme fits. Try fewer filters.'}</p>
          <button type="button" onClick={() => setFilter(NO_CARD_FILTER)} className={`${plainButton} mt-4`}>Show all programmes</button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((p) => {
            const picture = exercisePicture(p.picture, p.youtubeId);
            return (
              <li key={p.id} className={`${cardSurface} ${cardInteractiveWithin()} flex flex-col overflow-hidden`}>
                <div className="relative aspect-video bg-[#EEF2FF]">
                  {picture ? <img src={picture} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center text-[#245BFF]"><ClipboardList className="h-10 w-10" aria-hidden="true" /></span>}
                  <span className="absolute left-3 top-3 rounded-full bg-black px-3 py-1 text-[12px] font-bold text-white">{EXERCISE_LEVELS[p.level]}</span>
                  <span className={`absolute right-3 top-3 rounded-full px-3 py-1 text-[12px] font-bold ${p.mine || p.priceUgx === 0 ? 'bg-[#0B7A3B] text-white' : 'bg-white text-black'}`}>{priceText(p)}</span>
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
                  <p className="text-[13px] font-semibold text-[#245BFF]">{PROGRAMME_GOALS[p.goal]}</p>
                  <h3 className="break-words text-[18px] font-bold leading-snug"><button type="button" data-card-target onClick={() => onOpen(p.id)} className={cardStretchedButton}>{p.name}</button></h3>
                  <ReadMore className="flex-1 whitespace-pre-line break-words text-[14px] leading-relaxed text-[#5E6168]">{p.summary}</ReadMore>
                  <ul className="mt-1 space-y-1 border-t border-[#EDEDE8] pt-3 text-[14px]">
                    <li className="flex items-center gap-2"><Languages className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" />{languageText(p.language)}</li>
                    <li className="flex items-center gap-2"><CalendarDays className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" />{count(p.weeks, 'week')}, {count(p.trainingDays, 'training day')}</li>
                    <li className="flex items-center gap-2"><Dumbbell className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" />{EXERCISE_EQUIPMENT[p.equipment]}{p.audience === 'everyone' ? '' : ` · ${PROGRAMME_AUDIENCES[p.audience]}`}</li>
                  </ul>
                  <p className="mt-1 flex items-center gap-1.5 text-[14px] font-bold text-[#245BFF]" aria-hidden="true">See the programme<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};
