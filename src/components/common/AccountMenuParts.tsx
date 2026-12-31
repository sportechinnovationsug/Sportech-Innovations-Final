import React from 'react';
import { Activity, Building2, Dumbbell, GraduationCap, HelpCircle, LayoutGrid, LogOut, Mic, Settings, ShoppingBag } from 'lucide-react';
import { useCanOpenFitness } from '../../hooks/useCanOpenFitness';
import { openFitnessPage } from '../../services/fitness/fitnessAddress';
import { openHelp } from '../../help/openHelp';
import { topBarMenuLabel, topBarMenuLink, topBarMenuSection } from './topBarStyles';

/**
 * Shared pieces of the account menu (task 7.3), so the menu reads the same in
 * Sportech Innovations, Education, Podcast and Shop: one header with one role
 * name, then "My account" and "Profile and settings", then links to the other
 * services, then "Sign out". Each section keeps its own extra items (dashboard,
 * orders, admin console) between the header and these shared parts.
 */

export type SportechSection = 'innovations' | 'education' | 'podcast' | 'shop' | 'fitness';

export function accountRoleLabel(flags: {
  isSuperAdmin?: boolean;
  isAdmin?: boolean;
  isEducator?: boolean;
}): string {
  if (flags.isSuperAdmin) return 'Super admin';
  if (flags.isAdmin) return 'Admin';
  if (flags.isEducator) return 'Staff';
  return 'Member';
}

export const accountMenuItemClass = topBarMenuLink;

interface HeaderProps {
  name: string;
  email?: string | null;
  photoURL?: string | null;
  roleLabel: string;
}

export const AccountMenuHeader: React.FC<HeaderProps> = ({ name, email, photoURL, roleLabel }) => (
  <div className="px-2.5 pt-1.5 pb-2.5 mb-1 border-b border-[#EDEDE8] flex items-center gap-3">
    <div className="w-10 h-10 rounded-full bg-[#245BFF] text-white flex items-center justify-center overflow-hidden shrink-0">
      {photoURL ? (
        <img src={photoURL} alt={name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
      ) : (
        <span className="text-[14px] font-bold">{(name || 'U').charAt(0).toUpperCase()}</span>
      )}
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-[15px] font-bold text-black min-w-0 wrap-break-word leading-tight">{name}</p>
      {email && <p className="text-[12px] text-[#5E6168] min-w-0 wrap-anywhere mt-0.5">{email}</p>}
      <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-[#EEF2FF] text-[11px] font-semibold text-[#245BFF]">{roleLabel}</span>
    </div>
  </div>
);

interface CommonProps {
  current: SportechSection;
  /** Closes the menu before any action runs. */
  onClose: () => void;
  onMyAccount?: () => void;
  onSettings?: () => void;
  onEducation?: () => void;
  onPodcast?: () => void;
  onShop?: () => void;
  onInnovations?: () => void;
  onSignOut: () => void;
}

export const AccountMenuCommon: React.FC<CommonProps> = ({
  current,
  onClose,
  onMyAccount,
  onSettings,
  onEducation,
  onPodcast,
  onShop,
  onInnovations,
  onSignOut,
}) => {
  const fitness = useCanOpenFitness();
  const run = (fn?: () => void) => () => {
    onClose();
    fn?.();
  };
  const services: Array<{ key: SportechSection; label: string; icon: React.ReactNode; fn?: () => void }> = [
    { key: 'education', label: 'Sportech Education', icon: <GraduationCap className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />, fn: onEducation },
    { key: 'podcast', label: 'Sportech Podcast', icon: <Mic className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />, fn: onPodcast },
    { key: 'shop', label: 'Sportech Shop', icon: <ShoppingBag className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />, fn: onShop },
    { key: 'fitness', label: 'Sportech Fitness', icon: <Dumbbell className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />, fn: fitness ? () => openFitnessPage() : undefined },
    { key: 'innovations', label: 'Sportech Innovations', icon: <Building2 className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />, fn: onInnovations },
  ];
  const shown = services.filter((s) => s.key !== current && s.fn);

  return (
    <>
      {(onMyAccount || onSettings) && (
        <div className={topBarMenuSection}>
          {onMyAccount && (
            <button type="button" onClick={run(onMyAccount)} className={accountMenuItemClass}>
              <LayoutGrid className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
              <span>My account</span>
            </button>
          )}
          {fitness && current !== 'fitness' && (
            <button type="button" onClick={run(() => openFitnessPage({ kind: 'my' }))} className={accountMenuItemClass}>
              <Activity className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
              <span>My fitness</span>
            </button>
          )}
          {onSettings && (
            <button type="button" onClick={run(onSettings)} className={accountMenuItemClass}>
              <Settings className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
              <span>Profile and settings</span>
            </button>
          )}
        </div>
      )}

      {shown.length > 0 && (
        <div className={topBarMenuSection}>
          <p className={topBarMenuLabel}>Other Sportech services</p>
          {shown.map((s) => (
            <button key={s.key} type="button" onClick={run(s.fn)} className={accountMenuItemClass}>
              {s.icon}
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      )}

      <div className={topBarMenuSection}>
        <button type="button" onClick={run(() => openHelp('home', current))} className={accountMenuItemClass}>
          <HelpCircle className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
          <span>Help Centre</span>
        </button>
      </div>

      <div className="mt-1 pt-1 border-t border-[#EDEDE8]">
      <button
        type="button"
        onClick={run(onSignOut)}
        className="w-full text-left px-2.5 min-h-[40px] py-2 rounded-[12px] flex items-center gap-3 text-[14px] font-semibold text-[#C81E1E] hover:bg-[#FDECEC] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#245BFF]"
      >
        <LogOut className="w-4 h-4" aria-hidden="true" />
        <span>Sign out</span>
      </button>
      </div>
    </>
  );
};
