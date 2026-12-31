import React from 'react';
import { CheckCircle2, ClipboardCheck, Clock, FileCheck, HelpCircle, Lock } from 'lucide-react';
import type { LearningMaterial, Submission } from '../../types';
import type { ModuleTask } from '../../utils/studyParts';
import { isGradeApprovedForLearner, isGradeRevisionApproved } from '../../utils/approvalHelpers';
import { safeFormatDate } from '../../utils/safeHelpers';

const KIND: Record<string, string> = { quiz: 'Quiz', test: 'Test', project: 'Project', assignment: 'Assignment', question: 'Question' };

/** The assessment of a whole module. It stands beside the sub-modules and opens when all of them are complete. */
export const ModuleAssessmentPanel: React.FC<{
  /** "Module 1: Communication Skills" */
  heading: string;
  parts: number;
  task: ModuleTask;
  submissions: Submission[];
  userId?: string;
  onOpen: (material: LearningMaterial) => void;
}> = ({ heading, parts, task, submissions, userId, onOpen }) => (
  <div className="space-y-5">
    <div className="space-y-2">
      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[13px] font-semibold text-[#245BFF]">
        <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Whole module
      </span>
      <h3 className="text-[24px] font-extrabold leading-tight tracking-tight text-black sm:text-[30px]">Module assessment</h3>
      <p className="max-w-[70ch] text-[15px] leading-relaxed text-[#5E6168]">
        {heading}. It covers {parts === 1 ? 'the sub-module' : `all ${parts} sub-modules`} of this module.
      </p>
    </div>
    {!task.isOpen && (
      <p className="flex items-start gap-2 rounded-[14px] border border-[#E2E2DC] bg-[#F7F7F3] p-4 text-[14px] text-[#3A3D44]" role="status">
        <Lock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        Complete every sub-module of this module first. Then this opens.
      </p>
    )}
    <ul className="space-y-3">
      {task.tasks.map((m) => {
        const sub = submissions.find((s) => s.materialId === m.id && (!userId || s.userId === userId));
        const marks = sub && isGradeApprovedForLearner(sub);
        return (
          <li key={m.id} className="space-y-3 rounded-[18px] border border-[#E2E2DC] bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-[#245BFF]">{KIND[m.type] || 'Assessment'}</p>
                <h4 className="wrap-break-word text-[17px] font-bold leading-snug text-black">{m.title}</h4>
              </div>
              <span className="shrink-0 text-[14px] font-semibold text-black">{m.totalPoints || 100} marks</span>
            </div>
            {(m.description || m.content) && task.isOpen && (
              <p className="max-w-[70ch] whitespace-pre-line wrap-break-word text-[15px] leading-relaxed text-[#3A3D44]">{m.content || m.description}</p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[14px] text-[#5E6168]">
                {sub ? (
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-800">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {marks ? `Marked: ${sub.score} of ${sub.maxScore}` : isGradeRevisionApproved(sub) ? 'Revision Requested' : 'Handed in'}
                  </span>
                ) : m.dueDate ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    Due {safeFormatDate(m.dueDate, 'en-GB')}
                  </span>
                ) : (
                  'Not handed in yet'
                )}
              </span>
              <button
                type="button"
                disabled={!task.isOpen}
                onClick={() => onOpen(m)}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-[12px] px-4 text-[14px] font-semibold ${
                  !task.isOpen
                    ? 'cursor-not-allowed bg-[#E9E9E4] text-[#5E6168]'
                    : sub
                    ? 'cursor-pointer border border-[#E2E2DC] bg-white text-black hover:bg-[#F3F3EF]'
                    : 'cursor-pointer bg-[#245BFF] text-white hover:bg-[#1A46D6]'
                }`}
              >
                {!task.isOpen ? <Lock className="h-4 w-4" aria-hidden="true" /> : m.type === 'quiz' ? <HelpCircle className="h-4 w-4" aria-hidden="true" /> : <FileCheck className="h-4 w-4" aria-hidden="true" />}
                {!task.isOpen ? 'Locked' : sub ? (m.type === 'quiz' ? 'Take the quiz again' : 'View or hand in again') : m.type === 'quiz' ? 'Take Quiz' : 'Submit Task'}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  </div>
);
