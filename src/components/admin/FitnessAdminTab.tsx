import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { ClipboardList, CreditCard, Dumbbell, Home, Image as ImageIcon, ShieldCheck, Timer } from 'lucide-react';
import { FITNESS_ADMIN_EVENT, takeAdminSection } from '../../services/fitness/fitnessAddress';
import { FitnessBrandSection } from './FitnessBrandSection';
import { FitnessExercisesSection } from './FitnessExercisesSection';
import { FitnessCheckersSection } from './FitnessCheckersSection';
import { FitnessHomeSection } from './FitnessHomeSection';
import { FitnessPaymentsSection } from './FitnessPaymentsSection';
import { FitnessProgrammesSection } from './FitnessProgrammesSection';
import { FitnessTestsSection } from './FitnessTestsSection';

const SECTIONS = [
  { id: 'home', label: 'Home page', icon: Home },
  { id: 'exercises', label: 'Exercises', icon: Dumbbell },
  { id: 'programmes', label: 'Programmes', icon: ClipboardList },
  { id: 'tests', label: 'Fitness tests', icon: Timer },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'checkers', label: 'Checkers', icon: ShieldCheck },
  { id: 'brand', label: 'Logo & Slogan', icon: ImageIcon },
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
    <div className="space-y-6">
      <div role="group" aria-label="Fitness sections" className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-2xl border border-slate-200">
        {SECTIONS.filter((s) => s.id !== 'checkers' || isSuperAdmin).map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => setSection(id)} aria-pressed={section === id} className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${section === id ? 'bg-[#245BFF] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}><Icon className="w-4 h-4 shrink-0" aria-hidden="true" /><span>{label}</span></button>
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
