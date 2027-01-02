import React, { useCallback, useEffect, useState } from 'react';
import { reportsService } from '../../services/reportsService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dayName, difference, groupsFor, monthName, monthsBack, reportCsv, reportValue, type MonthReport } from '../../utils/reports';
import { getSiteHostLabel } from '../../utils/siteOrigin';
import { field, Loading, mainButton, panel, panelTitle, plainButton, Problem, quiet } from './monitoringUi';

const save = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

/** One month in numbers, next to the month before, as a page, a PDF and a file for Excel. */
export const MonthReportPart: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [month, setMonth] = useState<string | null>(null);
  const [latest, setLatest] = useState('');
  const [report, setReport] = useState<MonthReport | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [fileProblem, setFileProblem] = useState('');
  const load = useCallback(() => {
    reportsService.month(month).then((r) => { setReport(r); setProblem(''); setLatest((old) => old || r.month); }).catch((err) => setProblem(getReadableErrorMessage(err, 'The report could not be loaded.')));
  }, [month]);
  useEffect(load, [load, refreshKey]);
  if (!report) return problem ? <Problem text={problem} onRetry={load} /> : <Loading what="the report" />;
  const name = `Sportech-report-${report.month.slice(0, 7)}`;
  const pdf = async () => {
    setBusy(true);
    setFileProblem('');
    try {
      const [{ documentPdf }, { monthReportPages }, { loadMeasure, loadCompanyLogo, loadTextures }] = await Promise.all([import('../../documents/pdf'), import('../../documents/monthReportLayout'), import('../../documents/assets')]);
      const [measure, logo, textures] = await Promise.all([loadMeasure(), loadCompanyLogo(), loadTextures('note')]);
      const pages = monthReportPages(report, { measure, logo, textures, madeOn: new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Kampala' }).format(new Date()), site: getSiteHostLabel() });
      save((await documentPdf(pages, { title: `Report for ${monthName(report.month)}`, subject: 'Monitoring Centre', number: name, author: 'Sportech Innovations' })).output('blob'), `${name}.pdf`);
    } catch (err) {
      setFileProblem(getReadableErrorMessage(err, 'The PDF could not be made. Please try again.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-5">
      {problem && <Problem text={problem} onRetry={load} />}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="min-w-0 flex-1 basis-52 text-sm font-semibold text-black sm:max-w-72">Month<select value={report.month} onChange={(e) => setMonth(e.target.value)} className={`mt-1.5 ${field}`}>{monthsBack(report.start, latest || report.month).map((m) => <option key={m} value={m}>{monthName(m)}</option>)}</select></label>
        <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={pdf} className={mainButton}>{busy ? 'Making the PDF…' : 'Download PDF'}</button><button type="button" onClick={() => save(new Blob([reportCsv(report)], { type: 'text/csv;charset=utf-8' }), `${name}.csv`)} className={plainButton}>Download for Excel</button></div>
      </div>
      {fileProblem && <p role="alert" className="text-sm font-semibold text-red-700">{fileProblem}</p>}
      <section aria-labelledby="mon-month" className={panel}>
        <h2 id="mon-month" className={panelTitle}>{monthName(report.month)}</h2>
        <p className={`max-w-[68ch] ${quiet}`}>{report.running ? `This month is not over. Numbers until ${dayName(report.until)}.` : report.before ? 'Next to the month before.' : 'The first month with numbers.'}{report.now.money === undefined ? ' Only the super admin sees the money.' : ''}</p>
        <div className="mt-5 grid gap-x-10 gap-y-7 lg:grid-cols-2">
          {groupsFor(report.now).map((g) => (
            <div key={g.title}>
              <h3 className="text-base font-bold text-black">{g.title}</h3>
              <dl className="mt-1.5">
                {g.lines.map((l) => (
                  <div key={l.id} className="flex items-baseline justify-between gap-4 border-t border-[#E9EAED] py-2.5">
                    <dt className="text-sm text-black">{l.label}</dt>
                    <dd className="shrink-0 text-right text-sm tabular-nums text-black"><strong className={report.now[l.id] === undefined ? 'font-normal text-[#5E6168]' : ''}>{reportValue(l.id, report.now[l.id])}</strong>{report.before && difference(l.id, report.now[l.id], report.before[l.id]) && <span className="block text-[13px] text-[#4A4B50]">{difference(l.id, report.now[l.id], report.before[l.id])}</span>}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
        {report.now.visitsSince && <p className={`mt-4 ${quiet}`}>Visits are counted since {dayName(report.now.visitsSince)}.</p>}
      </section>
      {report.diary.length > 0 && (
        <section aria-labelledby="mon-month-diary" className={panel}>
          <h2 id="mon-month-diary" className={panelTitle}>From the diary</h2>
          <ul className="mt-2 divide-y divide-[#E9EAED]">{report.diary.map((d, i) => <li key={i} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2.5 text-sm text-black"><span className="min-w-0 wrap-break-word"><strong>{d.kind === 'incident' ? 'Incident' : 'Change'}:</strong> {d.title}</span><span className="text-[#4A4B50]">{dayName(d.day)}{d.kind === 'incident' ? d.solvedOn ? ', solved' : ', not solved yet' : ''}</span></li>)}</ul>
        </section>
      )}
      <p className={quiet}>Test payments are not counted. Every Monday morning the super admin gets the most important numbers of the week by email.</p>
    </div>
  );
};
