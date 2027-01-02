import React, { useState } from 'react';
import type { SiteCheck } from '../../utils/monitoring';
import { DiaryPart } from './DiaryPart';
import { LaunchPart } from './LaunchPart';
import { MonthReportPart } from './MonthReportPart';
import { Choice } from './monitoringUi';

const PARTS = [{ id: 'month', label: 'Month report' }, { id: 'diary', label: 'Diary' }, { id: 'launch', label: 'Launch checklist' }] as const;

/** Reports to download, what happened and what was changed, and what must be ready before the launch. */
export const ReportsSection: React.FC<{ refreshKey: number; site: SiteCheck | null }> = ({ refreshKey, site }) => {
  const [part, setPart] = useState<(typeof PARTS)[number]['id']>('month');
  return (
    <div className="space-y-5">
      <Choice label="Part of the reports" options={PARTS} value={part} onChange={setPart} />
      {part === 'month' && <MonthReportPart refreshKey={refreshKey} />}
      {part === 'diary' && <DiaryPart refreshKey={refreshKey} />}
      {part === 'launch' && <LaunchPart refreshKey={refreshKey} site={site} />}
    </div>
  );
};
