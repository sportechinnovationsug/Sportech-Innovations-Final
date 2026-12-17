import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { CurriculumQualitySpec, ServiceId } from '../../types';
import {
  CURRICULUM_DIMENSION_META,
  CurriculumHierarchyLevel,
  buildEducationalistStarterSpec,
  formatLevelTag,
  normalizeSpecLines,
} from '../../utils/curriculumQuality';

interface CurriculumQualitySpecEditorProps {
  value: CurriculumQualitySpec;
  onChange: (next: CurriculumQualitySpec) => void;
  level: CurriculumHierarchyLevel;
  entityTitle?: string;
  serviceId?: ServiceId | string;
  compact?: boolean;
  defaultOpen?: boolean;
}

export const CurriculumQualitySpecEditor: React.FC<CurriculumQualitySpecEditorProps> = ({
  value,
  onChange,
  level,
  entityTitle,
  serviceId,
  compact = false,
  defaultOpen = true,
}) => {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const [draftInputs, setDraftInputs] = useState<Record<string, string>>({});

  const definedCount = CURRICULUM_DIMENSION_META.filter(
    (dim) => normalizeSpecLines(value[dim.key]).length > 0
  ).length;

  const handleAddItem = (key: keyof CurriculumQualitySpec) => {
    const raw = (draftInputs[key] || '').trim();
    if (!raw) return;
    const incoming = normalizeSpecLines(raw);
    const existing = normalizeSpecLines(value[key]);
    const merged = normalizeSpecLines([...existing, ...incoming]);
    onChange({
      ...value,
      [key]: merged,
    });
    setDraftInputs((prev) => ({ ...prev, [key]: '' }));
  };

  const handleRemoveItem = (key: keyof CurriculumQualitySpec, index: number) => {
    const existing = normalizeSpecLines(value[key]);
    const next = existing.filter((_, idx) => idx !== index);
    onChange({
      ...value,
      [key]: next,
    });
  };

  const handleApplyStarter = () => {
    const starter = buildEducationalistStarterSpec({
      serviceId,
      level,
      title: entityTitle,
    });
    const next: CurriculumQualitySpec = { ...value };
    CURRICULUM_DIMENSION_META.forEach((dim) => {
      const existing = normalizeSpecLines(value[dim.key]);
      if (existing.length === 0) {
        next[dim.key] = starter[dim.key];
      } else {
        next[dim.key] = existing;
      }
    });
    onChange(next);
    setIsOpen(true);
  };

  const levelLabel = formatLevelTag(level);

  return (
    <div
      className={`rounded-xl border border-slate-200 bg-slate-50/80 font-sans ${
        compact ? 'p-3' : 'p-4'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          className="flex items-center gap-2 text-left text-slate-900 hover:text-indigo-700 transition-colors"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 shrink-0">
            <BookOpen className="w-3.5 h-3.5" />
          </span>
          <div>
            <div className="text-xs font-bold tracking-tight text-slate-900">
              {levelLabel} Pedagogical &amp; Quality Assurance Specs
            </div>
            <div className="text-[11px] text-slate-600">
              {definedCount} of {CURRICULUM_DIMENSION_META.length} dimensions specified · Automatically shown to lecturers before upload or live delivery
            </div>
          </div>
          {isOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-500 ml-1 shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500 ml-1 shrink-0" />
          )}
        </button>

        <button
          type="button"
          onClick={handleApplyStarter}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 transition-colors"
          title="Fill empty dimensions with educationalist QA starter prompts tailored to this track"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Load Educationalist Starter
        </button>
      </div>

      {isOpen && (
        <div
          className={`mt-3 grid gap-3 ${
            compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'
          }`}
        >
          {CURRICULUM_DIMENSION_META.map((dim) => {
            const items = normalizeSpecLines(value[dim.key]);
            const draftVal = draftInputs[dim.key] || '';

            return (
              <div
                key={dim.key}
                className={`rounded-lg border border-slate-200 bg-white p-3 ${
                  dim.key === 'qualityWatchpoints' && !compact ? 'md:col-span-2' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <label className="text-xs font-bold text-slate-800">{dim.label}</label>
                  <span className="text-[11px] font-medium text-slate-500 shrink-0">
                    {items.length} added
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mb-2 leading-relaxed">{dim.guidance}</p>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={draftVal}
                    onChange={(e) =>
                      setDraftInputs((prev) => ({ ...prev, [dim.key]: e.target.value }))
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddItem(dim.key);
                      }
                    }}
                    placeholder={dim.placeholder}
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-400 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddItem(dim.key)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700 transition-colors shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>

                {items.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {items.map((item, idx) => (
                      <li
                        key={`${dim.key}_${idx}`}
                        className="flex items-start justify-between gap-2 rounded-md border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800"
                      >
                        <span className="leading-snug break-words">{item}</span>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(dim.key, idx)}
                          className="text-slate-400 hover:text-rose-600 transition-colors shrink-0 mt-0.5"
                          aria-label={`Remove ${dim.shortLabel} item`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
