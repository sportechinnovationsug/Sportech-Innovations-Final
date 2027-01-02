import React, { useEffect, useRef, useState } from 'react';
import { Activity, ArrowRight, Building2, ChevronDown, ClipboardList, Compass, Dumbbell, GraduationCap, HelpCircle, Mic, ShieldCheck, ShoppingBag, Timer, UserPlus, X, type LucideIcon } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useIsFitnessAdmin } from '../../hooks/useCanOpenFitness';
import { buildFitnessSharePayload } from '../../utils/shareHelpers';
import { ShareButton } from '../common/ShareButton';
import { AccountMenuCommon, AccountMenuHeader, accountRoleLabel } from '../common/AccountMenuParts';
import { NotificationBell } from '../common/NotificationBell';
import {
  topBarAccountButton, topBarAvatar, topBarCapsule, topBarGhostButton, topBarInset, topBarMenuButton, topBarMenuLabel,
  topBarMenuLink, topBarMenuPanel, topBarMenuSection, topBarPhoneMenu, topBarPhoneMenuBody, topBarPhoneMenuClose,
  topBarPrimaryButton, topBarPhoneMenuHeader, topBarPhoneMenuRow, topBarPhoneMenuSection, topBarPhoneMenuTitle, topBarRow, topBarWrapper,
} from '../common/topBarStyles';
import { HelpMenuPanel } from '../help/HelpMenu';
import { SportechInnovationsLogo } from '../SportechInnovationsLogo';

export interface FitnessNavigation {
  onInnovations: () => void;
  onEducation: () => void;
  onPodcast: () => void;
  onShop: () => void;
  onShopProduct: (id: string) => void;
  onMyAccount: () => void;
  onSettings: () => void;
  onAdmin: () => void;
  onJoin: (mode: 'signin' | 'signup') => void;
}

type Menu = '' | 'explore' | 'help' | 'account';

/** The Fitness top bar: the same black bar, buttons and menus as the other services. */
export const FitnessTopBar: React.FC<{ nav: FitnessNavigation; onProgrammes: () => void; onMy: () => void; onTests: () => void; onOffers?: () => void }> = ({ nav, onProgrammes, onMy, onTests, onOffers }) => {
  const { user, profile, isAdmin, isSuperAdmin, isEducator, logout } = useAuth();
  const isFitnessAdmin = useIsFitnessAdmin();
  const [menu, setMenu] = useState<Menu>('');
  const bar = useRef<HTMLDivElement>(null);
  const close = () => setMenu('');
  const toggle = (m: Menu) => () => setMenu((now) => (now === m ? '' : m));

  useEffect(() => {
    if (!menu) return;
    const outside = (e: MouseEvent) => {
      if (!bar.current?.contains(e.target as Node)) setMenu('');
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setMenu('');
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', key);
    };
  }, [menu]);

  const name = profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Member';
  const photo = profile?.photoURL || user?.photoURL;
  const go = (fn: () => void) => () => {
    close();
    fn();
  };
  const groups: Array<{ label: string; links: Array<{ label: string; icon: LucideIcon; fn: () => void }> }> = [
    {
      label: 'Sportech Fitness',
      links: [
        { label: 'Training programmes', icon: ClipboardList, fn: onProgrammes },
        ...(user ? [{ label: 'Fitness tests', icon: Timer, fn: onTests }] : []),
        ...(user ? [{ label: 'My fitness', icon: Activity, fn: onMy }] : []),
        ...(onOffers ? [{ label: 'What is coming', icon: Dumbbell, fn: onOffers }] : []),
        ...(isFitnessAdmin ? [{ label: 'Fitness admin', icon: ShieldCheck, fn: nav.onAdmin }] : []),
      ],
    },
    {
      label: 'Other Sportech services',
      links: [
        { label: 'Sportech Education', icon: GraduationCap, fn: nav.onEducation },
        { label: 'Sportech Podcast', icon: Mic, fn: nav.onPodcast },
        { label: 'Sportech Shop', icon: ShoppingBag, fn: nav.onShop },
        { label: 'Sportech Innovations', icon: Building2, fn: nav.onInnovations },
      ],
    },
  ];

  return (
    <div className={topBarWrapper(true)}>
      <div ref={bar} className={topBarInset(true)}>
        <header className={topBarCapsule}>
          <div className={topBarRow}>
            <div className="flex min-w-0 shrink items-center gap-1.5 min-[360px]:gap-2.5 min-[414px]:gap-3 sm:gap-4 lg:gap-5">
              <SportechInnovationsLogo variant="light" size="nav" format="rectangular" showBorder={false} onClick={go(nav.onInnovations)} ariaLabel="Sportech Innovations Home" />
              <div className="relative">
                <button type="button" onClick={toggle('explore')} aria-expanded={menu === 'explore'} aria-label="Explore" className={topBarMenuButton(menu === 'explore')}>
                  <Compass className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">Explore</span>
                  <ChevronDown className={`hidden h-3.5 w-3.5 shrink-0 transition-transform sm:block ${menu === 'explore' ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {menu === 'explore' && (
                  <div className="absolute left-0 top-full z-50 mt-2 hidden w-[20rem] rounded-[18px] border border-[#E2E2DC] bg-white p-2 text-black shadow-[0_18px_44px_-14px_rgba(0,0,0,0.35)] md:block">
                    {groups.map((g, i) => (
                      <div key={g.label} className={i ? topBarMenuSection : 'space-y-0.5'}>
                        <p className={topBarMenuLabel}>{g.label}</p>
                        {g.links.map((l) => (
                          <button key={l.label} type="button" onClick={go(l.fn)} className={topBarMenuLink}>
                            <l.icon className="h-4 w-4 text-[#245BFF]" aria-hidden="true" /><span>{l.label}</span>
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5 min-[360px]:gap-1 min-[414px]:gap-1.5 sm:gap-2 lg:gap-2.5">
              <ShareButton payload={buildFitnessSharePayload()} variant="topbar" title="Share Sportech Fitness" />
              <div className="relative">
                <button type="button" onClick={toggle('help')} aria-expanded={menu === 'help'} aria-label="Help" className={`inline-flex ${topBarGhostButton}`}>
                  <HelpCircle className="h-[18px] w-[18px]" aria-hidden="true" /><span className="hidden lg:inline">Help</span>
                </button>
                {menu === 'help' && <HelpMenuPanel service="fitness" onClose={close} />}
              </div>
              {!user && (
                <button type="button" onClick={go(() => nav.onJoin('signin'))} className={`${topBarPrimaryButton} max-[439px]:!px-3`}>
                  <UserPlus className="hidden h-3.5 w-3.5 shrink-0 sm:block" aria-hidden="true" />
                  <span className="hidden sm:inline">Get started</span><span className="sm:hidden">Join</span>
                </button>
              )}
              {user && (
                <div className="relative flex items-center gap-1.5">
                  <NotificationBell onOpen={close} />
                  <button type="button" onClick={toggle('account')} aria-expanded={menu === 'account'} className={topBarAccountButton}>
                    <span className={topBarAvatar} aria-hidden="true">
                      {photo ? <img src={photo} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : name.charAt(0).toUpperCase()}
                    </span>
                    <span className="hidden max-w-[130px] min-w-0 wrap-break-word text-sm font-semibold xl:inline">{name.split(' ')[0]}</span>
                    <span className="sr-only">Account menu</span>
                  </button>
                  {menu === 'account' && (
                    <div className={topBarMenuPanel('16.5rem')}>
                      <AccountMenuHeader name={name} email={user.email} photoURL={photo} roleLabel={accountRoleLabel({ isSuperAdmin, isAdmin, isEducator })} />
                      <button type="button" onClick={go(onMy)} className={topBarMenuLink}>
                        <Activity className="h-4 w-4 text-[#245BFF]" aria-hidden="true" /><span>My fitness</span>
                      </button>
                      {isFitnessAdmin && <button type="button" onClick={go(nav.onAdmin)} className={topBarMenuLink}>
                        <ShieldCheck className="h-4 w-4 text-[#245BFF]" aria-hidden="true" /><span>Fitness admin</span>
                      </button>}
                      <AccountMenuCommon
                        current="fitness"
                        onClose={close}
                        onMyAccount={nav.onMyAccount}
                        onSettings={nav.onSettings}
                        onEducation={nav.onEducation}
                        onPodcast={nav.onPodcast}
                        onShop={nav.onShop}
                        onInnovations={nav.onInnovations}
                        onSignOut={() => void logout()}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        {menu === 'explore' && (
          <div role="dialog" aria-modal="true" aria-label="Explore Sportech Fitness" className={topBarPhoneMenu}>
            <div className={topBarPhoneMenuHeader}>
              <div className={topBarPhoneMenuTitle}>
                <span className="font-scoreboard text-[15px] tracking-[0.04em]">EXPLORE</span>
                <span className="text-[12px] text-[#4A4B50]">Sportech Fitness</span>
              </div>
              <button type="button" onClick={close} aria-label="Close menu" className={topBarPhoneMenuClose}><X className="h-5 w-5" aria-hidden="true" /></button>
            </div>
            <div className={topBarPhoneMenuBody}>
              {groups.map((g) => (
                <div key={g.label} className="space-y-2">
                  <p className="px-1 pt-2 text-[13px] font-semibold text-[#5E6168]">{g.label}</p>
                  {g.links.map((l) => (
                    <div key={l.label} className={topBarPhoneMenuSection}>
                      <button type="button" onClick={go(l.fn)} className={topBarPhoneMenuRow(false)}>
                        <span className="flex items-center gap-3 text-[15px] font-semibold"><l.icon className="h-5 w-5 text-[#245BFF]" aria-hidden="true" />{l.label}</span>
                        <ArrowRight className="h-4 w-4 text-[#245BFF]" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
