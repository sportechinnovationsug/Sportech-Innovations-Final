import React, { useCallback, useEffect, useState } from 'react';
import { Activity, Bug, RefreshCw, Users } from 'lucide-react';
import { monitoringService } from '../../services/monitoringService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { MONITORING_NAME, type MonitorToday, type SiteCheck } from '../../utils/monitoring';
import { ErrorsSection } from './ErrorsSection';
import { PeopleSection } from './PeopleSection';
import { TodaySection } from './TodaySection';
import { Loading, plainButton, Problem, quiet, when } from './monitoringUi';

const SECTIONS = [{ id: 'today', label: 'Today', icon: Activity }, { id: 'people', label: 'People', icon: Users }, { id: 'errors', label: 'Errors', icon: Bug }] as const;
type Section = (typeof SECTIONS)[number]['id'];
const EVERY = 60_000;

/**
 * One page for the person who watches the application (owner's plan of 2 Jan 2027). It looks again every minute while the
 * page is in view. Each later step of the plan adds its own section here.
 */
export const MonitoringCentre: React.FC<{ switcher?: React.ReactNode }> = ({ switcher }) => {
  const [section, setSection] = useState<Section>('today');
  const [today, setToday] = useState<MonitorToday | null>(null);
  const [site, setSite] = useState<SiteCheck | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const look = useCallback(async () => {
    setBusy(true);
    const [numbers, check] = await Promise.allSettled([monitoringService.today(), monitoringService.site()]);
    if (numbers.status === 'fulfilled') { setToday(numbers.value); setProblem(''); } else setProblem(getReadableErrorMessage(numbers.reason, 'The numbers could not be loaded.'));
    setSite(check.status === 'fulfilled' ? check.value : null);
    setBusy(false);
  }, []);
  useEffect(() => {
    void look();
    const timer = setInterval(() => { if (!document.hidden) void look(); }, EVERY);
    return () => clearInterval(timer);
  }, [look]);
  const open = (id: Section) => { setSection(id); window.scrollTo({ top: 0 }); };
  const refresh = () => { setRefreshKey((n) => n + 1); void look(); };
  return (
    <div className="mx-auto max-w-[1280px] space-y-5 px-3 pb-24 pt-5 text-black sm:px-6 sm:pt-8 lg:px-8">
      {switcher}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-black sm:text-3xl">{MONITORING_NAME}</h1>
          <p className={`mt-1 ${quiet}`}>{today ? `Checked on ${when(today.at)}. It looks again every minute.` : 'How the application and its people are doing.'}</p>
        </div>
        <button type="button" onClick={refresh} disabled={busy} className={plainButton}><RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />Check now</button>
      </header>
      <nav aria-label="Monitoring sections" className="flex flex-wrap gap-1 border-b border-[#E3E5EA]">
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => open(id)} className={`-mb-px inline-flex min-h-12 items-center gap-2 border-b-[3px] px-3 text-sm font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-[#245BFF] sm:px-4 ${section === id ? 'border-[#245BFF] text-[#1A46D6]' : 'border-transparent text-[#4A4B50] hover:text-black'}`}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}{id === 'errors' && today && today.errors.open > 0 && <span className="tabular-nums">({today.errors.open})</span>}
          </button>
        ))}
      </nav>
      {section === 'today' && (
        <>
          {problem && <Problem text={problem} onRetry={look} />}
          {today ? <TodaySection today={today} site={site} onOpenErrors={() => open('errors')} onOpenPeople={() => open('people')} /> : !problem && <Loading what="today" />}
        </>
      )}
      {section === 'people' && <PeopleSection refreshKey={refreshKey} />}
      {section === 'errors' && <ErrorsSection refreshKey={refreshKey} onChanged={look} />}
    </div>
  );
};
