import React from 'react';
import { UserPlus } from 'lucide-react';
import { cardSurface } from '../common/cardStyles';

/** Piece F17b: what a visitor sees where an account is needed. After joining, the same page opens. */
export const FitnessJoinCard: React.FC<{ title: string; text: string; onJoin: (mode: 'signin' | 'signup') => void }> = ({ title, text, onJoin }) => (
  <section className={`${cardSurface} p-6 text-center sm:p-8`}>
    <UserPlus className="mx-auto h-9 w-9 text-[#245BFF]" aria-hidden="true" />
    <h2 className="mt-3 text-[20px] font-extrabold">{title}</h2>
    <p className="mx-auto mt-1 max-w-md text-[15px] leading-relaxed text-[#5E6168]">{text}</p>
    <div className="mt-4 flex flex-col justify-center gap-2.5 sm:flex-row">
      <button type="button" onClick={() => onJoin('signup')} className="btn-primary min-h-[48px] px-7 text-[15px]">Create free account</button>
      <button type="button" onClick={() => onJoin('signin')} className="btn-secondary min-h-[48px] px-7 text-[15px]">Sign in</button>
    </div>
  </section>
);
