import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Timer } from 'lucide-react';
import { fitnessTestsService, type FitnessTest } from '../../services/fitness/fitnessTestsService';
import { resultText, testProgress, type TestResult } from '../../services/fitness/testResults';
import { cardSurface } from '../common/cardStyles';
import { TestProgressLine } from './TestProgressLine';
import { T, useFitnessLanguage } from './FitnessLanguage';

/** In My fitness (piece F12): the own results of the fitness tests. Loads on its own, so the rest of the page never waits for it. */
export const MyTests: React.FC<{ onOpen: (test: string) => void; onTests: () => void }> = ({ onOpen, onTests }) => {
  const { say } = useFitnessLanguage();
  const [data, setData] = useState<{ results: TestResult[]; tests: FitnessTest[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async () => {
    setFailed(false);
    try {
      const [results, tests] = await Promise.all([fitnessTestsService.results(), fitnessTestsService.list()]);
      setData({ results, tests });
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const names = new Map(data?.tests.map((t) => [t.id, t.name]));
  const mine = testProgress(data?.results ?? []);
  const plain = 'inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-[12px] border border-[#245BFF] bg-white px-5 text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF]';
  return (
    <section aria-label={say('My tests')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[20px] font-extrabold"><T k="My tests" /></h3>
        {mine.length > 0 && <button type="button" onClick={onTests} className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-[14px] font-bold text-[#245BFF] hover:underline"><T k="All fitness tests" /><ArrowRight className="h-4 w-4" aria-hidden="true" /></button>}
      </div>
      {failed ? (
        <div role="alert" className={`${cardSurface} mt-3 flex flex-wrap items-center justify-between gap-3 p-4 text-[14px]`}><p><T k="Your results could not be loaded." /></p><button type="button" onClick={() => void load()} className={plain}><T k="Try again" /></button></div>
      ) : !data ? <div role="status" aria-label={say('Loading')} className={`${cardSurface} mt-3 h-24 animate-pulse`} />
      : mine.length === 0 ? (
        <div className={`${cardSurface} mt-3 p-5 sm:flex sm:items-center sm:justify-between sm:gap-6`}>
          <p className="flex items-start gap-3 text-[15px]"><Timer className="mt-0.5 h-6 w-6 shrink-0 text-[#245BFF]" aria-hidden="true" /><span><T k="Do a short test today and again in four weeks, and see how you change." /></span></p>
          <button type="button" onClick={onTests} className={`${plain} mt-4 w-full sm:mt-0 sm:w-auto`}><T k="See the fitness tests" /></button>
        </div>
      ) : (
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {mine.map((p) => {
            const shown = p.testId !== null && names.has(p.testId);
            const name = (p.testId && names.get(p.testId)) || p.name;
            return (
              <li key={p.key} className={`${cardSurface} flex flex-col gap-3 p-5`}>
                <h4 className="break-words text-[17px] font-bold">{name}</h4>
                <dl className="grid grid-cols-3 gap-2">
                  {([['First', p.first], ['Best', p.best], ['Latest', p.latest]] as const).map(([k, r]) => <div key={k}><dt className="text-[13px] text-[#5E6168]"><T k={k} /></dt><dd className="break-words text-[16px] font-extrabold leading-tight"><T of={(s) => resultText(r.measure, r.value, s)} /></dd></div>)}
                </dl>
                <TestProgressLine results={p.results} />
                <div className="mt-auto">{shown
                  ? <button type="button" onClick={() => onOpen(p.testId!)} aria-label={say('Test again: {name}', { name })} className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-[14px] font-bold text-[#245BFF] hover:underline"><T k="Test again" /><ArrowRight className="h-4 w-4" aria-hidden="true" /></button>
                  : <p className="text-[14px] text-[#5E6168]"><T k="This test is not available now." /></p>}</div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
