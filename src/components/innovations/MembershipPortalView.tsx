import { useCanOpenFitness } from '../../hooks/useCanOpenFitness';
import { openFitnessPage } from '../../services/fitness/fitnessAddress';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Code2,
  Edit3,
  GraduationCap,
  KeyRound,
  Mail,
  Mic,
  Scale,
  ShieldCheck,
  ShoppingBag,
  Dumbbell,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { ServiceId } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { getReadableErrorMessage } from '../../firebase/errors';

export type MembershipAppTabId = 'all' | 'education' | 'podcast' | 'shop' | 'fitness';

interface MembershipPortalViewProps {
  isAdmin?: boolean;
  initialSubTabSlug?: string | null;
  onSubTabChange?: (tabSlug: string) => void;
  onBackToOverview?: () => void;
  onManageMembership?: () => void;
  onEnterEducation?: () => void;
  onEnterPodcast?: () => void;
  onEnterShop?: () => void;
  onSelectEducationTarget?: (target?: ServiceId | 'verify-certificate') => void;
  openAuthModal?: (
    mode?: 'signin' | 'signup',
    service?: ServiceId,
    role?: 'learner' | 'educator' | 'admin',
    adminPlatform?: string,
    targetPlatform?: string
  ) => void;
}

interface UserAppSpec {
  id: string;
  appSection: Exclude<MembershipAppTabId, 'all'>;
  serviceId: ServiceId;
  targetPlatform: 'sportech-education' | 'sportech-podcast' | 'sportech-shop' | 'sportech-fitness';
  learnerFocus: string;
  eyebrow: string;
  title: string;
  audience: string;
  summary: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredInfo: string[];
  rulesApplied: string[];
  primaryCtaLabel: string;
}

const EDUCATION_ACADEMY_SPECS: UserAppSpec[] = [
  {
    id: 'code-academy',
    appSection: 'education',
    serviceId: 'code-academy',
    targetPlatform: 'sportech-education',
    learnerFocus: 'Youth Tech Innovator',
    eyebrow: 'Sportech Education · Code Academy',
    title: 'Sportech Code Academy',
    audience: 'Youth Tech Innovators, Sports Analysts & Diploma Learners',
    summary:
      'Learn sports software engineering, Python/TypeScript telemetry tools, and analytics dashboards with module assessments and QR-verified transcripts.',
    icon: Code2,
    requiredInfo: [
      'Full Name (displayed on course roster & certificates)',
      'Learner Focus: Youth Tech Innovator or Diploma Learner',
      'Email Address + Password (at least 12 characters, with confirmation) or Google Sign-In',
      'Email Verification confirmation (required for email/password signups)',
    ],
    rulesApplied: [
      'Isolated academy stream: transcripts & module grades stay separate per academy',
      'Free courses open straight away; paid courses unlock once your payment is confirmed',
      'Already signed in? Add Code Academy in 1 click using the same verified email',
    ],
    primaryCtaLabel: 'Join Code Academy',
  },
  {
    id: 'athlete-education',
    appSection: 'education',
    serviceId: 'athlete-education',
    targetPlatform: 'sportech-education',
    learnerFocus: 'Competitive Athlete (Student)',
    eyebrow: 'Sportech Education · Athlete Academy',
    title: 'Sportech Athlete Academy',
    audience: 'Student-Athletes, Academy Prospects & High-Performance Competitors',
    summary:
      'Dual-career academic study, athlete nutrition, contract & financial literacy, and injury-prevention science built around training schedules.',
    icon: GraduationCap,
    requiredInfo: [
      'Full Name (athlete profile & verified academic transcript)',
      'Learner Focus: Competitive Athlete (Student)',
      'Email Address + Password (at least 12 characters, with confirmation) or Google Sign-In',
      'Email Verification confirmation prior to first workspace entry',
    ],
    rulesApplied: [
      'Separate enrollment required even if registered in another academy',
      'Free courses open straight away; paid modules unlock once your payment is confirmed',
      'One verified email can join multiple academies via 1-Click Enroll',
    ],
    primaryCtaLabel: 'Join Athlete Academy',
  },
  {
    id: 'coach-education',
    appSection: 'education',
    serviceId: 'coach-education',
    targetPlatform: 'sportech-education',
    learnerFocus: 'Grassroots Coach',
    eyebrow: 'Sportech Education · Coaches Academy',
    title: 'Sportech Coaches Academy',
    audience: 'Grassroots, Youth & Club Coaches Across Sporting Disciplines',
    summary:
      'Tactical periodization, youth safeguarding, match analysis, and practical drill submissions with structured feedback.',
    icon: Trophy,
    requiredInfo: [
      'Full Name (coaching record & assessment identity)',
      'Learner Focus: Grassroots Coach',
      'Email Address + Password (at least 12 characters, with confirmation) or Google Sign-In',
      'Email Verification link confirmed prior to submitting drills',
    ],
    rulesApplied: [
      'Isolated coaching stream with independent module grades and safeguarding records',
      'Free courses open straight away; paid courses unlock once your payment is confirmed',
      'Reuse your verified user email across Sportech Education and Podcasts',
    ],
    primaryCtaLabel: 'Join Coaches Academy',
  },
  {
    id: 'referees-academy',
    appSection: 'education',
    serviceId: 'referees-academy',
    targetPlatform: 'sportech-education',
    learnerFocus: 'Certified Match Official',
    eyebrow: 'Sportech Education · Referees Academy',
    title: 'Sportech Referees Academy',
    audience: 'Match Officials, Assistant Referees & VAR Operations Trainees',
    summary:
      'Laws of the Game mastery, incident clip review, match-control communication, and graded officiating assessments.',
    icon: Scale,
    requiredInfo: [
      'Full Name (officiating registry & QR certificate verification)',
      'Learner Focus: Match Official',
      'Email Address + Password (at least 12 characters, with confirmation) or Google Sign-In',
      'Email Verification required unless signing in with Google OAuth',
    ],
    rulesApplied: [
      'Separate officiating transcript isolated from other academies',
      'Free courses open straight away; paid modules unlock once your payment is confirmed',
      'Add this academy alongside existing enrollments with 1-Click Enroll',
    ],
    primaryCtaLabel: 'Join Referees Academy',
  },
];

const PODCAST_APP_SPEC: UserAppSpec = {
  id: 'sportech-podcast',
  appSection: 'podcast',
  serviceId: 'code-academy',
  targetPlatform: 'sportech-podcast',
  learnerFocus: 'Sportech Podcast Member',
  eyebrow: 'Sportech Podcasts · Member Access',
  title: 'Sportech Podcasts',
  audience: 'Listeners, Athletes, Coaches & Sports-Tech Community Members',
  summary:
    'Join Sportech Podcasts to watch live broadcasts, studio video episodes, highlight clips, and participate in live Q&A discussions.',
  icon: Mic,
  requiredInfo: [
    'Full Name (displayed in community Q&A & listener profile)',
    'Email Address + Password (at least 12 characters, with confirmation) or Google Sign-In',
    'No Learner Focus field required — registered automatically as a Podcast Member',
    'Email Verification confirmation (or instant access with Google Sign-In)',
  ],
  rulesApplied: [
    'Separate platform registration from Sportech Education academies',
    'Signed-in Sportech Education learners can join Podcasts in 1 click using the same email',
    'Signing up in Sportech Podcasts alone does not auto-enroll you in Education academies',
  ],
  primaryCtaLabel: 'Join Sportech Podcasts',
};

const SHOP_APP_SPEC: UserAppSpec = {
  id: 'sportech-shop',
  appSection: 'shop',
  serviceId: 'code-academy',
  targetPlatform: 'sportech-shop',
  learnerFocus: 'Sportech Shop Athlete & Club Customer',
  eyebrow: 'Sportech Shop · Online Store',
  title: 'Sportech Shop',
  audience: 'Athletes, Coaches, Teams & Sports Institutions Across East Africa',
  summary:
    'Join Sportech Shop to order authentic sports footwear, match balls, wearables, recovery equipment, and club team kits.',
  icon: ShoppingBag,
  requiredInfo: [
    'Full Name (recipient name for dispatch & hub pickup receipts)',
    'Email Address + Password (at least 12 characters, with confirmation) or Google Sign-In',
    'Delivery address or hub pickup selection during checkout',
    'Email Verification confirmation (or instant access with Google Sign-In)',
  ],
  rulesApplied: [
    'Separate storefront registration from Sportech Education academies & Podcasts',
    'Signed-in Education or Podcast members can activate Shop access in 1 click',
    'Orders support Pickup Hubs across Kampala or nationwide Uganda courier delivery',
  ],
  primaryCtaLabel: 'Join Sportech Shop',
};

const FITNESS_APP_SPEC: UserAppSpec = {
  id: 'sportech-fitness',
  appSection: 'fitness',
  serviceId: 'code-academy',
  targetPlatform: 'sportech-fitness',
  learnerFocus: 'Sportech Fitness Member',
  eyebrow: 'Sportech Fitness · Training',
  title: 'Sportech Fitness',
  audience: 'Everyday People, Athletes, Teams, Schools & Clubs',
  summary: 'Join Sportech Fitness to train with programmes that our trainers checked, do fitness tests and follow your progress.',
  icon: Dumbbell,
  requiredInfo: [
    'Full Name',
    'Email Address + Password (at least 12 characters, with confirmation)',
    'Your date of birth, to know if a parent must agree first',
    'Email Verification confirmation',
  ],
  rulesApplied: [
    'Answer 7 health questions before your first training. We do not save the answers',
    'Some programmes are free, others are paid once. The first training day is free to try',
    'Under 18: a parent or guardian answers the health questions',
  ],
  primaryCtaLabel: 'Join Sportech Fitness',
};

const USER_MEMBERSHIP_RULES = [
  {
    number: '01',
    title: 'Separate Registration Per App',
    detail:
      'Sportech Education, Sportech Podcasts, Sportech Shop, and Sportech Fitness maintain separate app registrations (and each Education academy keeps its own isolated transcript). Joining one does not auto-enroll you in the others.',
  },
  {
    number: '02',
    title: 'One Verified Email Across All Apps',
    detail:
      'Users can use a single verified email address to join Sportech Education academies, Sportech Podcasts, Sportech Shop, and Sportech Fitness, switching or adding apps anytime with 1-Click Enroll.',
  },
  {
    number: '03',
    title: 'Required signup info & enrolment',
    detail:
      'Email/password registration requires Full Name, Email, Password (at least 12 characters, with confirmation), plus Learner Focus for Sportech Education, followed by inbox verification. Google Sign-In verifies immediately. Free courses open straight away; paid courses unlock once your payment is confirmed. New learners also get 7 days of free access to selected paid courses.',
  },
];

function normalizeTabId(slug?: string | null): MembershipAppTabId {
  const clean = (slug || '').trim().toLowerCase();
  if (clean === 'education' || clean === 'sportech-education') return 'education';
  if (clean === 'podcast' || clean === 'podcasts' || clean === 'sportech-podcast' || clean === 'sportech-podcasts') {
    return 'podcast';
  }
  if (clean === 'shop' || clean === 'sportech-shop') {
    return 'shop';
  }
  if (clean === 'fitness' || clean === 'sportech-fitness') return 'fitness';
  return 'all';
}

export const MembershipPortalView: React.FC<MembershipPortalViewProps> = ({
  isAdmin = false,
  initialSubTabSlug,
  onBackToOverview,
  onManageMembership,
  onEnterEducation,
  onEnterPodcast,
  onEnterShop,
  onSelectEducationTarget,
  openAuthModal,
}) => {
  const {
    user,
    profile,
    isEducator,
    requiresEmailVerification,
    isRegisteredForApp,
    registerForApp,
  } = useAuth();

  const canOpenFitness = useCanOpenFitness();
  const [selectedTab, setSelectedTab] = useState<MembershipAppTabId>(() =>
    normalizeTabId(initialSubTabSlug)
  );
  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    setSelectedTab(normalizeTabId(initialSubTabSlug));
  }, [initialSubTabSlug]);

  const showEducationSection = selectedTab === 'all' || selectedTab === 'education';
  const showPodcastSection = selectedTab === 'all' || selectedTab === 'podcast';
  const showShopSection = selectedTab === 'all' || selectedTab === 'shop';
  const showFitnessSection = canOpenFitness && (selectedTab === 'all' || selectedTab === 'fitness');

  const joinedAppsCount = useMemo(() => {
    if (!user || !profile) return 0;
    const academies: ServiceId[] = [
      'code-academy',
      'athlete-education',
      'coach-education',
      'referees-academy',
    ];
    let count = academies.filter((svc) => isRegisteredForApp(svc, 'sportech-education')).length;
    if (isRegisteredForApp('code-academy', 'sportech-podcast')) count += 1;
    if (isRegisteredForApp('code-academy', 'sportech-shop')) count += 1;
    if (canOpenFitness && isRegisteredForApp('code-academy', 'sportech-fitness')) count += 1;
    return count;
  }, [user, profile, isRegisteredForApp, canOpenFitness]);

  const canUserSelfEnroll =
    Boolean(user) && !isAdmin && !isEducator && !requiresEmailVerification;

  const handleOpenDestination = (spec: UserAppSpec) => {
    if (spec.targetPlatform === 'sportech-podcast') {
      onEnterPodcast?.();
      return;
    }
    if (spec.targetPlatform === 'sportech-shop') {
      onEnterShop?.();
      return;
    }
    if (spec.targetPlatform === 'sportech-fitness') {
      openFitnessPage();
      return;
    }
    if (onSelectEducationTarget) {
      onSelectEducationTarget(spec.serviceId);
      return;
    }
    onEnterEducation?.();
  };

  const handleJoinAction = async (spec: UserAppSpec) => {
    setFeedback(null);

    const alreadyJoined = Boolean(user && isRegisteredForApp(spec.serviceId, spec.targetPlatform));
    if (alreadyJoined) {
      handleOpenDestination(spec);
      return;
    }

    if (canUserSelfEnroll) {
      setEnrollingId(spec.id);
      try {
        await registerForApp(spec.serviceId, spec.learnerFocus, spec.targetPlatform);
        setFeedback({
          variant: 'success',
          title: `Joined ${spec.title}`,
          message:
            spec.targetPlatform === 'sportech-podcast'
              ? 'Your verified user account is now registered for Sportech Podcasts.'
              : spec.targetPlatform === 'sportech-shop'
              ? 'Your verified user account is now registered for Sportech Shop.'
              : spec.targetPlatform === 'sportech-fitness'
              ? 'Your verified user account is now registered for Sportech Fitness.'
              : `Your user account is now registered for ${spec.title} `,
        });
      } catch (err) {
        setFeedback({
          variant: 'error',
          title: `Could Not Join ${spec.title}`,
          message: getReadableErrorMessage(
            err,
            'Please verify your email or check your account before joining this app.'
          ),
        });
      } finally {
        setEnrollingId(null);
      }
      return;
    }

    openAuthModal?.('signup', spec.serviceId, 'learner', undefined, spec.targetPlatform);
  };

  const renderAppCard = (spec: UserAppSpec, fullWidth = false) => {
    const Icon = spec.icon;
    const isJoined =
      Boolean(user) &&
      !isAdmin &&
      !isEducator &&
      Boolean(isRegisteredForApp(spec.serviceId, spec.targetPlatform));
    const isEnrolling = enrollingId === spec.id;

    return (
      <article
        key={spec.id}
        className={`rounded-2xl bg-white border border-stone-200 p-6 sm:p-7 flex flex-col justify-between gap-6 ${
          fullWidth ? 'lg:col-span-2' : ''
        }`}
      >
        <div className="space-y-5">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#EEF2FF] text-[#245BFF] flex items-center justify-center shrink-0 mt-0.5">
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#245BFF]">
                <span>{spec.eyebrow}</span>
                {isJoined && (
                  <>
                    <span className="text-stone-300" aria-hidden="true">·</span>
                    <span className="text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Joined</span>
                    </span>
                  </>
                )}
              </div>
              <h4 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight leading-snug">
                {spec.title}
              </h4>
              <p className="text-xs font-semibold text-slate-500">{spec.audience}</p>
            </div>
          </div>

          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{spec.summary}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-stone-100">
            <div className="space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-900 flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[#245BFF]" />
                <span>Required Information</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                {spec.requiredInfo.map((req, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <Check className="w-3.5 h-3.5 text-[#245BFF] shrink-0 mt-0.5" />
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-700" />
                <span>App Rules</span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
                {spec.rulesApplied.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-slate-400 font-bold shrink-0">–</span>
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
          {isJoined ? (
            <button
              type="button"
              onClick={() => handleOpenDestination(spec)}
              className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Open {spec.title}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isEnrolling}
              onClick={() => handleJoinAction(spec)}
              className="px-4 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {isEnrolling ? (
                <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : canUserSelfEnroll ? (
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
              ) : null}
              <span>
                {isEnrolling
                  ? 'Joining...'
                  : canUserSelfEnroll
                  ? `1-Click Join ${spec.title.replace(/^Sportech\s+/i, '')}`
                  : spec.primaryCtaLabel}
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}

          {!user && openAuthModal && (
            <button
              type="button"
              onClick={() =>
                openAuthModal(
                  'signin',
                  spec.serviceId,
                  'learner',
                  undefined,
                  spec.targetPlatform
                )
              }
              className="text-xs font-bold text-slate-600 hover:text-[#245BFF] transition-colors cursor-pointer"
            >
              Already joined? Sign In
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <section className="pt-8 sm:pt-12 pb-16 sm:pb-20 bg-[#faf8f5] border-t border-stone-200 flex-1">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-10 sm:space-y-12">
        {/* MASTHEAD (SUB-SECTIONS SELECTED VIA EXPLORE MENU) */}
        <div className="border-b border-stone-200 pb-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-2 max-w-3xl">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#245BFF]">
                {onBackToOverview && (
                  <>
                    <button
                      type="button"
                      onClick={onBackToOverview}
                      className="inline-flex items-center gap-1 text-slate-600 hover:text-[#245BFF] transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Overview</span>
                    </button>
                    <span className="text-stone-300" aria-hidden="true">·</span>
                  </>
                )}
                <span>User App Membership</span>
                <span className="text-stone-300" aria-hidden="true">·</span>
                <span className="text-slate-600 tabular-nums">
                  {selectedTab === 'all'
                    ? `${canOpenFitness ? 4 : 3} Existing Apps`
                    : selectedTab === 'education'
                    ? 'Sportech Education'
                    : selectedTab === 'podcast'
                    ? 'Sportech Podcasts'
                    : selectedTab === 'shop'
                    ? 'Sportech Shop'
                    : 'Sportech Fitness'}
                </span>
              </div>

              <h2 className=" text-xl sm:text-3xl lg:text-4xl font-bold text-slate-950 leading-[1.14] tracking-[0.02em] line-clamp-2 text-balance">
                {selectedTab === 'education'
                  ? 'Join Sportech Education'
                  : selectedTab === 'podcast'
                  ? 'Join Sportech Podcasts'
                  : selectedTab === 'shop'
                  ? 'Join Sportech Shop'
                  : selectedTab === 'fitness'
                  ? 'Join Sportech Fitness'
                  : 'Choose Sportech Education, Podcasts, Shop or Fitness'}
              </h2>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Join the existing Sportech app you need as a user. Review the exact required signup fields and registration rules for Sportech Education, Sportech Podcasts, Sportech Shop, and Sportech Fitness below.
              </p>
            </div>

            {isAdmin && onManageMembership && (
              <button
                type="button"
                onClick={onManageMembership}
                className="self-start lg:self-auto px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit in Admin</span>
              </button>
            )}
          </div>
        </div>

        {/* SIGNED-IN USER MEMBERSHIP STATUS */}
        {user && !isAdmin && !isEducator && (
          <div className="p-5 sm:p-6 rounded-2xl bg-white border border-stone-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#245BFF]">
                <span>Your Active Membership</span>
                <span className="text-stone-300" aria-hidden="true">·</span>
                <span className="text-slate-600 tabular-nums">
                  {joinedAppsCount} of {canOpenFitness ? 7 : 6} Enrollments Active
                </span>
              </div>
              <p className="text-sm font-bold text-slate-950">
                {profile?.displayName || user.displayName || user.email}
                {user.email ? (
                  <span className="font-normal text-slate-500"> ({user.email})</span>
                ) : null}
              </p>
              <p className="text-xs text-slate-600">
                {requiresEmailVerification
                  ? 'Verify the link sent to your email inbox before entering your Sportech Education, Podcasts, Shop, or Fitness workspace.'
                  : 'You can add any remaining Sportech Education academy, Sportech Podcasts, Sportech Shop, or Sportech Fitness below in 1 click using this verified email.'}
              </p>
            </div>

            {requiresEmailVerification && openAuthModal && (
              <button
                type="button"
                onClick={() =>
                  openAuthModal('signin', 'code-academy', 'learner', undefined, 'sportech-education')
                }
                className="px-4 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Complete Email Verification</span>
              </button>
            )}
          </div>
        )}

        {feedback && (
          <PopupMessageNotice
            variant={feedback.variant}
            title={feedback.title}
            message={feedback.message}
            onDismiss={() => setFeedback(null)}
          />
        )}

        {/* SUB-SECTION 1: SPORTECH EDUCATION */}
        {showEducationSection && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                  Existing App 01 · User Learning Tracks
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                  Sportech Education
                </h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  Pick the specific Sportech Education academy track you want to join. Each academy maintains an isolated transcript. Free courses open straight away; paid courses unlock once your payment is confirmed.
                </p>
              </div>
              {onEnterEducation && (
                <button
                  type="button"
                  onClick={onEnterEducation}
                  className="self-start sm:self-auto text-xs font-bold text-[#245BFF] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Visit Sportech Education</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {EDUCATION_ACADEMY_SPECS.map((spec) => renderAppCard(spec))}
            </div>
          </div>
        )}

        {/* SUB-SECTION 2: SPORTECH PODCASTS */}
        {showPodcastSection && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                  Existing App 02 · Live Broadcasts &amp; Community
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                  Sportech Podcasts
                </h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  Join Sportech Podcasts with your Full Name and Email to access live YouTube broadcasts, full episodes, and live Q&amp;A.
                </p>
              </div>
              {onEnterPodcast && (
                <button
                  type="button"
                  onClick={onEnterPodcast}
                  className="self-start sm:self-auto text-xs font-bold text-[#245BFF] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Visit Sportech Podcasts</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {renderAppCard(PODCAST_APP_SPEC, true)}
            </div>
          </div>
        )}

        {/* SUB-SECTION 3: SPORTECH SHOP */}
        {showShopSection && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                  Existing App 03 · Commerce, Gear &amp; Club Kits
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                  Sportech Shop
                </h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  Order sports equipment, athlete tech, and institutional team kits for athletes, clubs, and schools.
                </p>
              </div>
              {onEnterShop && (
                <button
                  type="button"
                  onClick={onEnterShop}
                  className="self-start sm:self-auto text-xs font-bold text-[#245BFF] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <span>Visit Sportech Shop</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {renderAppCard(SHOP_APP_SPEC, true)}
            </div>
          </div>
        )}

        {/* SUB-SECTION 4: SPORTECH FITNESS (until it opens: its administrators only) */}
        {showFitnessSection && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-stone-200 pb-4">
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                  Existing App 04 · Training &amp; Fitness Tests
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">Sportech Fitness</h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  Training programmes with videos, and tests to follow your progress.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openFitnessPage()}
                className="self-start sm:self-auto text-xs font-bold text-[#245BFF] hover:underline inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Visit Sportech Fitness</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">{renderAppCard(FITNESS_APP_SPEC, true)}</div>
          </div>
        )}

        {/* USER MEMBERSHIP RULES REFERENCE */}
        <div className="rounded-2xl bg-white border border-stone-200 p-6 sm:p-8 space-y-6">
          <div className="space-y-1.5 max-w-3xl">
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
              Existing User Rules
            </div>
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight line-clamp-none">
              What Applies When Joining Sportech Education, Podcasts, Shop or Fitness
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Every user account follows these rules so your learning progress, podcast participation, store orders, and training stay verified and organized across all apps.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2 border-t border-stone-100">
            {USER_MEMBERSHIP_RULES.map((rule) => (
              <div key={rule.number} className="space-y-2 pt-2">
                <div className="text-lg font-extrabold text-[#245BFF] tabular-nums">
                  {rule.number}
                </div>
                <h4 className="text-sm font-extrabold text-slate-950 tracking-tight">
                  {rule.title}
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">{rule.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
