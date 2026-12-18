import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEducationalistStarterSpec,
  buildPreLectureQAChecklist,
  extractNormalizedQualitySpec,
  normalizeSpecLines,
  resolveCurriculumHierarchyBrief,
  resolveTopicSubtopics,
} from '../src/utils/curriculumQuality.ts';
import { resolveUnitTopicsForLesson } from '../src/utils/streamEmbed.ts';
import type { Course, Lesson, UnitSubtopic, UnitTopic } from '../src/types/index.ts';

test('normalizeSpecLines trims, splits strings, and deduplicates case-insensitively', () => {
  assert.deepEqual(
    normalizeSpecLines(['  Pressing trigger  ', 'pressing trigger', '', 'Compact block']),
    ['Pressing trigger', 'Compact block']
  );

  assert.deepEqual(
    normalizeSpecLines('First cue\nSecond cue; Third cue\n  '),
    ['First cue', 'Second cue', 'Third cue']
  );

  assert.deepEqual(normalizeSpecLines(undefined), []);
});

test('extractNormalizedQualitySpec falls back cleanly to legacy objective/takeaway arrays', () => {
  const legacyCourseSpec = extractNormalizedQualitySpec({
    learningObjectives: ['Design 4v4 rondo drills', 'Coach body orientation'],
    prerequisites: 'UEFA C Foundation; Pitch safety orientation',
  });

  assert.deepEqual(legacyCourseSpec.learningOutcomes, [
    'Design 4v4 rondo drills',
    'Coach body orientation',
  ]);
  assert.deepEqual(legacyCourseSpec.prerequisites, [
    'UEFA C Foundation',
    'Pitch safety orientation',
  ]);

  const explicitSpec = extractNormalizedQualitySpec({
    learningOutcomes: ['Authoritative outcome'],
    learningObjectives: ['Legacy fallback'],
    competences: ['Tactical scanning'],
    learningTools: ['Tactical board'],
    pedagogicalMethods: ['Whole-Part-Whole'],
    assessmentCriteria: ['2 drill cues'],
    qualityWatchpoints: ['Maintain safe 12m grid spacing'],
  });

  assert.deepEqual(explicitSpec.learningOutcomes, ['Authoritative outcome']);
  assert.deepEqual(explicitSpec.competences, ['Tactical scanning']);
  assert.deepEqual(explicitSpec.qualityWatchpoints, ['Maintain safe 12m grid spacing']);
});

test('resolveTopicSubtopics and resolveUnitTopicsForLesson preserve subtopics and QA specs', () => {
  const rawLesson: Partial<Lesson> = {
    id: 'unit_1',
    title: 'Defensive Transitions',
    topics: [
      {
        id: 'topic_pressing',
        title: 'High Pressing Triggers',
        description: 'Identifying touchline and back-pass triggers',
        learningOutcomes: ['Spot backward pass pressing cues'],
        competences: ['Compactness coordination'],
        learningTools: ['Cones and bibs'],
        pedagogicalMethods: ['Freeze-frame coaching'],
        assessmentCriteria: ['Live press scenario test'],
        prerequisites: ['Basic zonal marking'],
        qualityWatchpoints: ['Avoid over-committing central midfielders'],
        subtopics: [
          {
            id: 'sub_touchline',
            title: 'Touchline Trap Mechanics',
            description: 'Using touchline as an extra defender',
            learningOutcomes: ['Angle body to force play wide'],
            qualityWatchpoints: ['Do not dive into 1v1 tackle too early'],
          },
          {
            id: 'sub_touchline', // duplicate id should be deduplicated
            title: 'Duplicate Subtopic',
          },
        ],
      },
    ],
  };

  const resolvedTopics = resolveUnitTopicsForLesson(rawLesson as Lesson);
  assert.equal(resolvedTopics.length, 1);
  assert.deepEqual(resolvedTopics[0].learningOutcomes, ['Spot backward pass pressing cues']);
  assert.deepEqual(resolvedTopics[0].qualityWatchpoints, [
    'Avoid over-committing central midfielders',
  ]);

  const subtopics = resolveTopicSubtopics(resolvedTopics[0]);
  assert.equal(subtopics.length, 1);
  assert.equal(subtopics[0].id, 'sub_touchline');
  assert.deepEqual(subtopics[0].learningOutcomes, ['Angle body to force play wide']);
  assert.deepEqual(subtopics[0].qualityWatchpoints, ['Do not dive into 1v1 tackle too early']);
});

test('resolveCurriculumHierarchyBrief cascades Course -> Unit -> Topic -> Subtopic with most-specific precedence', () => {
  const course: Partial<Course> = {
    id: 'course_1',
    title: 'Modern Tactical Coaching',
    description: 'Comprehensive match strategy and session design course.',
    learningObjectives: ['Build match-realistic training sessions'],
    learningOutcomes: ['Build match-realistic training sessions'],
    competences: ['Match analysis'],
    learningTools: ['Magnetic board'],
    prerequisites: 'Basic coaching badge',
  };

  const lesson: Partial<Lesson> = {
    id: 'unit_1',
    title: 'Unit 2: Pressing Systems',
    description: 'Coordinated team pressing across thirds.',
    pedagogicalMethods: ['Video analysis followed by pitch walk-through'],
    assessmentCriteria: ['Coaching cue checklist'],
  };

  const topic: UnitTopic = {
    id: 'topic_1',
    title: 'Counter-Pressing in 5 Seconds',
    description: 'Immediate ball recovery after possession loss.',
    learningOutcomes: ['Implement 5-second counter-press funnel'],
    learningTools: ['Bibs, cones, stopwatch', 'Magnetic board'], // duplicates Magnetic board from course
  };

  const subtopic: UnitSubtopic = {
    id: 'sub_1',
    title: 'Wide Channel Screening',
    description: 'Blocking inside passing lanes during transition.',
    learningOutcomes: ['Demonstrate curved pressing runs to close inside lane'],
    qualityWatchpoints: ['Clarify curved run vs straight sprint angles on video'],
  };

  const brief = resolveCurriculumHierarchyBrief({ course, lesson, topic, subtopic });

  assert.equal(
    brief.scopePath,
    'Modern Tactical Coaching › Unit 2: Pressing Systems › Counter-Pressing in 5 Seconds › Wide Channel Screening'
  );
  assert.equal(brief.layers.length, 4);
  assert.equal(brief.aggregated.aboutSummaries[0].level, 'subtopic');
  assert.equal(brief.aggregated.learningOutcomes[0].sourceLevel, 'subtopic');
  assert.equal(brief.aggregated.learningOutcomes[1].sourceLevel, 'topic');
  assert.equal(brief.aggregated.learningOutcomes[2].sourceLevel, 'course');

  // Deduplication keeps most-specific ("topic") over course for Magnetic board
  const magneticBoardEntries = brief.aggregated.learningTools.filter(
    (item) => item.text === 'Magnetic board'
  );
  assert.equal(magneticBoardEntries.length, 1);
  assert.equal(magneticBoardEntries[0].sourceLevel, 'topic');

  assert.equal(brief.completeness.definedDimensions, 6);
  assert.deepEqual(brief.completeness.missingAdminSpecs, []);
});

test('resolveCurriculumHierarchyBrief flags missing QA dimensions cleanly', () => {
  const brief = resolveCurriculumHierarchyBrief({
    course: { title: 'Draft Course', description: 'Course summary only' },
    lesson: null,
    topic: null,
    subtopic: null,
  });

  assert.equal(brief.completeness.hasAnySpec, true);
  assert.equal(brief.completeness.definedDimensions, 0);
  assert.equal(brief.completeness.missingAdminSpecs.length, 6);
  assert.ok(brief.completeness.missingAdminSpecs.includes('Learning Outcomes'));
  assert.ok(brief.completeness.missingAdminSpecs.includes('QA Watchpoints & Common Misconceptions'));
});

test('buildPreLectureQAChecklist builds actionable checklist items tailored by mode and brief', () => {
  const brief = resolveCurriculumHierarchyBrief({
    course: {
      title: 'Referees Academy Level 2',
      description: 'Elite match control curriculum',
      learningOutcomes: ['Apply Law 11 criteria consistently'],
      competences: ['Split-second positioning'],
      learningTools: ['Law handbook', 'Whistle & flags'],
      pedagogicalMethods: ['Clip freeze -> Law check'],
      assessmentCriteria: ['Classify 3 clips accurately'],
      qualityWatchpoints: ['Distinguish interfering with opponent vs play'],
    },
    topic: {
      id: 't_offside',
      title: 'Deliberate Play vs Deflection',
    },
  });

  const uploadChecklist = buildPreLectureQAChecklist({ mode: 'video_upload', brief });
  assert.equal(uploadChecklist.length, 5);
  assert.ok(uploadChecklist.every((item) => item.required));
  assert.match(uploadChecklist[0].label, /Deliberate Play vs Deflection/);
  assert.match(uploadChecklist[1].label, /1 stated Learning Outcome/);
  assert.match(uploadChecklist[3].label, /Law handbook/);

  const liveChecklist = buildPreLectureQAChecklist({ mode: 'live_lecture', brief });
  assert.equal(liveChecklist.length, 5);
  assert.match(liveChecklist[0].label, /live session focuses strictly/i);
  assert.match(liveChecklist[4].label, /live formative checks/i);
});

test('buildEducationalistStarterSpec returns rich starters for all 4 Sportech academies', () => {
  const academies = [
    'coach-education',
    'referees-academy',
    'code-academy',
    'athlete-education',
  ] as const;

  academies.forEach((serviceId) => {
    const starter = buildEducationalistStarterSpec({
      serviceId,
      level: 'topic',
      title: 'Session Focus',
    });
    assert.ok(starter.learningOutcomes.length >= 1);
    assert.ok(starter.competences.length >= 1);
    assert.ok(starter.learningTools.length >= 1);
    assert.ok(starter.pedagogicalMethods.length >= 1);
    assert.ok(starter.assessmentCriteria.length >= 1);
    assert.ok(starter.prerequisites.length >= 1);
    assert.ok(starter.qualityWatchpoints.length >= 1);
  });
});
