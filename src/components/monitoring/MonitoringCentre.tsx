import React, { useCallback, useEffect, useState } from 'react';
import { Activity, BarChart3, Bug, ClipboardList, LifeBuoy, MessageSquareText, RefreshCw, ShieldAlert, Users } from 'lucide-react';
import { monitoringService } from '../../services/monitoringService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { MONITORING_NAME, type MonitorToday, type SiteCheck } from '../../utils/monitoring';
import { AppUseSection } from './AppUseSection';
import { ErrorsSection } from './ErrorsSection';
import { HelpDeskSection } from './HelpDeskSection';
import { PeopleSection } from './PeopleSection';
import { ReportsSection } from './ReportsSection';
import { SecuritySection } from './SecuritySection';
import { SurveysSection } from './SurveysSection';
import { TodaySection } from './TodaySection';
import { Loading, plainButton, Problem, quiet, when } from './monitoringUi';

const SECTIONS = [{ id: 'today', label: 'Today', icon: Activity }, { id: 'help', label: 'Help desk', icon: LifeBuoy }, { id: 'people', label: 'People', icon: Users }, { id: 'use', label: 'App use', icon: BarChart3 }, { id: 'surveys', label: 'Surveys', icon: MessageSquareText }, { id: 'security', label: 'Security', icon: ShieldAlert }, { id: 'errors', label: 'Errors', icon: Bug }, { id: 'reports', label: 'Reports', icon: ClipboardList }] as const;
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
  const waiting: Partial<Record<Section, number>> = { errors: today?.errors.open, help: today?.messages.waiting, security: today?.security?.open };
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
      <nav aria-label="Monitoring sections" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-1 sm:border-b sm:border-[#E3E5EA]">
        {SECTIONS.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" aria-current={section === id ? 'page' : undefined} onClick={() => open(id)} className={`inline-flex min-h-12 items-center gap-2 px-3 text-sm font-semibold cursor-pointer focus-visible:outline-2 focus-visible:outline-[#245BFF] max-sm:rounded-xl max-sm:border sm:-mb-px sm:border-b-[3px] sm:px-4 ${section === id ? 'border-[#245BFF] text-[#1A46D6] max-sm:bg-[#E9EFFF]' : 'text-[#4A4B50] hover:text-black max-sm:border-[#E3E5EA] max-sm:bg-white sm:border-transparent'}`}>
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{label}{waiting[id] ? <span className="tabular-nums">({waiting[id]})</span> : null}
          </button>
        ))}
      </nav>
      {section === 'today' && (
        <>
          {problem && <Problem text={problem} onRetry={look} />}
          {today ? <TodaySection today={today} site={site} onOpen={open} /> : !problem && <Loading what="today" />}
        </>
      )}
      {section === 'help' && <HelpDeskSection refreshKey={`${refreshKey}-${today?.messages.waiting ?? 0}`} onChanged={look} />}
      {section === 'people' && <PeopleSection refreshKey={refreshKey} onSurveys={() => open('surveys')} />}
      {section === 'use' && <AppUseSection refreshKey={refreshKey} />}
      {section === 'surveys' && <SurveysSection refreshKey={refreshKey} />}
      {section === 'security' && <SecuritySection refreshKey={refreshKey} onChanged={look} />}
      {section === 'errors' && <ErrorsSection refreshKey={refreshKey} onChanged={look} />}
      {section === 'reports' && <ReportsSection refreshKey={refreshKey} site={site} />}
    </div>
  );
};
