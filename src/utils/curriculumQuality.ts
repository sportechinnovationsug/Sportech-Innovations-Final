import type {
  Course,
  CurriculumQualitySpec,
  Lesson,
  ServiceId,
  UnitSubtopic,
  UnitTopic,
} from '../types';

export type CurriculumHierarchyLevel = 'course' | 'unit' | 'topic' | 'subtopic';

export interface SourcedQualityItem {
  text: string;
  sourceLevel: CurriculumHierarchyLevel;
  sourceTitle: string;
}

export interface CurriculumBriefLayer {
  level: CurriculumHierarchyLevel;
  title: string;
  aboutSummary?: string;
  duration?: string;
  spec: Required<CurriculumQualitySpec>;
}

export interface ResolvedCurriculumBrief {
  scopePath: string;
  scopeLabels: {
    courseTitle?: string;
    unitTitle?: string;
    topicTitle?: string;
    subtopicTitle?: string;
  };
  layers: CurriculumBriefLayer[];
  aggregated: {
    aboutSummaries: { level: CurriculumHierarchyLevel; title: string; text: string }[];
    learningOutcomes: SourcedQualityItem[];
    competences: SourcedQualityItem[];
    learningTools: SourcedQualityItem[];
    pedagogicalMethods: SourcedQualityItem[];
    assessmentCriteria: SourcedQualityItem[];
    prerequisites: SourcedQualityItem[];
    qualityWatchpoints: SourcedQualityItem[];
  };
  completeness: {
    hasAnySpec: boolean;
    hasOutcomes: boolean;
    hasCompetences: boolean;
    hasTools: boolean;
    hasMethods: boolean;
    hasAssessments: boolean;
    hasWatchpoints: boolean;
    definedDimensions: number;
    totalDimensions: number;
    missingAdminSpecs: string[];
  };
}

export interface PreLectureQACheckItem {
  id: string;
  label: string;
  detail: string;
  dimension:
    | 'about'
    | 'outcomes'
    | 'competences'
    | 'tools'
    | 'methods'
    | 'assessment'
    | 'watchpoints';
  required: boolean;
}

export const CURRICULUM_DIMENSION_META: {
  key: keyof CurriculumQualitySpec;
  label: string;
  shortLabel: string;
  placeholder: string;
  guidance: string;
}[] = [
  {
    key: 'learningOutcomes',
    label: 'Learning Outcomes (Measurable)',
    shortLabel: 'Learning Outcomes',
    placeholder: 'e.g., Demonstrate a 3-phase pressing trigger sequence with clear verbal cues',
    guidance:
      'State observable, Bloom-aligned capabilities learners must achieve by the end of this segment.',
  },
  {
    key: 'competences',
    label: 'Core Competences & Applied Skills',
    shortLabel: 'Competences',
    placeholder: 'e.g., Tactical communication under transition pressure',
    guidance:
      'Specify workplace, match-day, or engineering competences learners transfer into real practice.',
  },
  {
    key: 'learningTools',
    label: 'Learning Tools, Equipment & Software',
    shortLabel: 'Learning Tools',
    placeholder: 'e.g., Tactical whiteboard, match-clip timestamps, cones & bibs, VS Code sandbox',
    guidance:
      'List all visual aids, physical equipment, digital boards, datasets, or kits needed during delivery.',
  },
  {
    key: 'pedagogicalMethods',
    label: 'Teaching Approach & Delivery Methods',
    shortLabel: 'Delivery Methods',
    placeholder: 'e.g., Video breakdown -> Freeze-frame questioning -> Live cue rehearsal',
    guidance:
      'Define instructional pacing (demonstrate, scaffold, question, debrief) so the video fits the topic.',
  },
  {
    key: 'assessmentCriteria',
    label: 'Formative Checks & Mastery Evidence',
    shortLabel: 'Mastery Checks',
    placeholder: 'e.g., 2 mid-lecture scenario checks + 1 applied drill review rubric',
    guidance:
      'Explain how learners or instructors verify understanding during and immediately after the lecture.',
  },
  {
    key: 'prerequisites',
    label: 'Prerequisites & Prior Knowledge',
    shortLabel: 'Prerequisites',
    placeholder: 'e.g., Completion of Unit 1 defensive shape principles',
    guidance:
      'Clarify concepts, safety rules, or setup steps learners must already grasp before starting.',
  },
  {
    key: 'qualityWatchpoints',
    label: 'QA Watchpoints & Common Misconceptions',
    shortLabel: 'Quality Watchpoints',
    placeholder: 'e.g., Clarify passive offside boundary before showing high-line footage; state field safety limits',
    guidance:
      'Flag common learner errors, safety precautions, terminology precision, and pacing risks to address on camera.',
  },
];

export function normalizeSpecLines(value?: string[] | string | null): string[] {
  if (!value) return [];
  if (Array.isArray(value)) {
    const seen = new Set<string>();
    const result: string[] = [];
    value.forEach((entry) => {
      const cleaned = typeof entry === 'string' ? entry.trim() : '';
      if (!cleaned) return;
      const dedupeKey = cleaned.toLowerCase();
      if (!seen.has(dedupeKey)) {
        seen.add(dedupeKey);
        result.push(cleaned);
      }
    });
    return result;
  }
  return value
    .split(/\r?\n|;/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function resolveTopicSubtopics(topic?: UnitTopic | null): UnitSubtopic[] {
  if (!topic || !Array.isArray(topic.subtopics)) return [];
  const subtopics: UnitSubtopic[] = [];
  const seenIds = new Set<string>();

  topic.subtopics.forEach((raw: any, index: number) => {
    if (!raw) return;
    const title =
      typeof raw === 'string'
        ? raw.trim()
        : String(raw.title || raw.name || raw.subtopicTitle || '').trim();
    if (!title) return;
    const baseId =
      typeof raw === 'object' && typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `subtopic_${index + 1}_${title.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
    if (seenIds.has(baseId)) return;
    seenIds.add(baseId);

    subtopics.push({
      id: baseId,
      title,
      description: typeof raw === 'object' ? raw.description?.trim() || undefined : undefined,
      duration: typeof raw === 'object' ? raw.duration?.trim() || undefined : undefined,
      content: typeof raw === 'object' ? raw.content?.trim() || undefined : undefined,
      keyPoints: typeof raw === 'object' ? normalizeSpecLines(raw.keyPoints) : undefined,
      learningOutcomes:
        typeof raw === 'object' ? normalizeSpecLines(raw.learningOutcomes) : undefined,
      competences: typeof raw === 'object' ? normalizeSpecLines(raw.competences) : undefined,
      learningTools: typeof raw === 'object' ? normalizeSpecLines(raw.learningTools) : undefined,
      pedagogicalMethods:
        typeof raw === 'object' ? normalizeSpecLines(raw.pedagogicalMethods) : undefined,
      assessmentCriteria:
        typeof raw === 'object' ? normalizeSpecLines(raw.assessmentCriteria) : undefined,
      prerequisites: typeof raw === 'object' ? normalizeSpecLines(raw.prerequisites) : undefined,
      qualityWatchpoints:
        typeof raw === 'object' ? normalizeSpecLines(raw.qualityWatchpoints) : undefined,
    });
  });

  return subtopics;
}

export function extractNormalizedQualitySpec(
  source?: (Partial<Omit<CurriculumQualitySpec, 'prerequisites'>> & {
    learningObjectives?: string[];
    keyTakeaways?: string[];
    keyPoints?: string[];
    prerequisites?: string[] | string;
  }) | null
): Required<CurriculumQualitySpec> {
  if (!source) {
    return {
      learningOutcomes: [],
      competences: [],
      learningTools: [],
      pedagogicalMethods: [],
      assessmentCriteria: [],
      prerequisites: [],
      qualityWatchpoints: [],
    };
  }

  const outcomesPrimary = normalizeSpecLines(source.learningOutcomes);
  const outcomesFallback = normalizeSpecLines(
    source.learningObjectives || source.keyTakeaways || source.keyPoints
  );

  return {
    learningOutcomes: outcomesPrimary.length > 0 ? outcomesPrimary : outcomesFallback,
    competences: normalizeSpecLines(source.competences),
    learningTools: normalizeSpecLines(source.learningTools),
    pedagogicalMethods: normalizeSpecLines(source.pedagogicalMethods),
    assessmentCriteria: normalizeSpecLines(source.assessmentCriteria),
    prerequisites: normalizeSpecLines(source.prerequisites),
    qualityWatchpoints: normalizeSpecLines(source.qualityWatchpoints),
  };
}

/**
 * Resolves a cascaded pedagogical & QA brief across Course -> Course Unit -> Topic -> Subtopic.
 * Preserves provenance at every hierarchy layer so educators know exact topic/subtopic expectations
 * alongside overall course and unit guardrails.
 */
export function resolveCurriculumHierarchyBrief(params: {
  course?: Partial<Course> | null;
  lesson?: Partial<Lesson> | null;
  topic?: Partial<UnitTopic> | null;
  subtopic?: Partial<UnitSubtopic> | null;
}): ResolvedCurriculumBrief {
  const { course, lesson, topic, subtopic } = params;
  const layers: CurriculumBriefLayer[] = [];

  if (course && (course.title || course.description || course.learningOutcomes || course.learningObjectives)) {
    layers.push({
      level: 'course',
      title: course.title || 'Course',
      aboutSummary: course.description?.trim() || undefined,
      duration: course.duration?.trim() || undefined,
      spec: extractNormalizedQualitySpec(course),
    });
  }

  if (lesson && (lesson.title || lesson.description || lesson.content)) {
    layers.push({
      level: 'unit',
      title: lesson.title || 'Course Unit',
      aboutSummary: (lesson.description || lesson.content)?.trim()?.slice(0, 500) || undefined,
      duration: lesson.estimatedDuration?.trim() || undefined,
      spec: extractNormalizedQualitySpec(lesson),
    });
  }

  if (topic && (topic.title || topic.description || topic.content)) {
    layers.push({
      level: 'topic',
      title: topic.title || 'Topic',
      aboutSummary: (topic.description || topic.content)?.trim()?.slice(0, 500) || undefined,
      duration: topic.duration?.trim() || undefined,
      spec: extractNormalizedQualitySpec(topic),
    });
  }

  if (subtopic && (subtopic.title || subtopic.description || subtopic.content)) {
    layers.push({
      level: 'subtopic',
      title: subtopic.title || 'Subtopic',
      aboutSummary: (subtopic.description || subtopic.content)?.trim()?.slice(0, 500) || undefined,
      duration: subtopic.duration?.trim() || undefined,
      spec: extractNormalizedQualitySpec(subtopic),
    });
  }

  // Order most-specific first (Subtopic -> Topic -> Unit -> Course) for actionable checklist review,
  // while keeping scopePath left-to-right for readable hierarchy breadcrumbs.
  const prioritizedLayers = [...layers].reverse();

  const aggregateField = (field: keyof CurriculumQualitySpec): SourcedQualityItem[] => {
    const items: SourcedQualityItem[] = [];
    const seen = new Set<string>();
    prioritizedLayers.forEach((layer) => {
      layer.spec[field].forEach((text) => {
        const key = text.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          items.push({
            text,
            sourceLevel: layer.level,
            sourceTitle: layer.title,
          });
        }
      });
    });
    return items;
  };

  const aboutSummaries = prioritizedLayers
    .filter((l) => Boolean(l.aboutSummary))
    .map((l) => ({
      level: l.level,
      title: l.title,
      text: l.aboutSummary as string,
    }));

  const learningOutcomes = aggregateField('learningOutcomes');
  const competences = aggregateField('competences');
  const learningTools = aggregateField('learningTools');
  const pedagogicalMethods = aggregateField('pedagogicalMethods');
  const assessmentCriteria = aggregateField('assessmentCriteria');
  const prerequisites = aggregateField('prerequisites');
  const qualityWatchpoints = aggregateField('qualityWatchpoints');

  const hasOutcomes = learningOutcomes.length > 0;
  const hasCompetences = competences.length > 0;
  const hasTools = learningTools.length > 0;
  const hasMethods = pedagogicalMethods.length > 0;
  const hasAssessments = assessmentCriteria.length > 0;
  const hasWatchpoints = qualityWatchpoints.length > 0;

  const missingAdminSpecs: string[] = [];
  if (!hasOutcomes) missingAdminSpecs.push('Learning Outcomes');
  if (!hasCompetences) missingAdminSpecs.push('Core Competences');
  if (!hasTools) missingAdminSpecs.push('Learning Tools');
  if (!hasMethods) missingAdminSpecs.push('Teaching Approach / Delivery Methods');
  if (!hasAssessments) missingAdminSpecs.push('Formative Checks / Mastery Evidence');
  if (!hasWatchpoints) missingAdminSpecs.push('QA Watchpoints & Common Misconceptions');

  const definedDimensions = 6 - missingAdminSpecs.length;
  const scopeParts = [
    course?.title?.trim(),
    lesson?.title?.trim(),
    topic?.title?.trim(),
    subtopic?.title?.trim(),
  ].filter(Boolean) as string[];

  return {
    scopePath: scopeParts.length > 0 ? scopeParts.join(' › ') : 'General Curriculum',
    scopeLabels: {
      courseTitle: course?.title?.trim() || undefined,
      unitTitle: lesson?.title?.trim() || undefined,
      topicTitle: topic?.title?.trim() || undefined,
      subtopicTitle: subtopic?.title?.trim() || undefined,
    },
    layers,
    aggregated: {
      aboutSummaries,
      learningOutcomes,
      competences,
      learningTools,
      pedagogicalMethods,
      assessmentCriteria,
      prerequisites,
      qualityWatchpoints,
    },
    completeness: {
      hasAnySpec:
        aboutSummaries.length > 0 ||
        definedDimensions > 0 ||
        prerequisites.length > 0,
      hasOutcomes,
      hasCompetences,
      hasTools,
      hasMethods,
      hasAssessments,
      hasWatchpoints,
      definedDimensions,
      totalDimensions: 6,
      missingAdminSpecs,
    },
  };
}

export function buildPreLectureQAChecklist(params: {
  mode: 'video_upload' | 'live_lecture' | 'unit_video';
  brief: ResolvedCurriculumBrief;
}): PreLectureQACheckItem[] {
  const { mode, brief } = params;
  const { aggregated, scopeLabels } = brief;
  const focusName =
    scopeLabels.subtopicTitle ||
    scopeLabels.topicTitle ||
    scopeLabels.unitTitle ||
    scopeLabels.courseTitle ||
    'this lecture segment';

  const isLive = mode === 'live_lecture';

  const items: PreLectureQACheckItem[] = [
    {
      id: 'qa_about_scope',
      label: isLive
        ? `Confirm live session focuses strictly on "${focusName}"`
        : `Verify recorded lecture matches the "About" scope for "${focusName}"`,
      detail:
        aggregated.aboutSummaries[0]?.text ||
        'Stay aligned with the authored Course, Unit, Topic, and Subtopic boundaries without drifting off-syllabus.',
      dimension: 'about',
      required: true,
    },
    {
      id: 'qa_learning_outcomes',
      label:
        aggregated.learningOutcomes.length > 0
          ? `Address all ${aggregated.learningOutcomes.length} stated Learning Outcome(s)`
          : 'State measurable Learning Outcomes at the start and recap them at the close',
      detail:
        aggregated.learningOutcomes.length > 0
          ? aggregated.learningOutcomes
              .slice(0, 3)
              .map((o) => o.text)
              .join(' • ')
          : 'Open the lecture with 2-3 clear learner outcomes and revisit each outcome before concluding.',
      dimension: 'outcomes',
      required: true,
    },
    {
      id: 'qa_competences_demonstration',
      label:
        aggregated.competences.length > 0
          ? `Model the required Core Competence(s) explicitly (${aggregated.competences.length})`
          : 'Demonstrate applied practical competence, not theory alone',
      detail:
        aggregated.competences.length > 0
          ? aggregated.competences
              .slice(0, 3)
              .map((c) => c.text)
              .join(' • ')
          : 'Show real match, coaching, officiating, or technical workflows so learners see competence in action.',
      dimension: 'competences',
      required: true,
    },
    {
      id: 'qa_learning_tools_ready',
      label:
        aggregated.learningTools.length > 0
          ? `Prepare & use designated Learning Tool(s): ${aggregated.learningTools
              .slice(0, 2)
              .map((t) => t.text)
              .join(', ')}${aggregated.learningTools.length > 2 ? '…' : ''}`
          : 'Confirm visual aids, clear audio/video, and reference tools are ready',
      detail:
        aggregated.learningTools.length > 0
          ? aggregated.learningTools.map((t) => t.text).join(' • ')
          : 'Verify clear audio levels, legible diagrams/slides/code on screen, and any tactical props or kits.',
      dimension: 'tools',
      required: true,
    },
    {
      id: 'qa_delivery_and_assessment',
      label: isLive
        ? 'Follow pedagogical pacing and build in live formative checks'
        : 'Confirm structured pacing, formative check prompt, and QA watchpoints',
      detail: [
        aggregated.pedagogicalMethods[0]?.text
          ? `Method: ${aggregated.pedagogicalMethods[0].text}`
          : undefined,
        aggregated.assessmentCriteria[0]?.text
          ? `Check: ${aggregated.assessmentCriteria[0].text}`
          : undefined,
        aggregated.qualityWatchpoints[0]?.text
          ? `Watchpoint: ${aggregated.qualityWatchpoints[0].text}`
          : undefined,
      ]
        .filter(Boolean)
        .join(' | ') ||
        'Include a worked example, address common learner misconceptions, and provide a clear next-step check.',
      dimension: 'watchpoints',
      required: true,
    },
  ];

  return items;
}

export function formatLevelTag(level: CurriculumHierarchyLevel): string {
  switch (level) {
    case 'course':
      return 'Course';
    case 'unit':
      return 'Course Unit';
    case 'topic':
      return 'Topic';
    case 'subtopic':
      return 'Subtopic';
  }
}

export function buildEducationalistStarterSpec(params: {
  serviceId?: ServiceId | string;
  level: CurriculumHierarchyLevel;
  title?: string;
}): Required<CurriculumQualitySpec> {
  const { serviceId, level, title } = params;
  const label = title?.trim() || formatLevelTag(level);

  switch (serviceId) {
    case 'coach-education':
      return {
        learningOutcomes: [
          `Explain the tactical principles and coaching objectives behind ${label}`,
          `Demonstrate progressive drill design and live player corrective cues for ${label}`,
        ],
        competences: [
          'Session planning, spatial organization, and age-appropriate coaching communication',
          'Real-time error detection and constructive athlete feedback delivery',
        ],
        learningTools: [
          'Tactical magnetic board or digital pitch diagram',
          'Cones, bibs, stopwatch, and time-stamped match footage clips',
        ],
        pedagogicalMethods: [
          'Whole-Part-Whole demonstration with freeze-frame tactical questioning',
          'Guided discovery prompts followed by structured small-sided game progression',
        ],
        assessmentCriteria: [
          'Coach candidates articulate at least 2 coaching intervention triggers and safety adaptations',
        ],
        prerequisites: [
          'Foundational awareness of sport rules and warm-up safety standards',
        ],
        qualityWatchpoints: [
          'Always specify pitch safety spacing, player load ratios, and clear visual angles before camera demonstrations',
        ],
      };

    case 'referees-academy':
      return {
        learningOutcomes: [
          `Apply official Laws of the Game criteria accurately to ${label} match scenarios`,
          `Demonstrate decisive positioning, whistle tone, and signal mechanics for ${label}`,
        ],
        competences: [
          'Split-second law interpretation, angle selection, and match control composure',
          'Clear verbal and non-verbal communication with assistant officials and captains',
        ],
        learningTools: [
          'Current Law Handbook excerpts and match incident video angles',
          'Whistle, cards/flags, positioning diagram, and communication headset checklist',
        ],
        pedagogicalMethods: [
          'Incident clip freeze -> Law criteria breakdown -> Mechanics & signal rehearsal',
        ],
        assessmentCriteria: [
          'Correctly classify sanction severity and restart procedure across 3 sample match clips',
        ],
        prerequisites: [
          'Prior familiarity with basic field markings and standard restart laws',
        ],
        qualityWatchpoints: [
          'Distinguish clearly between careless, reckless, and excessive force thresholds using official law phrasing',
        ],
      };

    case 'code-academy':
      return {
        learningOutcomes: [
          `Implement clean, modular sports-tech logic covering ${label} with verifiable output`,
          `Diagnose and resolve edge cases, data validation gaps, and runtime bugs in ${label}`,
        ],
        competences: [
          'Structured problem decomposition, type-safe implementation, and debugging discipline',
          'Translating athletic or match telemetry requirements into maintainable software',
        ],
        learningTools: [
          'Code editor sandbox / terminal walkthrough with legible font sizing (16px+)',
          'Sample match/athlete JSON dataset and step-by-step architecture diagram',
        ],
        pedagogicalMethods: [
          'Live-coding think-aloud -> Intentional bug trace -> Refactor & verification check',
        ],
        assessmentCriteria: [
          'Working runnable solution passing boundary test cases plus brief code walkthrough explanation',
        ],
        prerequisites: [
          'Basic syntax literacy and workspace setup verified prior to recording',
        ],
        qualityWatchpoints: [
          'Avoid skipping error-handling lines; zoom code editor clearly and verify outputs live on screen',
        ],
      };

    case 'athlete-education':
    default:
      return {
        learningOutcomes: [
          `Define the core principles and performance benefits of ${label}`,
          `Execute step-by-step routines and self-monitoring habits for ${label} safely`,
        ],
        competences: [
          'Self-regulated training discipline, biomechanics awareness, and recovery literacy',
          'Applying evidence-based habits across weekly competition and study schedules',
        ],
        learningTools: [
          'Visual movement breakdown slides, training log template, and hydration/load checklist',
        ],
        pedagogicalMethods: [
          'Clear concept framing -> Step-by-step slow-motion demo -> Practical daily habit takeaway',
        ],
        assessmentCriteria: [
          'Learner reflection check or scenario quiz confirming safe execution standards',
        ],
        prerequisites: [
          'Review prior unit safety briefing and baseline readiness guidelines',
        ],
        qualityWatchpoints: [
          'Include clear medical/injury disclaimers, correct form cues, and avoid unverified performance myths',
        ],
      };
  }
}
