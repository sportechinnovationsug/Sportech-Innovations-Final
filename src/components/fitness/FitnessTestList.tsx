import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Dumbbell, Languages, Lock, Timer } from 'lucide-react';
import { EXERCISE_EQUIPMENT } from '../../services/fitness/fitnessExercisesService';
import { SESSION_LANGUAGES, languageText, type SessionLanguage } from '../../services/fitness/fitnessLanguages';
import { fitnessTestsService, type FitnessTest } from '../../services/fitness/fitnessTestsService';
import { resultText, testProgress, type TestProgress } from '../../services/fitness/testResults';
import { cardInteractiveWithin, cardStretchedButton, cardSurface } from '../common/cardStyles';
import { LanguageFilter } from './LanguageFilter';
import { exercisePicture } from './FitnessVideo';

/** Sportech Fitness, piece F12: all shown tests, with the own latest result. */
export const FitnessTestList: React.FC<{ onOpen: (id: string) => void }> = ({ onOpen }) => {
  const [tests, setTests] = useState<FitnessTest[] | null>(null);
  const [mine, setMine] = useState<Map<string | null, TestProgress>>(new Map());
  const [failed, setFailed] = useState('');
  const [language, setLanguage] = useState<SessionLanguage | ''>('');

  const load = useCallback(async () => {
    setFailed('');
    try {
      // The list also works without the own results.
      const [all, results] = await Promise.all([fitnessTestsService.list(), fitnessTestsService.results().catch(() => [])]);
      setMine(new Map(testProgress(results).map((p) => [p.testId, p])));
      setTests(all);
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'The fitness tests could not be loaded.');
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const before = document.title;
    document.title = 'Fitness tests | Sportech Fitness';
    return () => { document.title = before; };
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[26px] font-extrabold sm:text-[32px]">Fitness tests</h2>
        <p className="mt-1 max-w-2xl text-[15px] text-[#5E6168]">Do a test today and again in four weeks, and see how you change.</p>
        <p className="mt-1 flex items-center gap-1.5 text-[14px] text-[#5E6168]"><Lock className="h-4 w-4 shrink-0" aria-hidden="true" />Only you see your results.</p>
      </div>
      {failed ? (
        <section role="alert" className={`${cardSurface} p-8 text-center text-[15px]`}><p>{failed}</p><button type="button" onClick={() => void load()} className="btn-primary mt-4 min-h-[44px] px-5 text-[14px]">Try again</button></section>
      ) : !tests ? (
        <div role="status" aria-label="Loading fitness tests" className={`${cardSurface} h-72 animate-pulse`} />
      ) : tests.length === 0 ? (
        <section className={`${cardSurface} p-8 text-center`}>
          <Timer className="mx-auto h-9 w-9 text-[#245BFF]" aria-hidden="true" />
          <h3 className="mt-3 text-[17px] font-bold">Our first tests are on their way</h3>
          <p className="mt-1 text-[14px] text-[#5E6168]">They will appear here soon.</p>
        </section>
      ) : (
        <>
        <LanguageFilter value={language} onChange={setLanguage} />
        {language && !tests.some((t) => t.language === language) && <p role="status" className={`${cardSurface} p-8 text-center text-[15px]`}>There are no fitness tests in {SESSION_LANGUAGES[language]} yet.</p>}
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tests.filter((t) => !language || t.language === language).map((t) => {
            const latest = mine.get(t.id)?.latest;
            return (
              <li key={t.id} className={`${cardSurface} ${cardInteractiveWithin()} flex flex-col overflow-hidden`}>
                <div className="relative aspect-video bg-[#EEF2FF]"><img src={exercisePicture(null, t.youtubeId)} alt="" loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" /></div>
                <div className="flex flex-1 flex-col gap-2 p-4 sm:p-5">
                  <h3 className="break-words text-[18px] font-bold leading-snug"><button type="button" data-card-target onClick={() => onOpen(t.id)} className={cardStretchedButton}>{t.name}</button></h3>
                  <p className="flex items-center gap-2 text-[14px]"><Languages className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" />{languageText(t.language)}</p>
                  <p className="flex flex-1 items-start gap-2 text-[14px]"><Dumbbell className="mt-0.5 h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" /><span className="min-w-0 break-words">{EXERCISE_EQUIPMENT[t.equipment]}{t.equipmentNote ? `: ${t.equipmentNote}` : ''}</span></p>
                  <div className="flex items-end justify-between gap-3 border-t border-[#EDEDE8] pt-3">
                    <p className="text-[13px] text-[#5E6168]">Your last result<span className="block text-[16px] font-bold text-black">{latest ? resultText(latest.measure, latest.value) : 'None yet'}</span></p>
                    <p className="flex items-center gap-1.5 text-[14px] font-bold text-[#245BFF]" aria-hidden="true">{latest ? 'Test again' : 'Do the test'}<ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" /></p>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
        </>
      )}
    </div>
  );
};
