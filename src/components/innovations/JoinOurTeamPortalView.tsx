import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  Edit3,
  Layers,
  MapPin,
  Search,
  Send,
  X,
} from 'lucide-react';
import { CompanyEntry } from '../../types';
import { educationService } from '../../services/educationService';
import {
  CAREER_TRACK_SECTIONS,
  classifyCareerTrack,
} from '../../utils/companyDefaults';
import { useAuth } from '../../context/AuthContext';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { getReadableErrorMessage } from '../../firebase/errors';

export type JoinTeamSubTabId = 'all' | 'roles' | 'structure' | 'process';
type DepartmentKey = 'all' | 'engineering' | 'faculty' | 'media' | 'operations';

interface JoinOurTeamPortalViewProps {
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  initialSubTabSlug?: string | null;
  onSubTabChange?: (tabSlug: string) => void;
  onBackToOverview?: () => void;
  onManageRoles?: () => void;
}


function inferDepartment(entry: CompanyEntry): Exclude<DepartmentKey, 'all'> {
  const hay = `${entry.title} ${entry.subtitle || ''} ${entry.badgeLabel || ''} ${entry.metaText || ''} ${entry.summary}`.toLowerCase();
  if (
    hay.includes('engineer') ||
    hay.includes('software') ||
    hay.includes('developer') ||
    hay.includes('data') ||
    hay.includes('ui/ux') ||
    hay.includes('telemetry')
  ) {
    return 'engineering';
  }
  if (
    hay.includes('coach') ||
    hay.includes('referee') ||
    hay.includes('faculty') ||
    hay.includes('curriculum') ||
    hay.includes('educator') ||
    hay.includes('academy')
  ) {
    return 'faculty';
  }
  if (
    hay.includes('podcast') ||
    hay.includes('broadcast') ||
    hay.includes('media') ||
    hay.includes('video') ||
    hay.includes('editor')
  ) {
    return 'media';
  }
  return 'operations';
}

function getDepartmentLabel(dept: Exclude<DepartmentKey, 'all'>): string {
  switch (dept) {
    case 'engineering':
      return 'Product & Engineering';
    case 'faculty':
      return 'Education Faculty';
    case 'media':
      return 'Media & Podcasts';
    case 'operations':
      return 'Operations & Partnerships';
  }
}

function normalizeJoinTab(slug?: string | null): JoinTeamSubTabId {
  const clean = (slug || '').trim().toLowerCase();
  if (clean === 'roles' || clean === 'open-roles' || clean === 'careers') return 'roles';
  if (clean === 'structure' || clean === 'org-structure' || clean === 'teams') return 'structure';
  if (clean === 'process' || clean === 'culture' || clean === 'hiring') return 'process';
  return 'all';
}

export const JoinOurTeamPortalView: React.FC<JoinOurTeamPortalViewProps> = ({
  isAdmin = false,
  isSuperAdmin = false,
  initialSubTabSlug,
  onBackToOverview,
  onManageRoles,
}) => {
  const { user, profile } = useAuth();
  const [companyEntries, setCompanyEntries] = useState<CompanyEntry[]>([]);
  const [selectedSubTab, setSelectedSubTab] = useState<JoinTeamSubTabId>(() =>
    normalizeJoinTab(initialSubTabSlug)
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [activeBrief, setActiveBrief] = useState<CompanyEntry | null>(null);

  // Role Application Modal state
  const [applyingRoleTitle, setApplyingRoleTitle] = useState<string | null>(null);
  const [applicantName, setApplicantName] = useState(profile?.displayName || user?.displayName || '');
  const [applicantEmail, setApplicantEmail] = useState(user?.email || '');
  const [applicantPhone, setApplicantPhone] = useState('');
  const [applicantDivision, setApplicantDivision] = useState<string>('Product & Engineering');
  const [applicantPortfolio, setApplicantPortfolio] = useState('');
  const [applicantNote, setApplicantNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitFeedback, setSubmitFeedback] = useState<{
    variant: 'success' | 'error';
    title: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    const unsub = educationService.subscribeCompanyEntries(false, (list) => {
      setCompanyEntries(list);
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    setSelectedSubTab(normalizeJoinTab(initialSubTabSlug));
  }, [initialSubTabSlug]);

  useEffect(() => {
    if (!activeBrief && !applyingRoleTitle) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveBrief(null);
        setApplyingRoleTitle(null);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [activeBrief, applyingRoleTitle]);

  const openRoles = useMemo(() => {
    const liveJobs = companyEntries.filter(
      (entry) =>
        entry.publicationStatus !== 'draft' &&
        (entry.categoryId === 'cmp-cat-careers-jobs' ||
          entry.categorySlug.toLowerCase().includes('career') ||
          entry.categoryName.toLowerCase().includes('career'))
    );
    return [...liveJobs].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
  }, [companyEntries]);

  const filteredRoles = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return openRoles.filter((role) => {
      if (!q) return true;
      return (
        role.title.toLowerCase().includes(q) ||
        (role.subtitle || '').toLowerCase().includes(q) ||
        role.summary.toLowerCase().includes(q) ||
        (role.locationLabel || '').toLowerCase().includes(q) ||
        (role.badgeLabel || '').toLowerCase().includes(q)
      );
    });
  }, [openRoles, searchTerm]);

  const rolesByTrack = useMemo(
    () =>
      CAREER_TRACK_SECTIONS.map((track) => ({
        ...track,
        items: filteredRoles.filter((role) => classifyCareerTrack(role) === track.id),
      })),
    [filteredRoles]
  );

  const openApplicationModal = (roleTitle: string, dept?: Exclude<DepartmentKey, 'all'>) => {
    setSubmitFeedback(null);
    setApplyingRoleTitle(roleTitle);
    if (dept) {
      setApplicantDivision(getDepartmentLabel(dept));
    }
    if (!applicantName && (profile?.displayName || user?.displayName)) {
      setApplicantName(profile?.displayName || user?.displayName || '');
    }
    if (!applicantEmail && user?.email) {
      setApplicantEmail(user.email);
    }
  };

  const handleApplicationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitFeedback(null);

    if (!applicantName.trim()) {
      setSubmitFeedback({
        variant: 'error',
        title: 'Missing Name',
        message: 'Please provide your full name.',
      });
      return;
    }
    if (!applicantEmail.trim() || !applicantEmail.includes('@')) {
      setSubmitFeedback({
        variant: 'error',
        title: 'Invalid Email',
        message: 'Please enter a valid email address so our team leads can follow up.',
      });
      return;
    }
    if (!applicantNote.trim()) {
      setSubmitFeedback({
        variant: 'error',
        title: 'Missing Summary',
        message: 'Please include a short note on your relevant experience or interest.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const composedMessage = [
        `Role / Track: ${applyingRoleTitle || 'General Talent Application'}`,
        `Target Division: ${applicantDivision}`,
        applicantPortfolio.trim() ? `Portfolio / LinkedIn / Credentials: ${applicantPortfolio.trim()}` : '',
        '',
        applicantNote.trim(),
      ]
        .filter(Boolean)
        .join('\n');

      const res = await educationService.submitEnquiry({
        name: applicantName.trim(),
        email: applicantEmail.trim(),
        phone: applicantPhone.trim(),
        serviceId: 'sportech-innovations',
        subject: `Team Application: ${applyingRoleTitle || applicantDivision} (${applicantDivision})`,
        message: composedMessage,
      });

      if (!res.success) {
        setSubmitFeedback({
          variant: 'error',
          title: 'Submission Issue',
          message: res.message,
        });
        return;
      }

      setSubmitFeedback({
        variant: 'success',
        title: 'Application Submitted',
        message:
          'Your application has been routed to the Sportech Innovations division lead. Expect an initial response within 3–5 business days.',
      });
      setApplicantNote('');
      setApplicantPortfolio('');
    } catch (err) {
      setSubmitFeedback({
        variant: 'error',
        title: 'Submission Failed',
        message: getReadableErrorMessage(err, 'Could not submit your application. Please try again.'),
      });
    } finally {
      setSubmitting(false);
    }
  };

  const showStructure = selectedSubTab === 'all' || selectedSubTab === 'structure';
  const showRoles = selectedSubTab === 'all' || selectedSubTab === 'roles';
  const showProcess = selectedSubTab === 'all' || selectedSubTab === 'process';

  return (
    <section className="pt-8 sm:pt-12 pb-16 sm:pb-20 bg-[#faf8f5] border-t border-stone-200 flex-1">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 space-y-12 sm:space-y-14">
        {/* MASTHEAD (SUB-SECTIONS SELECTED VIA EXPLORE MENU ONLY) */}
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
                <span>Careers &amp; Opportunities</span>
                <span className="text-stone-300" aria-hidden="true">·</span>
                <span className="text-slate-600 tabular-nums">
                  {openRoles.length} {openRoles.length === 1 ? 'Open Role' : 'Open Roles'}
                </span>
              </div>

              <h2 className="font-['Azonix'] text-xl sm:text-3xl lg:text-4xl font-bold text-slate-950 leading-[1.14] tracking-[0.02em] line-clamp-2 text-balance">
                Join Our Team
              </h2>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Open positions, internships, and volunteering listings published by Sportech Innovations.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => openApplicationModal('General Talent Application')}
                className="px-4 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit General Application</span>
              </button>

              {(isAdmin || isSuperAdmin) && onManageRoles && (
                <button
                  type="button"
                  onClick={onManageRoles}
                  className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit Roles in Admin</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* LIVE OPEN POSITIONS & CAREER TRACKS (JOBS, INTERNSHIP, VOLUNTEERING) */}
        {(showRoles || showStructure || showProcess) && (
          <div className="space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-stone-200 pb-5">
              <div className="space-y-1 max-w-2xl">
                <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                  Jobs · Internship · Volunteering
                </div>
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                  Current Opportunities
                </h3>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search jobs, internships, volunteering..."
                  aria-label="Search open positions"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
                />
              </div>
            </div>

            {filteredRoles.length === 0 ? (
              <div className="p-10 rounded-2xl bg-white border border-stone-200 text-center space-y-3">
                <Briefcase className="w-8 h-8 text-slate-300 mx-auto" />
                <h4 className="text-base font-bold text-slate-950">
                  {searchTerm
                    ? `No opportunities match "${searchTerm}"`
                    : 'No Open Roles Published Yet'}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
                  {searchTerm
                    ? 'Clear your search filter or submit a general application.'
                    : 'Admins can publish Jobs, Internships, and Volunteering openings in the Company / Careers CMS, or you can submit a general application.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  {searchTerm && (
                    <button
                      type="button"
                      onClick={() => setSearchTerm('')}
                      className="px-4 py-2 rounded-lg border border-stone-200 bg-[#faf8f5] text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      Clear Search
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openApplicationModal('General Talent Application')}
                    className="px-4 py-2 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold cursor-pointer"
                  >
                    Submit General Application
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-10">
                {rolesByTrack.filter((track) => track.items.length > 0).map((track) => (
                  <div key={track.id} className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-stone-200 pb-3">
                      <div className="space-y-0.5">
                        <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#245BFF]">
                          {track.eyebrow}
                        </div>
                        <h4 className="text-lg sm:text-xl font-extrabold text-slate-950 tracking-tight">
                          {track.label}
                        </h4>
                        <p className="text-xs sm:text-sm text-slate-600">{track.description}</p>
                      </div>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums shrink-0">
                        {track.items.length} {track.items.length === 1 ? 'Listing' : 'Listings'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {track.items.map((role) => {
                        const deptKey = inferDepartment(role);
                        return (
                          <article
                            key={role.id}
                            className="rounded-2xl bg-white border border-stone-200 p-6 flex flex-col justify-between gap-5"
                          >
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#245BFF]">
                                <span>{getDepartmentLabel(deptKey)}</span>
                                {role.badgeLabel && (
                                  <>
                                    <span className="text-stone-300" aria-hidden="true">·</span>
                                    <span className="text-slate-600">{role.badgeLabel}</span>
                                  </>
                                )}
                                {role.locationLabel && (
                                  <>
                                    <span className="text-stone-300" aria-hidden="true">·</span>
                                    <span className="text-slate-500">{role.locationLabel}</span>
                                  </>
                                )}
                              </div>

                              <div>
                                <h5
                                  onClick={() => setActiveBrief(role)}
                                  className="text-lg font-extrabold text-slate-950 tracking-tight leading-snug cursor-pointer hover:text-[#245BFF] transition-colors"
                                >
                                  {role.title}
                                </h5>
                                {role.subtitle && (
                                  <p className="text-xs font-semibold text-slate-500 mt-0.5">
                                    {role.subtitle}
                                  </p>
                                )}
                              </div>

                              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                                {role.summary}
                              </p>

                              {Array.isArray(role.highlights) && role.highlights.length > 0 && (
                                <ul className="space-y-1.5 pt-3 border-t border-stone-100 text-xs text-slate-600">
                                  {role.highlights.slice(0, 3).map((hl, hIdx) => (
                                    <li key={hIdx} className="flex items-start gap-2">
                                      <span className="text-[#245BFF] font-bold shrink-0">–</span>
                                      <span>{hl}</span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>

                            <div className="pt-4 border-t border-stone-100 flex flex-wrap items-center justify-between gap-3">
                              <button
                                type="button"
                                onClick={() => setActiveBrief(role)}
                                className="text-xs font-bold text-slate-700 hover:text-[#245BFF] inline-flex items-center gap-1 cursor-pointer transition-colors"
                              >
                                <span>Role Specification</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>

                              <button
                                type="button"
                                onClick={() => openApplicationModal(role.title, deptKey)}
                                className="px-4 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <span>{role.ctaLabel || 'Apply for Role'}</span>
                                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* FULL ROLE SPECIFICATION MODAL */}
      {activeBrief && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeBrief.title}
          onClick={() => setActiveBrief(null)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden my-auto max-h-[90dvh] flex flex-col"
          >
            <div className="p-6 sm:p-7 border-b border-stone-200 flex items-start justify-between gap-4 bg-[#faf8f5]">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#245BFF]">
                  <span>{getDepartmentLabel(inferDepartment(activeBrief))}</span>
                  {activeBrief.badgeLabel && (
                    <>
                      <span className="text-stone-300" aria-hidden="true">·</span>
                      <span className="text-slate-600">{activeBrief.badgeLabel}</span>
                    </>
                  )}
                </div>
                <h3 className="text-xl font-extrabold text-slate-950 tracking-tight leading-snug">
                  {activeBrief.title}
                </h3>
                {activeBrief.locationLabel && (
                  <p className="text-xs text-slate-500 flex items-center gap-1.5 pt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-[#245BFF]" />
                    <span>{activeBrief.locationLabel}</span>
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveBrief(null)}
                aria-label="Close role specification"
                className="w-8 h-8 rounded-lg bg-white border border-stone-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 sm:p-7 overflow-y-auto space-y-5">
              <div className="space-y-3 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {activeBrief.body || activeBrief.summary}
              </div>

              {Array.isArray(activeBrief.highlights) && activeBrief.highlights.length > 0 && (
                <div className="p-4 rounded-xl bg-[#faf8f5] border border-stone-200 space-y-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-slate-700 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-[#245BFF]" />
                    <span>Role Expectations &amp; Qualifications</span>
                  </div>
                  <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                    {activeBrief.highlights.map((hl, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="w-3.5 h-3.5 text-[#245BFF] shrink-0 mt-0.5" />
                        <span>{hl}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setActiveBrief(null)}
                  className="px-4 py-2 rounded-lg border border-stone-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const roleTitle = activeBrief.title;
                    const dept = inferDepartment(activeBrief);
                    setActiveBrief(null);
                    openApplicationModal(roleTitle, dept);
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Apply for This Role</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STRUCTURED TEAM APPLICATION MODAL */}
      {applyingRoleTitle && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Apply: ${applyingRoleTitle}`}
          onClick={() => setApplyingRoleTitle(null)}
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col"
          >
            <div className="p-5 sm:p-6 border-b border-stone-200 bg-[#faf8f5] flex items-start justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#245BFF]">
                  Sportech Innovations Application
                </div>
                <h3 className="text-lg font-extrabold text-slate-950 tracking-tight leading-snug">
                  {applyingRoleTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setApplyingRoleTitle(null)}
                aria-label="Close application form"
                className="w-8 h-8 rounded-lg bg-white border border-stone-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {submitFeedback && (
                <PopupMessageNotice
                  variant={submitFeedback.variant}
                  title={submitFeedback.title}
                  message={submitFeedback.message}
                  onDismiss={() => setSubmitFeedback(null)}
                />
              )}

              {submitFeedback?.variant === 'success' ? (
                <div className="py-4 text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                  <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                    Your details are saved in the Sportech Innovations recruitment queue. You can close this window anytime.
                  </p>
                  <button
                    type="button"
                    onClick={() => setApplyingRoleTitle(null)}
                    className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form noValidate onSubmit={handleApplicationSubmit} className="space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={applicantName}
                        onChange={(e) => setApplicantName(e.target.value)}
                        placeholder="Enter your full name"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={applicantEmail}
                        onChange={(e) => setApplicantEmail(e.target.value)}
                        placeholder="you@domain.com"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone / WhatsApp
                      </label>
                      <input
                        type="text"
                        value={applicantPhone}
                        onChange={(e) => setApplicantPhone(e.target.value)}
                        placeholder="Phone or WhatsApp number"
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Functional Division *
                      </label>
                      <select
                        value={applicantDivision}
                        onChange={(e) => setApplicantDivision(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
                      >
                        <option value="Product & Engineering">Product &amp; Engineering</option>
                        <option value="Education Faculty">Education Faculty</option>
                        <option value="Media & Podcasts">Media &amp; Podcasts</option>
                        <option value="Operations & Partnerships">Operations &amp; Partnerships</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Portfolio, GitHub, LinkedIn, or Coaching License Link
                    </label>
                    <input
                      type="text"
                      value={applicantPortfolio}
                      onChange={(e) => setApplicantPortfolio(e.target.value)}
                      placeholder="https://github.com/... or CAF/FIFA/Coaching credential ref"
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Relevant Experience &amp; Why This Division *
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={applicantNote}
                      onChange={(e) => setApplicantNote(e.target.value)}
                      placeholder="Share your domain background, key projects or cohorts you have led, and availability..."
                      className="w-full px-3 py-2 rounded-xl border border-stone-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF] resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Send className="w-3.5 h-3.5" />
                        <span>Submit Application to Division Lead</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
