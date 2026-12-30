import React from 'react';
import type { ModuleUnitGroup } from '../../utils/academicStructure';

/** "Module 2: Computer Networking" above its sub-modules. A course without modules shows no heading. */
export const ModuleHeading: React.FC<{ group: ModuleUnitGroup; hasModules: boolean; small?: boolean; children?: React.ReactNode }> = ({ group, hasModules, small = false, children }) => {
  if (!hasModules) return null;
  const count = group.units.length;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
      <div className="min-w-0">
        <p className={`font-bold text-black break-words ${small ? 'text-[13px]' : 'text-[15px]'}`}>
          {group.module ? `Module ${group.number}: ${group.module.title}` : 'Other units'}
        </p>
        {!small && (
          <p className="text-[12px] text-[#5E6168]">
            {[group.module?.code, `${count} ${group.module ? (count === 1 ? 'sub-module' : 'sub-modules') : count === 1 ? 'unit' : 'units'}`].filter(Boolean).join(' · ')}
          </p>
        )}
      </div>
      {children}
    </div>
  );
};
