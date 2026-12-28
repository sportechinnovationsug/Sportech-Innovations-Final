import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { EyeOff } from 'lucide-react';
import { FITNESS_ADMIN_EVENT, takeAdminSection } from '../../services/fitness/fitnessAddress';
import { FitnessBrandSection } from './FitnessBrandSection';
import { FitnessExercisesSection } from './FitnessExercisesSection';
import { FitnessCheckersSection } from './FitnessCheckersSection';
import { FitnessHomeSection } from './FitnessHomeSection';
import { FitnessPaymentsSection } from './FitnessPaymentsSection';
import { FitnessProgrammesSection } from './FitnessProgrammesSection';
import { FitnessTestsSection } from './FitnessTestsSection';

const SECTIONS = [
  { id: 'home', label: 'Home page' },
  { id: 'exercises', label: 'Exercises' },
  { id: 'programmes', label: 'Programmes' },
  { id: 'tests', label: 'Fitness tests' },
  { id: 'payments', label: 'Payments' },
  { id: 'checkers', label: 'Checkers' },
  { id: 'brand', label: 'Logo & Slogan' },
] as const;

/**
 * The Fitness area of the admin page. Each piece of the plan adds its own section here
 * (classes, trainers, teams).
 */
export const FitnessAdminTab: React.FC<{ onOpenPage: () => void }> = ({ onOpenPage }) => {
  const { isSuperAdmin } = useAuth();
  const [section, setSection] = useState<(typeof SECTIONS)[number]['id']>('home');
  // A message under the bell can ask for a section.
  useEffect(() => {
    const go = () => {
      const wanted = takeAdminSection();
      if (wanted) setSection(wanted);
    };
    go();
    window.addEventListener(FITNESS_ADMIN_EVENT, go);
    return () => window.removeEventListener(FITNESS_ADMIN_EVENT, go);
  }, []);
  return (
    <div className="space-y-5">
      <p className="flex items-start gap-3 rounded-2xl border border-[#C9D6FF] bg-[#EEF2FF] p-4 text-[14px] leading-relaxed text-black">
        <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" />
        <span><strong>Sportech Fitness is being built.</strong> Visitors do not see it yet. New parts, such as live classes and coaching, appear here when they are ready.</span>
      </p>
      <div role="group" aria-label="Fitness sections" className="flex flex-wrap gap-2">
        {SECTIONS.filter((s) => s.id !== 'checkers' || isSuperAdmin).map((s) => (
          <button key={s.id} type="button" onClick={() => setSection(s.id)} aria-pressed={section === s.id} className={`min-h-[44px] cursor-pointer rounded-full px-5 text-[14px] font-semibold ${section === s.id ? 'bg-black text-white' : 'border border-[#C9CAC4] bg-white text-black hover:bg-[#F7F7F2]'}`}>{s.label}</button>
        ))}
      </div>
      {/* All stay open, so changes that are not saved yet are kept when switching. */}
      <div hidden={section !== 'home'}><FitnessHomeSection onOpenPage={onOpenPage} /></div>
      <div hidden={section !== 'exercises'}><FitnessExercisesSection /></div>
      <div hidden={section !== 'programmes'}><FitnessProgrammesSection /></div>
      <div hidden={section !== 'tests'}><FitnessTestsSection /></div>
      {/* Opened fresh each time, so new payments and prices show. */}
      {section === 'payments' && <FitnessPaymentsSection />}
      {isSuperAdmin && <div hidden={section !== 'checkers'}><FitnessCheckersSection /></div>}
      <div hidden={section !== 'brand'}><FitnessBrandSection /></div>
    </div>
  );
};
