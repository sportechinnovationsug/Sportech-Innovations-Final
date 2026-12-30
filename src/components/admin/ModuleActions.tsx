import React from 'react';
import { ArrowDown, ArrowUp, Edit3, Plus, Trash2 } from 'lucide-react';
import type { ModuleUnitGroup } from '../../utils/academicStructure';

const icon = 'inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-700 disabled:opacity-35 disabled:hover:border-slate-200 disabled:hover:text-slate-600';

/** Two arrows that move something a place up or down. */
export const MoveButtons: React.FC<{ name: string; first: boolean; last: boolean; busy?: boolean; onMove: (by: -1 | 1) => void }> = ({ name, first, last, busy = false, onMove }) => (
  <>
    <button type="button" className={icon} disabled={first || busy} onClick={() => onMove(-1)} aria-label={`Move ${name} up`} title="Move up">
      <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
    <button type="button" className={icon} disabled={last || busy} onClick={() => onMove(1)} aria-label={`Move ${name} down`} title="Move down">
      <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
    </button>
  </>
);

/** What an administrator can do with a module. */
export const ModuleActions: React.FC<{
  group: ModuleUnitGroup;
  first: boolean;
  last: boolean;
  busy?: boolean;
  onAddUnit: () => void;
  onEdit: () => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
}> = ({ group, first, last, busy = false, onAddUnit, onEdit, onMove, onDelete }) => {
  const name = `module ${group.module?.title || ''}`;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {!(group.direct && group.units.length) && <button type="button" onClick={onAddUnit} className="inline-flex h-8 w-full sm:w-auto justify-center items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-[12px] font-semibold text-blue-700 hover:bg-blue-100">
        <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {group.direct ? 'Add topics' : 'Add sub-module'}
      </button>}
      <MoveButtons name={name} first={first} last={last} busy={busy} onMove={onMove} />
      <button type="button" className={icon} onClick={onEdit} aria-label={`Edit ${name}`} title="Edit name, year and semester">
        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <button type="button" className={`${icon} hover:!border-red-300 hover:!text-red-700`} onClick={onDelete} disabled={busy} aria-label={`Delete ${name}`} title="Delete module">
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};
