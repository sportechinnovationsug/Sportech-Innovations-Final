import React from 'react';
import { AlertOctagon, CheckCircle2, CircleHelp, Clock3, Hourglass } from 'lucide-react';
import { needsAttention, type MonitorToday, type SiteCheck, type Urgency } from '../../utils/monitoring';
import { panel, panelTitle, plainButton, quiet } from './monitoringUi';

const URGENCY: Record<Urgency, { word: string; icon: React.ElementType; look: string }> = {
  urgent: { word: 'Urgent', icon: AlertOctagon, look: 'text-red-700' },
  late: { word: 'Late', icon: Clock3, look: 'text-amber-800' },
  waiting: { word: 'Waiting', icon: Hourglass, look: 'text-[#4A4B50]' },
};

/** What works, what needs a person now, and who came and went today. */
export const TodaySection: React.FC<{ today: MonitorToday; site: SiteCheck | null; onOpen: (section: 'errors' | 'help' | 'people' | 'security') => void }> = ({ today, site, onOpen }) => {
  const list = needsAttention(today, site);
  const urgent = list.filter((a) => a.urgency === 'urgent').length;
  const parts: { name: string; ok: boolean | null; bad: string }[] = [
    { name: 'Website content', ok: site ? site.database : null, bad: 'Not loading' },
    { name: 'Sign-in', ok: site ? site.signIn : null, bad: 'Not working' },
    { name: 'Payments', ok: today.payments.failed + today.payments.stuck === 0, bad: 'Look now' },
    { name: 'Emails', ok: today.emails.failed + today.emails.stuck === 0, bad: 'Not going out' },
  ];
  return (
    <div className="space-y-5">
      <section aria-label="Is everything working" className={panel}>
        <h2 className="text-2xl font-bold text-black sm:text-3xl">
          {urgent > 0 ? `${urgent} ${urgent === 1 ? 'thing needs' : 'things need'} you now` : list.length > 0 ? 'Nothing urgent' : 'All is well'}
        </h2>
        <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
          {parts.map((p) => {
            const Icon = p.ok === null ? CircleHelp : p.ok ? CheckCircle2 : AlertOctagon;
            return (
              <li key={p.name} className="flex items-start gap-2.5">
                <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${p.ok === null ? 'text-[#5E6168]' : p.ok ? 'text-emerald-700' : 'text-red-700'}`} aria-hidden="true" />
                <span><span className="block text-sm font-semibold text-black">{p.name}</span><span className={quiet}>{p.ok === null ? 'Could not check' : p.ok ? 'Working' : p.bad}</span></span>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="mon-attention" className={panel}>
          <h2 id="mon-attention" className={panelTitle}>Needs attention</h2>
          {list.length === 0 ? <p className={`mt-3 ${quiet}`}>Nobody is waiting and no error is open.</p> : (
            <ul className="mt-2 divide-y divide-[#E3E5EA]">
              {list.map((a) => {
                const { word, icon: Icon, look } = URGENCY[a.urgency];
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5">
                    <span className={`inline-flex w-24 shrink-0 items-center gap-1.5 text-sm font-bold ${look}`}><Icon className="h-4 w-4 shrink-0" aria-hidden="true" />{word}</span>
                    <span className="min-w-0 flex-1 basis-56"><span className="block text-sm font-semibold text-black">{a.text}</span>{!a.open && <span className={quiet}>{a.where}</span>}</span>
                    {a.open && <button type="button" onClick={() => onOpen(a.open!)} className={plainButton}>{{ errors: 'Open errors', help: 'Open help desk', security: 'Open security' }[a.open]}</button>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="mon-people-today" className={panel}>
          <h2 id="mon-people-today" className={panelTitle}>People today</h2>
          <dl className="mt-3 divide-y divide-[#E3E5EA]">
            {([['Joined', today.people.joined], ['Left', today.people.left], ['Accounts in all', today.people.total]] as const).map(([name, n]) => (
              <div key={name} className="flex items-baseline justify-between gap-3 py-2.5"><dt className={quiet}>{name}</dt><dd className="font-heading text-2xl font-bold text-black">{n.toLocaleString('en-GB')}</dd></div>
            ))}
          </dl>
          <button type="button" onClick={() => onOpen('people')} className={`mt-3 w-full ${plainButton}`}>See days, months and years</button>
        </section>
      </div>
    </div>
  );
};
