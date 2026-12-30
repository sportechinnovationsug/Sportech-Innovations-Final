import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  Info,
  ShieldCheck,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import {
  PreLectureQACheckItem,
  ResolvedCurriculumBrief,
  SourcedQualityItem,
  buildPreLectureQAChecklist,
  formatLevelTag,
} from '../../utils/curriculumQuality';

interface EducatorLectureQualityNoticeProps {
  mode: 'video_upload' | 'live_lecture' | 'unit_video';
  brief: ResolvedCurriculumBrief;
  checkedItemIds: string[];
  onCheckedItemsChange: (ids: string[]) => void;
  requireConfirmation?: boolean;
  compact?: boolean;
  defaultExpandedBrief?: boolean;
  highlightError?: boolean;
}

const DimensionBlock: React.FC<{
  title: string;
  items: SourcedQualityItem[];
  emptyText: string;
  accent?: 'slate' | 'amber';
}> = ({ title, items, emptyText, accent = 'slate' }) => (
  <div
    className={`rounded-lg border p-3 ${
      accent === 'amber'
        ? 'border-amber-200 bg-amber-50/60'
        : 'border-slate-200 bg-white'
    }`}
  >
    <div className="flex items-center justify-between gap-2 mb-1.5">
      <h5 className="text-xs font-bold text-slate-900">{title}</h5>
      <span className="text-[11px] text-slate-500">{items.length} item(s)</span>
    </div>
    {items.length === 0 ? (
      <p className="text-[11px] text-slate-500 italic">{emptyText}</p>
    ) : (
      <ul className="space-y-1.5">
        {items.map((item, idx) => (
          <li key={`${title}_${idx}`} className="text-xs text-slate-800 leading-snug">
            <span>• {item.text}</span>{' '}
            <span className="text-[10px] font-medium text-slate-500">
              [{formatLevelTag(item.sourceLevel)}: {item.sourceTitle}]
            </span>
          </li>
        ))}
      </ul>
    )}
  </div>
);

export const EducatorLectureQualityNotice: React.FC<EducatorLectureQualityNoticeProps> = ({
  mode,
  brief,
  checkedItemIds,
  onCheckedItemsChange,
  requireConfirmation = true,
  compact = false,
  defaultExpandedBrief = true,
  highlightError = false,
}) => {
  const [showBriefDetails, setShowBriefDetails] = useState(defaultExpandedBrief);

  const checklist: PreLectureQACheckItem[] = useMemo(
    () => buildPreLectureQAChecklist({ mode, brief }),
    [mode, brief]
  );

  const requiredIds = useMemo(
    () => checklist.filter((item) => item.required).map((item) => item.id),
    [checklist]
  );

  const confirmedCount = requiredIds.filter((id) => checkedItemIds.includes(id)).length;
  const allConfirmed = requiredIds.length > 0 && confirmedCount === requiredIds.length;

  const toggleItem = (id: string) => {
    if (checkedItemIds.includes(id)) {
      onCheckedItemsChange(checkedItemIds.filter((entry) => entry !== id));
    } else {
      onCheckedItemsChange([...checkedItemIds, id]);
    }
  };

  const handleToggleAll = () => {
    if (allConfirmed) {
      onCheckedItemsChange([]);
    } else {
      onCheckedItemsChange(checklist.map((item) => item.id));
    }
  };

  const modeHeadline =
    mode === 'live_lecture'
      ? 'Pre-Live Lecture Quality & Curriculum Notice'
      : mode === 'unit_video'
      ? 'Pre-Upload Module Video Quality & Curriculum Notice'
      : 'Pre-Upload Video Lecture Quality & Curriculum Notice';

  return (
    <div
      className={`rounded-xl border font-sans transition-colors ${
        highlightError && !allConfirmed
          ? 'border-rose-400 bg-rose-50/70'
          : allConfirmed
          ? 'border-emerald-300 bg-emerald-50/40'
          : 'border-amber-300 bg-amber-50/60'
      } ${compact ? 'p-3.5' : 'p-4'}`}
    >
      {/* Notification Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          <div
            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
              allConfirmed
                ? 'border-emerald-200 bg-emerald-100 text-emerald-800'
                : 'border-amber-200 bg-amber-100 text-amber-800'
            }`}
          >
            {allConfirmed ? (
              <ShieldCheck className="w-4 h-4" />
            ) : (
              <BellRing className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-bold text-slate-900">{modeHeadline}</h4>
              <span className="text-xs font-semibold text-slate-600">
                · {confirmedCount} of {requiredIds.length} QA checks confirmed
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-700 leading-relaxed">
              Target Scope: <strong className="text-slate-900">{brief.scopePath}</strong>
            </p>
            <p className="mt-0.5 text-[11px] text-slate-600">
              Quality Assurance Reminder: Align your explanation, visual aids, practical demonstrations, and pacing with the Admin&apos;s authored &ldquo;About&rdquo;, learning outcomes, competences, and tools below so the delivered lesson fits the topic cleanly.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowBriefDetails((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0"
        >
          {showBriefDetails ? 'Hide Curriculum Brief' : 'View Curriculum Brief'}
          {showBriefDetails ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
        </button>
      </div>

      {/* Missing Admin Spec Advisory */}
      {brief.completeness.missingAdminSpecs.length > 0 && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-white/90 px-3 py-2 text-[11px] text-amber-900">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0 text-amber-700" />
          <div>
            <span className="font-semibold">Admin Curriculum Advisory:</span>{' '}
            {brief.completeness.missingAdminSpecs.join(', ')}{' '}
            {brief.completeness.missingAdminSpecs.length === 1 ? 'has' : 'have'} not yet been explicitly filled for this exact node. Apply general Course/Module guidance and Sportech QA delivery standards during your lecture.
          </div>
        </div>
      )}

      {/* Detailed Cascaded Brief */}
      {showBriefDetails && (
        <div className="mt-3 space-y-2.5">
          {brief.aggregated.aboutSummaries.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <h5 className="text-xs font-bold text-slate-900 mb-1.5">
                &ldquo;About&rdquo; This Course / Module / Topic / Subtopic
              </h5>
              <div className="space-y-1.5">
                {brief.aggregated.aboutSummaries.map((summary, idx) => (
                  <div key={`${summary.level}_${idx}`} className="text-xs text-slate-700 leading-relaxed">
                    <span className="font-semibold text-slate-900">
                      {formatLevelTag(summary.level)} ({summary.title}):
                    </span>{' '}
                    {summary.text}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className={`grid gap-2.5 ${compact ? 'grid-cols-1' : 'grid-cols-1 md:grid-cols-2'}`}>
            <DimensionBlock
              title="Learning Outcomes (Must Be Achieved)"
              items={brief.aggregated.learningOutcomes}
              emptyText="No explicit outcomes entered yet — open by stating 2-3 clear learner outcomes for this topic."
            />
            <DimensionBlock
              title="Core Competences (Applied Skills)"
              items={brief.aggregated.competences}
              emptyText="No explicit competences listed — focus on practical, real-world skill demonstration."
            />
            <DimensionBlock
              title="Required Learning Tools & Aids"
              items={brief.aggregated.learningTools}
              emptyText="No specific tools listed — ensure clean audio, visual diagrams/slides, or kit props are prepared."
            />
            <DimensionBlock
              title="Pedagogical Delivery Methods"
              items={brief.aggregated.pedagogicalMethods}
              emptyText="Use structured scaffolding: hook -> demonstration -> worked example -> recap."
            />
            <DimensionBlock
              title="Formative Checks & Mastery Evidence"
              items={brief.aggregated.assessmentCriteria}
              emptyText="Include at least 1 check-for-understanding question or reflection prompt in the video."
            />
            <DimensionBlock
              title="Prerequisites & Prior Knowledge"
              items={brief.aggregated.prerequisites}
              emptyText="Briefly orient learners on what prior concepts this lecture builds upon."
            />
          </div>

          {brief.aggregated.qualityWatchpoints.length > 0 && (
            <DimensionBlock
              title="QA Watchpoints, Safety Notes & Common Misconceptions"
              items={brief.aggregated.qualityWatchpoints}
              emptyText=""
              accent="amber"
            />
          )}
        </div>
      )}

      {/* Interactive Pre-Delivery QA Readiness Checklist */}
      {requireConfirmation && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <ClipboardCheck className="w-4 h-4 text-indigo-600" />
              <span>Educator &amp; QA Lesson Readiness Confirmation</span>
            </div>
            <button
              type="button"
              onClick={handleToggleAll}
              className="text-[11px] font-semibold text-indigo-700 hover:underline"
            >
              {allConfirmed ? 'Uncheck All' : 'Confirm All QA Checks'}
            </button>
          </div>

          <div className="space-y-2">
            {checklist.map((item) => {
              const checked = checkedItemIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleItem(item.id)}
                  className={`w-full flex items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                    checked
                      ? 'border-emerald-200 bg-emerald-50/70'
                      : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                    <div className="text-[11px] text-slate-600 leading-snug mt-0.5">
                      {item.detail}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {highlightError && !allConfirmed && (
            <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-rose-700">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Please review the curriculum &ldquo;About&rdquo; specs above and tick all {requiredIds.length} QA readiness checks before proceeding.
              </span>
            </div>
          )}

          {allConfirmed && (
            <div className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                QA Readiness Confirmed — lecture plan matches the assigned topic&apos;s outcomes, competences, and tools.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface PreBroadcastQANotificationModalProps {
  isOpen: boolean;
  title: string;
  subtitle?: string;
  brief: ResolvedCurriculumBrief;
  confirmLabel: string;
  externalActionHref?: string;
  submitting?: boolean;
  onConfirm: (checkedItems: string[]) => void | Promise<void>;
  onCancel: () => void;
}

export const PreBroadcastQANotificationModal: React.FC<PreBroadcastQANotificationModalProps> = ({
  isOpen,
  title,
  subtitle,
  brief,
  confirmLabel,
  externalActionHref,
  submitting = false,
  onConfirm,
  onCancel,
}) => {
  const [checkedItemIds, setCheckedItemIds] = useState<string[]>([]);
  const [attemptedConfirm, setAttemptedConfirm] = useState(false);

  const checklist = useMemo(
    () => buildPreLectureQAChecklist({ mode: 'live_lecture', brief }),
    [brief]
  );

  const requiredIds = useMemo(
    () => checklist.filter((i) => i.required).map((i) => i.id),
    [checklist]
  );

  const allConfirmed =
    requiredIds.length > 0 && requiredIds.every((id) => checkedItemIds.includes(id));

  if (!isOpen) return null;

  const handleConfirmClick = () => {
    if (!allConfirmed) {
      setAttemptedConfirm(true);
      return;
    }
    void onConfirm(checkedItemIds);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4 font-sans">
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-900 px-5 py-4 text-white">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-300">
              <Wrench className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">{title}</h3>
              {subtitle && <p className="mt-0.5 text-xs text-slate-300">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Close QA gate modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <EducatorLectureQualityNotice
            mode="live_lecture"
            brief={brief}
            checkedItemIds={checkedItemIds}
            onCheckedItemsChange={setCheckedItemIds}
            requireConfirmation
            defaultExpandedBrief
            highlightError={attemptedConfirm}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <p className="text-xs text-slate-600">
            {allConfirmed
              ? 'Ready to launch live lecture with recorded QA alignment.'
              : 'Complete all QA readiness checks above to unlock live delivery.'}
          </p>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onCancel}
              disabled={submitting}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
            >
              Cancel
            </button>

            {externalActionHref && allConfirmed ? (
              <a
                href={externalActionHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  void onConfirm(checkedItemIds);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                {confirmLabel}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <button
                type="button"
                onClick={handleConfirmClick}
                disabled={submitting}
                className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white transition-colors disabled:opacity-60 ${
                  allConfirmed
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-slate-700 hover:bg-slate-800'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                {submitting ? 'Starting...' : confirmLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
