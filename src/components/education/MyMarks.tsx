import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, GraduationCap } from 'lucide-react';
import { getReadableErrorMessage } from '../../firebase/errors';
import { marksByTerm, marksService, nextSteps, type CourseMarks, type ModuleMark } from '../../services/marksService';
import { AWARD_CLASSES, GRADES, gpaLabel } from '../../utils/gradeScale';

const card = 'rounded-[20px] border border-[#E2E2DC] bg-white';
const STATE: Record<ModuleMark['state'], { text: string; look: string }> = {
  passed: { text: 'Passed', look: 'bg-emerald-50 text-emerald-900' },
  retake: { text: 'Retake', look: 'bg-red-50 text-red-900' },
  going: { text: 'In progress', look: 'bg-[#EDF2FF] text-[#1A3EB8]' },
  empty: { text: 'No work yet', look: 'bg-[#F1F1EC] text-[#3A3D44]' },
  closed: { text: 'Not yours yet', look: 'bg-[#F1F1EC] text-[#3A3D44]' },
};

const PartMark: React.FC<{ label: string; marks?: number; of: number }> = ({ label, marks, of }) => (
  <div className="min-w-0 rounded-[12px] bg-[#F7F7F3] px-3 py-2">
    <dt className="text-[13px] leading-snug text-[#5E6168]">{label}</dt>
    <dd className="text-[16px] font-bold text-black">{marks ?? '–'}<span className="text-[13px] font-normal text-[#5E6168]"> of {of}</span></dd>
  </div>
);

const ModuleCard: React.FC<{ module: ModuleMark; onOpen: (moduleId: string) => void }> = ({ module: m, onOpen }) => {
  const hasResult = m.state === 'passed' || m.state === 'retake';
  const steps = nextSteps(m);
  return (
    <li className="space-y-3 border-t border-[#E2E2DC] p-4 first:border-t-0 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1.5">
          <h4 className="wrap-break-word text-[17px] font-bold leading-snug text-black">{m.id ? `Module ${m.number}: ` : ''}{m.title}</h4>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px] text-[#5E6168]">
            <span className={`rounded-full px-2.5 py-0.5 font-semibold ${STATE[m.state].look}`}>{STATE[m.state].text}</span>
            {m.retaken && <span>Better of two or more papers</span>}
          </p>
        </div>
        <p className="w-[64px] shrink-0 text-center">
          <strong className={`block text-[28px] font-extrabold leading-none ${m.state === 'retake' ? 'text-red-700' : 'text-black'}`}>
            {hasResult ? m.letter : <span aria-label="No grade yet">–</span>}
          </strong>
          {m.percent !== undefined && <span className="mt-1 block text-[14px] text-[#3A3D44]">{m.percent}%{!hasResult && <span className="block text-[13px]">so far</span>}</span>}
        </p>
      </div>

      {m.marks && (
        <dl className="grid max-w-[560px] grid-cols-3 gap-2">
          <PartMark label="Coursework" marks={m.marks.coursework} of={20} />
          <PartMark label="Project" marks={m.marks.project} of={20} />
          <PartMark label="Final" marks={m.marks.final} of={60} />
        </dl>
      )}
      {steps.length > 0 && <ul className="space-y-1 text-[15px] leading-relaxed text-[#3A3D44]">{steps.map((s) => <li key={s}>{s}</li>)}</ul>}
      {m.id && m.state !== 'closed' && (
        <button type="button" onClick={() => onOpen(m.id!)} aria-label={`Open the module ${m.title}`} className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 text-[15px] font-semibold text-[#245BFF] hover:underline">
          Open the module <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </li>
  );
};

/** All marks of the learner in one course: every module, the GPA of each semester, the CGPA and the class. */
export const MyMarks: React.FC<{
  courses: { id: string; title: string }[];
  onOpenModule: (courseId: string, moduleId: string) => void;
}> = ({ courses, onOpenModule }) => {
  const [chosen, setChosen] = useState('');
  const courseId = courses.some((c) => c.id === chosen) ? chosen : courses[0]?.id || '';
  const [loaded, setLoaded] = useState<{ courseId: string; marks: CourseMarks | null; problem?: string } | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!courseId) return;
    let live = true;
    marksService.mine(courseId)
      .then((marks) => live && setLoaded({ courseId, marks }))
      .catch((err) => live && setLoaded({ courseId, marks: null, problem: getReadableErrorMessage(err, 'Your marks could not be loaded. Please try again.') }));
    return () => {
      live = false;
    };
  }, [courseId, round]);
  const now = loaded?.courseId === courseId ? loaded : null;
  const marks = now?.marks;
  const groups = useMemo(() => (marks ? marksByTerm(marks) : []), [marks]);
  const retakes = marks?.modules.filter((m) => m.state === 'retake').length || 0;
  const passed = marks?.modules.filter((m) => m.state === 'passed').length || 0;

  if (!courseId) {
    return (
      <section className={`${card} p-6 text-center`}>
        <h2 className="text-[22px] font-extrabold text-black">My marks</h2>
        <p className="mt-2 text-[16px] text-[#3A3D44]">Join a course first. Then you find all your marks here.</p>
      </section>
    );
  }
  return (
    <section className="space-y-5" aria-labelledby="my-marks-title">
      <header className="space-y-3">
        <h2 id="my-marks-title" className="text-[24px] font-extrabold leading-tight text-black sm:text-[28px]">My marks</h2>
        {courses.length > 1 ? (
          <label className="block max-w-[520px] text-[15px] font-semibold text-black">
            Course
            <select value={courseId} onChange={(e) => setChosen(e.target.value)} className="mt-1 min-h-[48px] w-full rounded-xl border border-slate-400 bg-white px-3 text-[16px] font-normal focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20">
              {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
            </select>
          </label>
        ) : <p className="text-[16px] text-[#3A3D44]">{courses[0].title}</p>}
      </header>

      {!now && <p role="status" className={`${card} p-6 text-[16px] text-[#3A3D44]`}>Loading your marks…</p>}
      {now?.problem && (
        <div role="alert" className={`${card} space-y-3 p-6 text-[16px] text-black`}>
          <p>{now.problem}</p>
          <button type="button" onClick={() => { setLoaded(null); setRound((n) => n + 1); }} className="min-h-[44px] cursor-pointer rounded-[12px] border border-[#E2E2DC] bg-white px-4 font-semibold hover:bg-[#F3F3EF]">Try again</button>
        </div>
      )}
      {now && !now.problem && !marks && <p className={`${card} p-6 text-[16px] text-[#3A3D44]`}>There are no marks for this course.</p>}

      {marks && (
        <>
          <div className="space-y-4 rounded-[20px] bg-black p-5 text-white sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <div>
                <p className="flex items-center gap-2 text-[15px] text-white/80"><GraduationCap className="h-5 w-5" aria-hidden="true" /> CGPA so far</p>
                <p className="mt-1 text-[34px] font-extrabold leading-none sm:text-[42px]">{marks.gpa !== undefined ? gpaLabel(marks.gpa) : 'No result yet'}</p>
              </div>
              <p className="text-[16px] text-white/90">
                <strong className="text-white">{passed} of {marks.modules.length}</strong> modules passed
                {retakes > 0 && <span className="block">{retakes} to retake</span>}
              </p>
            </div>
            <p className="border-t border-white/20 pt-4 text-[16px] leading-relaxed">
              {marks.standing ? <>If you go on like this, your class is <strong>{marks.standing}</strong>.</>
                : marks.gpa !== undefined ? 'You need a CGPA of 2.00 for a class. Your retakes and next modules can lift it.'
                : 'Your first result appears here when a module is marked and approved.'}
            </p>
          </div>

          {groups.map((g) => (
            <section key={g.term || 'all'} className="space-y-2">
              <div className="flex items-baseline justify-between gap-4 px-1">
                <h3 className="text-[18px] font-extrabold text-black">{g.term || 'Modules'}</h3>
                {g.gpa !== undefined && <p className="shrink-0 text-[15px] text-[#3A3D44]">GPA <strong className="text-black">{g.gpa.toFixed(2)}</strong></p>}
              </div>
              <ul className={card}>{g.modules.map((m) => <ModuleCard key={m.number} module={m} onOpen={(id) => onOpenModule(courseId, id)} />)}</ul>
            </section>
          ))}

          <details className={`${card} p-4 text-[15px] text-black sm:p-5`}>
            <summary className="cursor-pointer text-[16px] font-bold">What the grades mean</summary>
            <div className="mt-4 grid gap-6 md:grid-cols-2">
              <table className="w-full text-left">
                <thead><tr className="border-b border-[#E2E2DC]"><th className="py-2 pr-3">Grade</th><th className="py-2 pr-3">Marks</th><th className="py-2">Points</th></tr></thead>
                <tbody>{GRADES.map((g) => <tr key={g.grade} className="border-b border-[#E2E2DC] last:border-0"><td className="py-1.5 pr-3 font-bold">{g.grade}</td><td className="py-1.5 pr-3">{g.from ? `${g.from} to ${g.to}%` : 'below 50%'}</td><td className="py-1.5">{g.points.toFixed(1)}</td></tr>)}</tbody>
              </table>
              <table className="w-full self-start text-left">
                <thead><tr className="border-b border-[#E2E2DC]"><th className="py-2 pr-3">CGPA</th><th className="py-2">Class</th></tr></thead>
                <tbody>{AWARD_CLASSES.map((a) => <tr key={a.name} className="border-b border-[#E2E2DC] last:border-0"><td className="whitespace-nowrap py-1.5 pr-3 align-top font-bold">from {a.from.toFixed(2)}</td><td className="py-1.5">{a.name}</td></tr>)}</tbody>
              </table>
            </div>
            <p className="mt-4 leading-relaxed text-[#3A3D44]">
              {marks.scheme === 'full' ? 'Every module has 100 marks: coursework 20, project 20 and final assessment 60. A project module or industrial training has its 100 marks on one piece of work.' : 'In this course, a module gets the average of its marked work.'} Longer modules count more in the GPA.
            </p>
          </details>
        </>
      )}
    </section>
  );
};
