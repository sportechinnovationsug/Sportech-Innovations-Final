import React from 'react';
import type { Course, Lesson, UnitSubtopic, UnitTopic } from '../../types';
import { ModuleUnitOptions } from '../courses/ModuleUnitOptions';
import { partNumber, unitNumber, wordFor } from '../../utils/academicStructure';
import { modulesWithParts } from '../../utils/studyParts';

const NEW = '__custom__';
const field = 'w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-[14px] text-slate-900 focus:border-[#245BFF] focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20';

export interface MaterialPlace {
  covers: 'part' | 'module';
  moduleId: string;
  lessonId: string;
  topicId: string;
  topicTitle: string;
  subtopicId: string;
  subtopicTitle: string;
}

/**
 * Where a material or an assessment belongs. The notes of a course stand in its sub-topics, so a reading, video or audio
 * goes to the sub-topic it teaches. An assessment covers one sub-module, or a whole module; then it stands beside the sub-modules.
 */
export const MaterialPlacePicker: React.FC<{
  value: MaterialPlace;
  onChange: (change: Partial<MaterialPlace>) => void;
  isAssessment: boolean;
  course: Course | null;
  lessons: Lesson[];
  loading: boolean;
  topics: UnitTopic[];
  subtopics: UnitSubtopic[];
}> = ({ value, onChange, isAssessment, course, lessons, loading, topics, subtopics }) => {
  const modules = modulesWithParts(lessons, course);
  const whole = isAssessment && value.covers === 'module';
  const number = value.lessonId ? unitNumber(value.lessonId, lessons, course) : '';
  const word = wordFor(number);
  const topicIndex = topics.findIndex((t) => t.id === value.topicId);
  const topicNumber = topicIndex >= 0 ? partNumber(number, topicIndex) : '';
  const noTopic = { topicId: '', topicTitle: '', subtopicId: '', subtopicTitle: '' };

  return (
    <fieldset className="min-w-0 space-y-4 rounded-[18px] border border-[#E2E2DC] bg-[#F7F7F3] p-4">
      <legend className="float-left mb-3 w-full text-[16px] font-bold text-black">{isAssessment ? 'What does it assess?' : 'Where does it belong?'}</legend>

      {isAssessment && modules.length > 0 && (
        <div className="clear-both grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label="What it covers">
          {([
            ['part', 'One sub-module', 'Learners do it inside that sub-module, after its notes.'],
            ['module', 'A whole module', 'It stands on its own after the sub-modules, and opens when all of them are complete.'],
          ] as const).map(([id, title, note]) => (
            <label key={id} className={`flex cursor-pointer items-start gap-3 rounded-[14px] border bg-white p-3.5 ${value.covers === id ? 'border-[#245BFF] ring-1 ring-[#245BFF]' : 'border-[#E2E2DC]'}`}>
              <input type="radio" name="material-covers" checked={value.covers === id} onChange={() => onChange({ covers: id, moduleId: '', lessonId: '', ...noTopic })} className="mt-1 h-4 w-4 accent-[#245BFF]" />
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-black">{title}</span>
                <span className="block text-[13px] text-[#5E6168]">{note}</span>
              </span>
            </label>
          ))}
        </div>
      )}

      {whole ? (
        <label className="clear-both block space-y-1.5">
          <span className="text-[14px] font-semibold text-black">Module *</span>
          <select value={value.moduleId} onChange={(e) => onChange({ moduleId: e.target.value })} className={field}>
            <option value="">Choose the module</option>
            {modules.map(({ module, number: n }) => (
              <option key={module.id} value={module.id}>
                Module {n}: {module.title}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <label className="clear-both block space-y-1.5">
            <span className="text-[14px] font-semibold text-black">Sub-module *</span>
            <select value={value.lessonId} onChange={(e) => onChange({ lessonId: e.target.value, ...noTopic })} className={field}>
              <option value="">{loading ? 'Loading…' : 'Choose the sub-module'}</option>
              <ModuleUnitOptions units={lessons} course={course} />
            </select>
            <span className="block text-[13px] text-[#5E6168]">A module without sub-modules, such as a project, is in this list by its own name.</span>
          </label>

          {value.lessonId && topics.length > 0 && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block min-w-0 space-y-1.5">
                <span className="text-[14px] font-semibold text-black">{isAssessment ? 'Topic' : 'Topic *'}</span>
                <select
                  value={value.topicId}
                  onChange={(e) => onChange({ ...noTopic, topicId: e.target.value, topicTitle: topics.find((t) => t.id === e.target.value)?.title || '' })}
                  className={field}
                >
                  <option value="">{isAssessment ? `The whole ${word}` : 'Choose the topic'}</option>
                  {topics.map((t, i) => (
                    <option key={t.id} value={t.id}>
                      {partNumber(number, i)} {t.title}
                    </option>
                  ))}
                  <option value={NEW}>Type a new topic name</option>
                </select>
              </label>
              {value.topicId === NEW ? (
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-[14px] font-semibold text-black">Name of the new topic *</span>
                  <input type="text" value={value.topicTitle} onChange={(e) => onChange({ topicTitle: e.target.value })} className={field} />
                </label>
              ) : subtopics.length > 0 ? (
                <label className="block min-w-0 space-y-1.5">
                  <span className="text-[14px] font-semibold text-black">{isAssessment ? 'Sub-topic' : 'Sub-topic *'}</span>
                  <select
                    value={value.subtopicId}
                    onChange={(e) => onChange({ subtopicId: e.target.value, subtopicTitle: e.target.value === NEW ? 'All sub-topics' : subtopics.find((s) => s.id === e.target.value)?.title || '' })}
                    className={field}
                  >
                    <option value="">{isAssessment ? 'The whole topic' : 'Choose the sub-topic'}</option>
                    {subtopics.map((s, i) => (
                      <option key={s.id} value={s.id}>
                        {partNumber(topicNumber, i)} {s.title}
                      </option>
                    ))}
                    {!isAssessment && <option value={NEW}>It teaches all of them</option>}
                  </select>
                </label>
              ) : null}
            </div>
          )}
        </>
      )}
    </fieldset>
  );
};

/** What is missing in the place, in words for the person who fills in the form. Empty when it is complete. */
export function placeProblem(place: MaterialPlace, isAssessment: boolean, topics: number, subtopics: number): string {
  if (isAssessment && place.covers === 'module') return place.moduleId ? '' : 'Choose the module that this assessment covers.';
  if (!place.lessonId) return isAssessment ? 'Choose the sub-module that this assessment covers, or choose “A whole module”.' : 'Choose the sub-module where this belongs.';
  if (place.topicId === NEW && !place.topicTitle.trim()) return 'Type the name of the new topic, or choose one from the list.';
  if (isAssessment) return '';
  if (topics > 0 && !place.topicId) return 'Choose the topic that this teaches.';
  if (subtopics > 0 && !place.subtopicId) return 'Choose the sub-topic that this teaches, or “It teaches all of them”.';
  return '';
}
