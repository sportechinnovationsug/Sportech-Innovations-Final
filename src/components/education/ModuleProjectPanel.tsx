import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileCheck, Hammer } from 'lucide-react';
import type { LearningMaterial } from '../../types';
import { getReadableErrorMessage } from '../../firebase/errors';
import { useReadingLook } from '../../hooks/useReadingLook';
import { isGradeApprovedForLearner, isGradeRevisionApproved } from '../../utils/approvalHelpers';
import { PROJECT_MARKS, PROJECTS_PER_MODULE, markingLines, readProject, type ModuleProject } from '../../utils/moduleProjects';
import { MarkingResult } from './MarkingResult';
import { NoteText } from './NoteText';

/** The text of a project, in the size of letters that the reader chose for the notes. */
export const ProjectTextView: React.FC<{ text: string }> = ({ text }) => {
  const [look] = useReadingLook();
  return <div className={`max-w-[70ch] space-y-3 text-black ${look.size === 'large' ? 'text-[21px] leading-[1.7]' : 'text-[16px] leading-relaxed'}`}><NoteText text={text} look={{ ...look, paper: 'white' }} /></div>;
};

const Marking: React.FC<{ max: number; kind?: 'project' | 'training' }> = ({ max, kind }) => (
  <details className="rounded-[18px] border border-[#E2E2DC] bg-[#F7F7F3] p-4 sm:p-5">
    <summary className="flex min-h-[28px] cursor-pointer items-center text-[16px] font-bold text-black">How the {max} marks are given</summary>
    <ul className="mt-3 divide-y divide-[#E2E2DC]">
      {markingLines(max, kind).map((m) => (
        <li key={m.label} className="flex items-baseline justify-between gap-4 py-2 text-[15px] text-black">
          <span className="min-w-0">{m.label}{m.by && <span className="block text-[14px] text-[#5E6168]">{m.by}</span>}</span>
          <strong className="shrink-0">{m.marks}</strong>
        </li>
      ))}
    </ul>
  </details>
);

const plain = 'inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] border border-[#E2E2DC] bg-white px-4 text-[15px] font-semibold text-black hover:bg-[#F3F3EF] disabled:cursor-wait disabled:opacity-60';
const strong = 'inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[12px] bg-[#245BFF] px-4 text-[15px] font-semibold text-white hover:bg-[#1A46D6] disabled:cursor-wait disabled:opacity-60';

/** The learner chooses one of the five projects of a module, reads what to do, and hands it in. */
export const ModuleProjectPanel: React.FC<{
  /** "Module 1: Communication Skills" */
  heading: string;
  project: ModuleProject;
  /** Industrial training has a marking sheet of its own. */
  isTraining?: boolean;
  /** The letter for the workplace, before the training. */
  letter?: React.ReactNode;
  onChoose: (material: LearningMaterial) => Promise<void>;
  onOpen: (material: LearningMaterial) => void;
}> = ({ heading, project, isTraining, letter, onChoose, onOpen }) => {
  const { projects, chosen, submission } = project;
  // The project is the whole module in ICT Project, training and the final project.
  const max = (chosen || projects[0])?.totalPoints || PROJECT_MARKS;
  const [isChanging, setIsChanging] = useState(false);
  const [openId, setOpenId] = useState('');
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const top = useRef<HTMLHeadingElement>(null);
  const picked = useRef(false);
  const showList = !chosen || (isChanging && !submission);

  useEffect(() => {
    // After a choice the list goes away, so the reader goes to the top of the chosen project.
    if (showList || !picked.current) return;
    picked.current = false;
    top.current?.focus({ preventScroll: true });
    top.current?.scrollIntoView({ block: 'start' });
  }, [showList]);

  const choose = async (m: LearningMaterial) => {
    setBusy(m.id);
    setProblem('');
    try {
      picked.current = true;
      await onChoose(m);
      setIsChanging(false);
    } catch (err) {
      picked.current = false;
      setProblem(getReadableErrorMessage(err, 'Your choice could not be saved. Please try again.'));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF2FF] px-2.5 py-1 text-[13px] font-semibold text-[#245BFF]">
          <Hammer className="h-3.5 w-3.5" aria-hidden="true" />
          {max >= 100 ? 'All 100 marks of this module' : `${max} of the 100 marks`}
        </span>
        <h3 ref={top} tabIndex={-1} className="scroll-mt-24 text-[24px] font-extrabold leading-tight tracking-tight text-black outline-none sm:text-[30px]">Module project</h3>
        <p className="max-w-[70ch] text-[15px] leading-relaxed text-[#5E6168]">
          {heading}. {showList ? `Choose one of these ${PROJECTS_PER_MODULE} projects. You can start now and work on it while you study. You can change your choice until you hand it in.` : 'This is the project you chose.'}
        </p>
      </div>

      {!submission && letter}

      {problem && <p role="alert" className="rounded-[14px] border border-red-200 bg-red-50 p-4 text-[15px] text-red-800">{problem}</p>}

      {showList ? (
        <>
          <ol className="space-y-3">
            {projects.map((m, i) => {
              const isOpen = openId === m.id;
              const isMine = chosen?.id === m.id;
              return (
                <li key={m.id} className={`space-y-3 rounded-[18px] border bg-white p-4 sm:p-5 ${isMine ? 'border-[#245BFF]' : 'border-[#E2E2DC]'}`}>
                  <p className="text-[14px] font-semibold text-[#245BFF]">Project {i + 1}{isMine ? ', your choice now' : ''}</p>
                  <h4 className="wrap-break-word text-[19px] font-bold leading-snug text-black">{m.title}</h4>
                  {isOpen ? <ProjectTextView text={m.content || m.description} /> : <p className="max-w-[70ch] whitespace-pre-line wrap-break-word text-[16px] leading-relaxed text-[#3A3D44]">{readProject(m.content).situation || m.description}</p>}
                  <div className="flex flex-wrap gap-2">
                    <button type="button" aria-expanded={isOpen} aria-label={`${isOpen ? 'Close' : 'See the whole project'}: ${m.title}`} onClick={() => setOpenId(isOpen ? '' : m.id)} className={plain}>
                      {isOpen ? 'Close' : 'See the whole project'}
                    </button>
                    {!isMine && (
                      <button type="button" disabled={Boolean(busy)} aria-label={`Choose this project: ${m.title}`} onClick={() => void choose(m)} className={strong}>
                        {busy === m.id ? 'One moment…' : 'Choose this project'}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          {isChanging && <button type="button" onClick={() => setIsChanging(false)} className={plain}>Keep my project</button>}
        </>
      ) : (
        <div className="space-y-4 rounded-[18px] border border-[#245BFF] bg-white p-4 sm:p-5">
          <h4 className="wrap-break-word text-[20px] font-bold leading-snug text-black">{chosen!.title}</h4>
          <ProjectTextView text={chosen!.content || chosen!.description} />
          {submission && (
            <p className="flex items-center gap-2 text-[15px] font-semibold text-emerald-800" role="status">
              <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
              {isGradeApprovedForLearner(submission) ? `Marked: ${submission.score} of ${submission.maxScore}` : isGradeRevisionApproved(submission) ? 'Your educator asked for changes' : 'Handed in. Your educator marks it.'}
            </p>
          )}
          {submission && (isGradeApprovedForLearner(submission) || isGradeRevisionApproved(submission)) && (
            <div className="space-y-2 rounded-[14px] border border-[#E2E2DC] bg-[#F7F7F3] px-4 py-3">
              <h5 className="text-[16px] font-bold text-black">Your marks, line by line</h5>
              <MarkingResult submission={submission} />
              {submission.feedback && <p className="whitespace-pre-line wrap-break-word border-t border-[#E2E2DC] pt-3 text-[15px] leading-relaxed text-black"><strong>From your educator:</strong> {submission.feedback}</p>}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => onOpen(chosen!)} className={submission ? plain : strong}>
              <FileCheck className="h-4 w-4" aria-hidden="true" />
              {submission ? 'View or hand in again' : 'Hand in my project'}
            </button>
            {!submission && <button type="button" onClick={() => setIsChanging(true)} className={plain}>Choose another project</button>}
          </div>
        </div>
      )}
      {isTraining && (
        <p className="max-w-[70ch] rounded-[14px] border border-[#E2E2DC] bg-[#F7F7F3] p-4 text-[15px] leading-relaxed text-black">
          <strong>You hand in three things:</strong> the signed form of your supervisor at the workplace, your signed logbook, and your report with your improvement in it. When one is missing, your training cannot be passed yet.
        </p>
      )}
      <Marking max={max} kind={isTraining ? 'training' : 'project'} />
    </div>
  );
};
