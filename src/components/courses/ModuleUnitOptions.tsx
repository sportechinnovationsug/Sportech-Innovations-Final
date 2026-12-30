import React from 'react';
import type { Course, Lesson } from '../../types';
import { moduleGroups, moduleTitle } from '../../utils/academicStructure';
import { formatUnitLabel } from '../../utils/unitPricing';

/** The choices of a drop-down list: "Module 1: Computer Literacy" with its sub-modules 1.1, 1.2 under it. */
export const ModuleUnitOptions: React.FC<{
  units: Lesson[];
  course: Pick<Course, 'modules' | 'year' | 'semester'> | null | undefined;
  /** Something to add after the name, such as the educator. */
  note?: (unit: Lesson) => string;
}> = ({ units, course, note }) => (
  <>
    {moduleGroups(units, course).map((group) => {
      const options = group.units.map(({ unit, number, globalIndex }) => (
        <option key={unit.id} value={unit.id}>
          {[formatUnitLabel(globalIndex, unit.title, number), note?.(unit)].filter(Boolean).join(' ')}
        </option>
      ));
      const title = moduleTitle(group, course);
      return title ? (
        <optgroup key={group.module?.id || 'other'} label={title}>
          {options}
        </optgroup>
      ) : (
        <React.Fragment key={group.module?.id || 'other'}>{options}</React.Fragment>
      );
    })}
  </>
);
