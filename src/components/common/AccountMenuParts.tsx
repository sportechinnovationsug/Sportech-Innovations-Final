import React from 'react';
import { Building2, GraduationCap, LayoutGrid, LogOut, Mic, Settings, ShoppingBag } from 'lucide-react';

/**
 * Shared pieces of the account menu (task 7.3), so the menu reads the same in
 * Sportech Innovations, Education, Podcast and Shop: one header with one role
 * name, then "My account" and "Profile and settings", then links to the other
 * services, then "Sign out". Each section keeps its own extra items (dashboard,
 * orders, admin console) between the header and these shared parts.
 */

export type SportechSection = 'innovations' | 'education' | 'podcast' | 'shop';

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

export const accountMenuItemClass =
  'w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer';

interface HeaderProps {
  name: string;
  email?: string | null;
  photoURL?: string | null;
  roleLabel: string;
}

export const AccountMenuHeader: React.FC<HeaderProps> = ({ name, email, photoURL, roleLabel }) => (
  <div className="px-3 py-2.5 border-b border-stone-100 mb-1 flex items-center gap-3">
    <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden shrink-0 border border-stone-200">
      {photoURL ? (
        <img src={photoURL} alt={name} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
      ) : (
        <span className="text-xs font-bold text-slate-700">{(name || 'U').charAt(0).toUpperCase()}</span>
      )}
    </div>
    <div className="min-w-0 flex-1">
      <p className="text-xs font-bold text-slate-900 truncate">{name}</p>
      {email && <p className="text-[11px] text-slate-500 truncate">{email}</p>}
      <span className="text-[11px] font-semibold text-[#245BFF]">{roleLabel}</span>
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
  const run = (fn?: () => void) => () => {
    onClose();
    fn?.();
  };
  const services: Array<{ key: SportechSection; label: string; icon: React.ReactNode; fn?: () => void }> = [
    { key: 'education', label: 'Sportech Education', icon: <GraduationCap className="w-4 h-4 text-[#245BFF]" />, fn: onEducation },
    { key: 'podcast', label: 'Sportech Podcast', icon: <Mic className="w-4 h-4 text-[#245BFF]" />, fn: onPodcast },
    { key: 'shop', label: 'Sportech Shop', icon: <ShoppingBag className="w-4 h-4 text-[#245BFF]" />, fn: onShop },
    { key: 'innovations', label: 'Sportech Innovations', icon: <Building2 className="w-4 h-4 text-slate-500" />, fn: onInnovations },
  ];
  const shown = services.filter((s) => s.key !== current && s.fn);

  return (
    <>
      {(onMyAccount || onSettings) && (
        <div className="pt-1 mt-1 border-t border-stone-100 space-y-0.5">
          {onMyAccount && (
            <button type="button" onClick={run(onMyAccount)} className={accountMenuItemClass}>
              <LayoutGrid className="w-4 h-4 text-[#245BFF]" />
              <span>My account</span>
            </button>
          )}
          {onSettings && (
            <button type="button" onClick={run(onSettings)} className={accountMenuItemClass}>
              <Settings className="w-4 h-4 text-slate-500" />
              <span>Profile and settings</span>
            </button>
          )}
        </div>
      )}

      {shown.length > 0 && (
        <div className="pt-1 mt-1 border-t border-stone-100 space-y-0.5">
          <p className="px-3 pt-1 pb-0.5 text-[11px] font-medium text-slate-500">Other Sportech services</p>
          {shown.map((s) => (
            <button key={s.key} type="button" onClick={run(s.fn)} className={accountMenuItemClass}>
              {s.icon}
              <span>{s.label}</span>
            </button>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={run(onSignOut)}
        className="w-full text-left px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-2 mt-1 border-t border-stone-100 pt-2 cursor-pointer"
      >
        <LogOut className="w-4 h-4" />
        <span>Sign out</span>
      </button>
    </>
  );
};
