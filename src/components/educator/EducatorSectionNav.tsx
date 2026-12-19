import React from 'react';
import {
  GraduationCap,
  FileText,
  Award,
  MessageSquare,
  Sparkles,
  BarChart3,
  Radio,
  KeyRound,
} from 'lucide-react';

export const EDUCATOR_SECTIONS = [
  { id: 'educator-courses', label: 'My courses', icon: GraduationCap },
  { id: 'materials', label: 'Materials', icon: FileText },
  { id: 'grading', label: 'Grading', icon: Award },
  { id: 'interactions', label: 'Learner questions', icon: MessageSquare },
  { id: 'suggestions', label: 'Course suggestions', icon: Sparkles },
  { id: 'progress-reports', label: 'Learner progress', icon: BarChart3 },
  { id: 'live-lectures', label: 'Live lectures', icon: Radio },
  { id: 'password-security', label: 'Password and security', icon: KeyRound },
] as const;

export type EducatorSectionId = (typeof EDUCATOR_SECTIONS)[number]['id'];

interface EducatorSectionNavProps {
  activeTab: string;
  onSelect: (tab: EducatorSectionId) => void;
}

/**
 * Educator workspace sections: a drop-down list on phones, and buttons that
 * wrap onto a second row on wider screens, so every section is reachable.
 */
export const EducatorSectionNav: React.FC<EducatorSectionNavProps> = ({ activeTab, onSelect }) => (
  <nav aria-label="Educator workspace sections" className="w-full">
    <label className="sm:hidden block">
      <span className="block text-xs font-semibold text-black/60 mb-1">Section</span>
      <select
        value={EDUCATOR_SECTIONS.some((s) => s.id === activeTab) ? activeTab : 'educator-courses'}
        onChange={(e) => onSelect(e.target.value as EducatorSectionId)}
        className="w-full min-h-11 px-3 rounded-xl border border-black/15 bg-white text-base font-semibold text-black focus:outline-none focus:ring-[3px] focus:ring-[#245BFF]/30 focus:border-[#245BFF]"
      >
        {EDUCATOR_SECTIONS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </label>
    <div className="hidden sm:flex flex-wrap gap-1.5">
      {EDUCATOR_SECTIONS.map(({ id, label, icon: Icon }) => {
        const active = activeTab === id;
        const activeClass = id === 'live-lectures' ? 'bg-[#DC2626] text-white' : 'bg-[#245BFF] text-white';
        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-current={active ? 'page' : undefined}
            className={`min-h-10 px-3.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 ${
              active ? activeClass : 'bg-white text-black/70 border border-black/10 hover:text-black hover:border-black/30'
            }`}
          >
            <Icon className="w-4 h-4" aria-hidden="true" />
            <span>{label}</span>
          </button>
        );
      })}
    </div>
  </nav>
);
