import React from 'react';
import type { ModuleUnitGroup } from '../../utils/academicStructure';

/** "Module 2: Computer Networking" above its sub-modules. A module with topics only shows its name in the row below. A course without modules shows no heading. */
export const ModuleHeading: React.FC<{ group: ModuleUnitGroup; hasModules: boolean; small?: boolean; note?: string; children?: React.ReactNode }> = ({ group, hasModules, small = false, note = '', children }) => {
  if (!hasModules) return null;
  const count = group.units.length;
  const topics = group.units[0]?.unit.topics?.length || 0;
  const inside = group.direct
    ? topics ? `${topics} ${topics === 1 ? 'topic' : 'topics'}` : ''
    : `${count} ${group.module ? 'sub-' : ''}module${count === 1 ? '' : 's'}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
      <div className="min-w-0">
        <p className={`font-bold text-black break-words ${small ? 'text-[13px]' : 'text-[15px]'}`}>
          {group.module ? `Module ${group.number}${group.direct && count ? '' : `: ${group.module.title}`}` : 'Not in a module'}
        </p>
        {!small && (
          <p className="text-[12px] text-[#5E6168]">
            {[group.module?.code, inside, note].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>
      {children}
    </div>
  );
};
