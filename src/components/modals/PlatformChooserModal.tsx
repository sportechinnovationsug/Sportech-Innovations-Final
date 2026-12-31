import React, { useEffect, useState, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Compass,
  ExternalLink,
  GraduationCap,
  Layers,
  LogIn,
  Mic,
  Settings2,
  ShieldAlert,
  ShoppingBag,
  Dumbbell,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { InnovationsServiceItem } from '../../types';
import { sanitizeSafeHref } from '../../utils/safeHelpers';

interface PlatformChooserModalProps {
  isOpen: boolean;
  mode: 'choose_service' | 'signin' | 'signup';
  role?: 'learner' | 'educator' | 'admin';
  platforms: InnovationsServiceItem[];
  adminPlatforms?: InnovationsServiceItem[];
  onClose: () => void;
  onSelectPlatform: (service: InnovationsServiceItem, chosenRole?: 'learner' | 'educator' | 'admin') => void;
  onManagePlatforms?: () => void;
}

export const PlatformChooserModal: React.FC<PlatformChooserModalProps> = ({
  isOpen,
  mode,
  role = 'learner',
  platforms,
  adminPlatforms,
  onClose,
  onSelectPlatform,
  onManagePlatforms,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<'learner' | 'educator' | 'admin'>(role);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedId(null);
    setSelectedRole(mode === 'signup' ? 'learner' : role || 'learner');
  }, [isOpen, mode, role]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen });
  if (!isOpen) return null;

  const isChooseService = mode === 'choose_service';
  const isSignUp = mode === 'signup';
  const isAdminLogin = !isChooseService && !isSignUp && role === 'admin' && selectedRole === 'admin';
  const displayedPlatforms = isAdminLogin
    ? adminPlatforms && adminPlatforms.length > 0
      ? adminPlatforms
      : platforms
    : platforms;
  const chosenPlatform = displayedPlatforms.find((p) => p.id === selectedId) || null;
  const isChosenPodcast = Boolean(
    chosenPlatform &&
      (chosenPlatform.actionType === 'enter_podcast' ||
        chosenPlatform.id === 'svc-sportech-podcast' ||
        chosenPlatform.id === 'sportech-podcast')
  );
  const isChosenShop = Boolean(
    chosenPlatform &&
      (chosenPlatform.actionType === 'enter_shop' ||
        chosenPlatform.id === 'svc-sportech-shop' ||
        chosenPlatform.id === 'sportech-shop')
  );

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="platform-chooser-title"
        className="relative w-full max-w-md bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden text-slate-900"
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#faf8f5] border-b border-stone-200 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#245BFF]">
                {isChooseService ? (
                  <Compass className="w-3.5 h-3.5" />
                ) : isSignUp ? (
                  <UserPlus className="w-3.5 h-3.5" />
                ) : isAdminLogin ? (
                  <ShieldAlert className="w-3.5 h-3.5" />
                ) : (
                  <LogIn className="w-3.5 h-3.5" />
                )}
                <span>
                  {isChooseService
                    ? 'Get Started'
                    : isSignUp
                    ? 'Get Started'
                    : isAdminLogin
                    ? 'Admin Platform Selection'
                    : 'Log In'}
                </span>
              </div>
              <h3
                id="platform-chooser-title"
                className="text-lg font-extrabold text-slate-950 tracking-tight mt-0.5"
              >
                {isChooseService
                  ? 'Choose Your Sportech Service'
                  : isAdminLogin
                  ? 'Select Admin Platform'
                  : 'Choose Your Sportech Platform'}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {isChooseService
                  ? 'Select the service you want to enter, then press Continue.'
                  : isSignUp
                  ? 'Select which Sportech service you want to register for.'
                  : isAdminLogin
                  ? 'Select which Sportech platform workspace you want to administer.'
                  : 'Select which Sportech service you want to enter.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close platform selector"
              className="p-1.5 rounded-lg bg-white border border-stone-200 text-slate-500 hover:text-slate-900 hover:bg-stone-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Account Type Switcher only when explicitly invoked in admin mode */}
          {!isChooseService && !isSignUp && role === 'admin' && (
            <div className="grid grid-cols-2 p-0.5 bg-stone-200/75 rounded-xl border border-stone-200 gap-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('learner');
                  setSelectedId(null);
                }}
                className={`py-1.5 px-2.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  selectedRole !== 'admin'
                    ? 'bg-white text-slate-950 shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isChosenPodcast ? 'Member / Host' : isChosenShop ? 'Shop Customer' : chosenPlatform?.id === 'sportech-fitness' ? 'Member' : 'Learner / Educator'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedRole('admin');
                  setSelectedId(null);
                }}
                className={`py-1.5 px-2.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  selectedRole === 'admin'
                    ? 'bg-slate-900 text-white shadow-2xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>Platform Admin</span>
              </button>
            </div>
          )}
        </div>

        {/* Platform Choices List */}
        <div className="p-5 space-y-2.5 max-h-[58dvh] overflow-y-auto">
          {displayedPlatforms.map((svc) => {
            const isSelected = selectedId === svc.id;
            const isInnovations = svc.id === 'sportech-innovations';
            const isEdu =
              svc.actionType === 'enter_education' ||
              svc.id === 'svc-sportech-education' ||
              svc.id === 'sportech-education';
            const isPodcast =
              svc.actionType === 'enter_podcast' ||
              svc.id === 'svc-sportech-podcast' ||
              svc.id === 'sportech-podcast';
            const isShop =
              svc.actionType === 'enter_shop' ||
              svc.id === 'svc-sportech-shop' ||
              svc.id === 'sportech-shop';
            const Icon = isInnovations
              ? Building2
              : isEdu
              ? GraduationCap
              : isPodcast
              ? Mic
              : isShop
              ? ShoppingBag
              : svc.id === 'sportech-fitness'
              ? Dumbbell
              : Layers;

            const statusBadgeClass =
              isInnovations
                ? 'bg-slate-900 text-white'
                : svc.status === 'live'
                ? 'bg-emerald-100 text-emerald-800'
                : svc.status === 'beta'
                ? 'bg-amber-100 text-amber-800'
                : 'bg-blue-100 text-blue-800';

            const statusLabel = isInnovations
              ? 'Parent HQ'
              : svc.status === 'live'
              ? 'Live'
              : svc.status === 'beta'
              ? 'Beta'
              : 'Upcoming';

            return (
              <button
                key={svc.id}
                type="button"
                onClick={() => setSelectedId(svc.id)}
                className={`w-full text-left p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                  isSelected
                    ? isAdminLogin
                      ? 'border-slate-900 bg-slate-50 shadow-xs ring-2 ring-slate-900/15'
                      : 'border-[#245BFF] bg-[#EEF2FF] shadow-xs ring-2 ring-[#245BFF]/15'
                    : 'border-stone-200 bg-white hover:border-blue-300 hover:bg-[#faf8f5]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      isSelected
                        ? isAdminLogin
                          ? 'bg-slate-900 text-white'
                          : 'bg-[#245BFF] text-white'
                        : isInnovations
                        ? 'bg-slate-100 text-slate-900'
                        : 'bg-[#EEF2FF] text-[#245BFF]'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-950 min-w-0 wrap-break-word">
                        {svc.title}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider shrink-0 ${statusBadgeClass}`}
                      >
                        {statusLabel}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 min-w-0 wrap-break-word mt-0.5">{svc.tagline}</p>
                  </div>
                </div>

                <div
                  className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                    isSelected
                      ? isAdminLogin
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-[#245BFF] bg-[#245BFF] text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                </div>
              </button>
            );
          })}

          <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              {isAdminLogin
                ? 'Admin accounts are provisioned with per-platform access by the Super Admin.'
                : 'New Sportech platforms appear here automatically when live.'}
            </span>
            {onManagePlatforms && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onManagePlatforms();
                }}
                className="text-[#245BFF] font-semibold hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Settings2 className="w-3 h-3" />
                <span>Manage</span>
              </button>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 bg-[#faf8f5] border-t border-stone-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Cancel
          </button>

          {!isAdminLogin && chosenPlatform?.actionType === 'external_url' && sanitizeSafeHref(chosenPlatform.targetUrl) ? (
            <a
              href={sanitizeSafeHref(chosenPlatform.targetUrl)}
              target="_blank"
              rel="noopener noreferrer"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <span>{isChooseService ? 'Continue' : `Continue to ${chosenPlatform.title}`}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : (
            <button
              type="button"
              disabled={!chosenPlatform}
              onClick={() => {
                if (chosenPlatform) onSelectPlatform(chosenPlatform, selectedRole);
              }}
              className={`px-5 py-2.5 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                isAdminLogin
                  ? 'bg-slate-900 hover:bg-slate-800'
                  : 'bg-[#245BFF] hover:bg-[#1A46D6]'
              }`}
            >
              <span>
                {chosenPlatform
                  ? isChooseService
                    ? 'Continue'
                    : isSignUp
                    ? `Register on ${chosenPlatform.title}`
                    : isAdminLogin
                    ? `Admin Sign In: ${chosenPlatform.title}`
                    : `Log in to ${chosenPlatform.title}`
                  : 'Select a service to continue'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
