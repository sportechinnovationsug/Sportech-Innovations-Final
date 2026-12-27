import React from 'react';
import { EyeOff } from 'lucide-react';
import { FitnessBrandSection } from './FitnessBrandSection';

/**
 * The Fitness area of the admin page. Each piece of the plan adds its own section here
 * (exercises, programmes, checking, tests, classes, trainers, teams).
 */
export const FitnessAdminTab: React.FC = () => (
  <div className="space-y-5">
    <p className="flex items-start gap-3 rounded-2xl border border-[#C9D6FF] bg-[#EEF2FF] p-4 text-[14px] leading-relaxed text-black">
      <EyeOff className="mt-0.5 h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" />
      <span><strong>Sportech Fitness is being built.</strong> Visitors do not see it yet. New parts, such as exercises and programmes, appear here when they are ready.</span>
    </p>
    <FitnessBrandSection />
  </div>
);
