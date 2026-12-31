import { placementSummary } from '../../utils/educationLevels';
import { ReadMore } from '../common/ReadMore';
import React, { useRef, useState, useEffect } from 'react';
import {
  X,
  Plus,
  Trash2,
  Video,
  BookOpen,
  Link as LinkIcon,
  FileText,
  CheckCircle2,
  HelpCircle,
  Layers,
  Download,
  ExternalLink,
  Clock,
  Sparkles,
  BookMarked,
  AlignLeft,
  Award,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  UploadCloud,
  FileCheck,
  Edit3,
  Save,
  Check,
  Globe,
  Database,
  Percent,
} from 'lucide-react';
import { isSafeHttpUrl, notifyPopupError, safeFiniteNumber, sanitizeSafeHref } from '../../utils/safeHelpers';
import { normalizeSourceUrl, parseEmbeddableMedia } from '../../utils/mediaEmbed';
import { PopupMessageNotice } from '../PopupMessageNotice';
import {
  Course,
  CurriculumQualitySpec,
  Lesson,
  UnitTopic,
  UnitSubtopic,
  UnitVideo,
  UnitResource,
  UnitLink,
  UnitBook,
  UnitQuizQuestion,
  UnitExercise,
  EducatorAccount,
} from '../../types';
import { getReadableErrorMessage } from '../../firebase/errors';
import { educationService } from '../../services/educationService';
import { useAuth } from '../../context/AuthContext';
import {
  readLocalDocumentFile,
  CURATED_EXTERNAL_FILE_SOURCES,
  ExternalFileSource,
} from '../../utils/fileUpload';
import { InAppMediaViewerModal, InAppMediaItem } from '../education/InAppMediaViewerModal';
import { CurriculumQualitySpecEditor } from '../education/CurriculumQualitySpecEditor';
import { EducatorLectureQualityNotice } from '../education/EducatorLectureQualityNotice';
import {
  buildPreLectureQAChecklist,
  extractNormalizedQualitySpec,
  normalizeSpecLines,
  resolveCurriculumHierarchyBrief,
  resolveTopicSubtopics,
} from '../../utils/curriculumQuality';
import { moved, orderedModules, partNumber, STANDARD_ACADEMIC_YEARS, STANDARD_SEMESTERS, unitNumber } from '../../utils/academicStructure';
import { MoveButtons } from './ModuleActions';
import {
  convertUgxToUsd,
  formatUgx,
  formatUsd,
  resolveCoursePricing,
  useForexRate,
} from '../../utils/forex';
import { clampPercentage, computeEqualPercentages } from '../../utils/unitPricing';
import { getActiveEducators, resolveActiveInstructor } from '../../utils/instructorResolver';

interface CourseUnitContentModalProps {
  course: Course;
  unit: Lesson | null;
  /** For a new unit: the module in which "Add sub-module" was pressed. */
  moduleId?: string;
  allCourseUnits?: Lesson[];
  isOpen: boolean;
  educators?: EducatorAccount[];
  onClose: () => void;
  onSave: (updatedLesson: Lesson) => Promise<void>;
}

type ContentTab = 'overview' | 'topics' | 'videos' | 'resources' | 'books' | 'links' | 'exercises' | 'quiz';

export const CourseUnitContentModal: React.FC<CourseUnitContentModalProps> = ({
  course,
  unit,
  moduleId: startModuleId,
  allCourseUnits = [],
  isOpen,
  educators = [],
  onClose,
  onSave,
}) => {
  const { user, profile } = useAuth();
  const { rateData } = useForexRate();
  const [activeTab, setActiveTab] = useState<ContentTab>('overview');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessageState] = useState<string | null>(null);
  const setErrorMessage = (msg: string | null) => {
    setErrorMessageState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Module Editor Issue',
        where: 'Module Content Editor · Details',
        message: msg,
        source: 'CourseUnitContentModal',
      });
    }
  };
  const [previewMediaItem, setPreviewMediaItem] = useState<InAppMediaItem | null>(null);

  // Lesson core state
  const [title, setTitle] = useState(unit?.title || '');
  const modules = orderedModules(course);
  const [moduleId, setModuleId] = useState(unit?.moduleId || startModuleId || '');
  const [shown, setShown] = useState(unit?.publicationStatus !== 'draft');
  const [year, setYear] = useState(unit?.year || course.year || 'Year 1');
  const [semester, setSemester] = useState(unit?.semester || course.semester || 'Semester 1');
  const [description, setDescription] = useState(unit?.description || '');
  const [content, setContent] = useState(unit?.content || '');
  const [contentType, setContentType] = useState<Lesson['contentType']>(unit?.contentType || 'article');
  const [estimatedDuration, setEstimatedDuration] = useState(unit?.estimatedDuration || '45 mins');
  const [keyTakeaways, setKeyTakeaways] = useState<string[]>(unit?.keyTakeaways || []);
  const [unitQualitySpec, setUnitQualitySpec] = useState<CurriculumQualitySpec>(() =>
    extractNormalizedQualitySpec(unit)
  );
  const [feePercentage, setFeePercentage] = useState<number>(() =>
    typeof unit?.feePercentage === 'number' ? clampPercentage(unit.feePercentage) : 50
  );

  // Unit Assigned Instructor State (Requirement: Every unit must have an assigned registered educator)
  const [educatorsList, setEducatorsList] = useState<EducatorAccount[]>(() => getActiveEducators(educators));
  const [instructorId, setInstructorId] = useState(unit?.instructorId || course.instructorId || '');
  const [instructorName, setInstructorName] = useState(unit?.instructorName || course.instructorName || '');
  const [instructorRole, setInstructorRole] = useState(unit?.instructorRole || course.instructorRole || 'Module Instructor');
  const [instructorEmail, setInstructorEmail] = useState(unit?.instructorEmail || course.instructorEmail || '');
  const [deletedInstructorNotice, setDeletedInstructorNotice] = useState(false);

  // Educational rich content collections
  const [topics, setTopics] = useState<UnitTopic[]>(unit?.topics || []);
  const [videos, setVideos] = useState<UnitVideo[]>(unit?.videos || []);
  const [resources, setResources] = useState<UnitResource[]>(unit?.resources || []);
  const [links, setLinks] = useState<UnitLink[]>(unit?.links || []);
  const [books, setBooks] = useState<UnitBook[]>(unit?.books || []);
  const [exercises, setExercises] = useState<UnitExercise[]>(unit?.exercises || []);
  const [quizQuestions, setQuizQuestions] = useState<UnitQuizQuestion[]>(unit?.quizQuestions || []);

  useEffect(() => {
    if (educators !== undefined) {
      setEducatorsList(getActiveEducators(educators));
    } else {
      educationService.getEducators().then((list) => {
        setEducatorsList(getActiveEducators(list || []));
      });
    }
  }, [educators]);

  // Fills the form once for each unit. Later updates of the page behind it must not replace what is being typed.
  const filledFor = useRef('');
  const newUnitId = useRef('');
  useEffect(() => {
    const key = isOpen ? `${course.id}|${unit?.id || `new ${startModuleId || ''}`}|${educatorsList.length}` : '';
    if (filledFor.current === key) return;
    filledFor.current = key;
    const direct = orderedModules(course).find((m) => m.direct && m.id === startModuleId);
    if (isOpen && !unit && direct) setActiveTab('topics');
    const otherUnits = allCourseUnits.filter((u) => u.id !== unit?.id);
    const otherExplicitSum = otherUnits.reduce(
      (sum, u) => sum + (typeof u.feePercentage === 'number' ? clampPercentage(u.feePercentage) : 0),
      0
    );

    if (unit) {
      setTitle(unit.title || '');
      setModuleId(unit.moduleId || '');
      setShown(unit.publicationStatus !== 'draft');
      setYear(unit.year || course.year || 'Year 1');
      setSemester(unit.semester || course.semester || 'Semester 1');
      setDescription(unit.description || '');
      setContent(unit.content || '');
      setContentType(unit.contentType || 'article');
      setEstimatedDuration(unit.estimatedDuration || '45 mins');
      setKeyTakeaways(unit.keyTakeaways || []);
      setUnitQualitySpec(extractNormalizedQualitySpec(unit));
      if (typeof unit.feePercentage === 'number') {
        setFeePercentage(clampPercentage(unit.feePercentage));
      } else {
        const equal = computeEqualPercentages(Math.max(1, allCourseUnits.length));
        setFeePercentage(equal[0] ?? 100);
      }

      const resolvedUnitInstructor = resolveActiveInstructor(
        {
          instructorId: unit.instructorId,
          instructorName: unit.instructorName,
          instructorRole: unit.instructorRole,
          instructorEmail: unit.instructorEmail,
        },
        educatorsList
      );
      if (resolvedUnitInstructor.isAssigned) {
        setInstructorId(resolvedUnitInstructor.instructorId || '');
        setInstructorName(resolvedUnitInstructor.instructorName);
        setInstructorRole(resolvedUnitInstructor.instructorRole || 'Module Instructor');
        setInstructorEmail(resolvedUnitInstructor.instructorEmail || '');
        setDeletedInstructorNotice(false);
      } else {
        const hadDeletedAssignee = resolvedUnitInstructor.isDeletedOrMissing;
        const resolvedCourseInstructor = resolveActiveInstructor(course, educatorsList);
        if (!hadDeletedAssignee && resolvedCourseInstructor.isAssigned) {
          setInstructorId(resolvedCourseInstructor.instructorId || '');
          setInstructorName(resolvedCourseInstructor.instructorName);
          setInstructorRole(unit.instructorRole || resolvedCourseInstructor.instructorRole || 'Module Instructor');
          setInstructorEmail(resolvedCourseInstructor.instructorEmail || '');
          setDeletedInstructorNotice(false);
        } else {
          setInstructorId('');
          setInstructorName('');
          setInstructorRole(unit.instructorRole || 'Module Instructor');
          setInstructorEmail('');
          setDeletedInstructorNotice(hadDeletedAssignee);
        }
      }
      setTopics(unit.topics || []);
      setVideos(unit.videos || []);
      setResources(unit.resources || []);
      setLinks(unit.links || []);
      setBooks(unit.books || []);
      setExercises(unit.exercises || []);
      setQuizQuestions(unit.quizQuestions || []);
    } else {
      setTitle(direct?.title || '');
      setModuleId(startModuleId || '');
      setShown(true);
      setYear(course.year || 'Year 1');
      setSemester(course.semester || 'Semester 1');
      setDescription('');
      setContent('');
      setContentType('article');
      setEstimatedDuration('45 mins');
      setKeyTakeaways([]);
      setUnitQualitySpec(extractNormalizedQualitySpec(null));
      const hasAnyExplicit = otherUnits.some((u) => typeof u.feePercentage === 'number' && u.feePercentage > 0);
      if (hasAnyExplicit && otherExplicitSum < 100) {
        setFeePercentage(Number((100 - otherExplicitSum).toFixed(2)));
      } else {
        const equal = computeEqualPercentages(otherUnits.length + 1);
        setFeePercentage(equal[0] ?? 100);
      }

      const resolvedCourseInstructor = resolveActiveInstructor(course, educatorsList);
      const defaultEdu =
        (resolvedCourseInstructor.isAssigned
          ? educatorsList.find((e) => (e.id || e.uid) === resolvedCourseInstructor.instructorId)
          : undefined) || educatorsList[0];
      if (defaultEdu) {
        setInstructorId(defaultEdu.id || defaultEdu.uid || '');
        setInstructorName(defaultEdu.displayName);
        setInstructorRole(defaultEdu.title || 'Module Instructor');
        setInstructorEmail(defaultEdu.email);
      } else {
        setInstructorId('');
        setInstructorName('');
        setInstructorRole('Module Instructor');
        setInstructorEmail('');
      }
      setDeletedInstructorNotice(false);

      setTopics([]);
      setVideos([]);
      setResources([]);
      setLinks([]);
      setBooks([]);
      setExercises([]);
      setQuizQuestions([]);
    }
  }, [unit, startModuleId, isOpen, course, educatorsList, allCourseUnits]);

  // Form states for adding items
  const [newTopic, setNewTopic] = useState<Partial<UnitTopic>>({ title: '', duration: '15 mins', content: '', description: '' });
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [topicKeyPointsInput, setTopicKeyPointsInput] = useState<string>('');
  const [newTopicQualitySpec, setNewTopicQualitySpec] = useState<CurriculumQualitySpec>(() =>
    extractNormalizedQualitySpec(null)
  );
  const [topicSubtopics, setTopicSubtopics] = useState<UnitSubtopic[]>([]);
  const [newSubtopic, setNewSubtopic] = useState<Partial<UnitSubtopic>>({
    title: '',
    duration: '10 mins',
    description: '',
    content: '',
  });
  const [editingSubtopicId, setEditingSubtopicId] = useState<string | null>(null);
  const [newSubtopicQualitySpec, setNewSubtopicQualitySpec] = useState<CurriculumQualitySpec>(() =>
    extractNormalizedQualitySpec(null)
  );
  const [expandedTopicIds, setExpandedTopicIds] = useState<Record<string, boolean>>({});

  // Local File Upload & Curated Sources State for Resources
  const [uploadingLocalFile, setUploadingLocalFile] = useState(false);
  const [uploadedFileMeta, setUploadedFileMeta] = useState<{ name: string; size: string } | null>(null);
  const [fileUploadError, setFileUploadErrorState] = useState<string | null>(null);
  const setFileUploadError = (msg: string | null) => {
    setFileUploadErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Module File Upload Issue',
        where: 'Module Content Editor · Resource Upload',
        message: msg,
        source: 'CourseUnitContentModal.upload',
      });
    }
  };
  const [showSourcesPanel, setShowSourcesPanel] = useState(false);

  const [newVideo, setNewVideo] = useState<Partial<UnitVideo>>({
    title: '',
    url: '',
    duration: '12 mins',
    description: '',
    provider: 'youtube',
    topicId: '',
    topicTitle: '',
    subtopicId: '',
    subtopicTitle: '',
  });
  const [videoQaCheckedIds, setVideoQaCheckedIds] = useState<string[]>([]);
  const [videoQaError, setVideoQaError] = useState(false);
  const [newResource, setNewResource] = useState<Partial<UnitResource>>({ title: '', url: '', type: 'pdf', fileSize: '2.4 MB', description: '' });
  const [newLink, setNewLink] = useState<Partial<UnitLink>>({ title: '', url: '', description: '' });
  const [newBook, setNewBook] = useState<Partial<UnitBook>>({ title: '', author: '', recommendedChapters: 'Chapters 1-3', isbnOrLink: '', description: '' });
  const [newExercise, setNewExercise] = useState<Partial<UnitExercise>>({
    title: '',
    instructions: '',
    deliverableType: 'practical_task',
    difficulty: 'beginner',
    expectedDuration: '30 mins',
    hints: ['Analyze the primary parameters', 'Structure your response clearly'],
  });
  const [newMCQ, setNewMCQ] = useState<Partial<UnitQuizQuestion>>({
    question: '',
    options: ['', '', '', ''],
    correctOptionIndex: 0,
    explanation: '',
    points: 5,
  });

  const chosenModule = modules.find((m) => m.id === moduleId);
  /** This is the module itself: it holds its topics directly. */
  const isModule = Boolean(chosenModule?.direct) || !modules.length;
  const word = isModule ? 'module' : 'sub-module';
  const editedTopicIndex = topics.findIndex((t) => t.id === editingTopicId);
  /** The number of this unit, as long as it stays in its module. */
  const number = chosenModule?.direct ? String(modules.indexOf(chosenModule) + 1) : unit && (unit.moduleId || '') === (chosenModule?.id || '') ? unitNumber(unit.id, allCourseUnits, course) : '';
  const editedTopicNumber = editedTopicIndex >= 0 ? partNumber(number, editedTopicIndex) : '';

  // Handle Save
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!title.trim()) {
      setErrorMessage(`Please provide a title for this ${word}.`);
      return;
    }
    if (newTopic.title?.trim() || newSubtopic.title?.trim()) {
      setActiveTab('topics');
      setErrorMessage(
        newSubtopic.title?.trim()
          ? `The sub-topic "${newSubtopic.title.trim()}" is not added yet. Press "${editingSubtopicId ? 'Update Subtopic' : 'Add Subtopic to Topic'}", then "${editingTopicId ? 'Save Topic Changes' : 'Add Topic'}", or empty its title.`
          : `The topic "${newTopic.title!.trim()}" is not saved yet. Press "${editingTopicId ? 'Save Topic Changes' : 'Add Topic'}" first, or empty its title.`
      );
      return;
    }
    const module = modules.find((m) => m.id === moduleId);

    setSaving(true);
    try {
      // Pressing Save again after a problem must not make a second unit.
      const lessonId = unit?.id || (newUnitId.current ||= `lesson_${course.id}_${Date.now()}`);
      const updatedLesson: Lesson = {
        id: lessonId,
        courseId: course.id,
        moduleId: module?.id,
        category: unit?.category || course.category,
        subcategory: unit?.subcategory || course.subcategory,
        subcategoryId: unit?.subcategoryId || course.subcategoryId,
        year: module?.year || year.trim() || 'Year 1',
        semester: module?.semester || semester.trim() || 'Semester 1',
        title: title.trim(),
        description: description.trim(),
        content: content.trim(),
        contentType,
        sortOrder: unit?.sortOrder || allCourseUnits.length + 1,
        estimatedDuration: estimatedDuration.trim() || '45 mins',
        keyTakeaways: keyTakeaways.filter((t) => t.trim().length > 0),
        learningOutcomes: normalizeSpecLines(unitQualitySpec.learningOutcomes),
        competences: normalizeSpecLines(unitQualitySpec.competences),
        learningTools: normalizeSpecLines(unitQualitySpec.learningTools),
        pedagogicalMethods: normalizeSpecLines(unitQualitySpec.pedagogicalMethods),
        assessmentCriteria: normalizeSpecLines(unitQualitySpec.assessmentCriteria),
        prerequisites: normalizeSpecLines(unitQualitySpec.prerequisites),
        qualityWatchpoints: normalizeSpecLines(unitQualitySpec.qualityWatchpoints),
        publicationStatus: shown ? 'published' : 'draft',
        // In a course with modules the price belongs to the module, so a share is not changed here.
        feePercentage: course.modules?.length ? unit?.feePercentage : clampPercentage(feePercentage),
        instructorId: instructorId || course.instructorId,
        instructorName: instructorName.trim() || course.instructorName || '',
        instructorRole: instructorRole.trim() || course.instructorRole || 'Module Instructor',
        instructorEmail: instructorEmail?.trim() || course.instructorEmail,
        topics,
        videos,
        resources,
        links,
        books,
        exercises,
        quizQuestions,
      };

      await onSave(updatedLesson);
      onClose();
    } catch (err) {
      console.info('Failed to save unit content:', err);
      setErrorMessage(getReadableErrorMessage(err, 'Failed to save module content. Please check all fields and retry.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddExercise = () => {
    if (!newExercise.title?.trim() || !newExercise.instructions?.trim()) {
      setErrorMessage('Please enter both an exercise title and instructions before adding.');
      return;
    }
    setErrorMessage(null);
    const item: UnitExercise = {
      id: `ex_${Date.now()}`,
      title: newExercise.title.trim(),
      instructions: newExercise.instructions.trim(),
      deliverableType: (newExercise.deliverableType as any) || 'practical_task',
      difficulty: (newExercise.difficulty as any) || 'beginner',
      expectedDuration: newExercise.expectedDuration?.trim() || '30 mins',
      hints: newExercise.hints?.filter((h) => h.trim().length > 0) || ['Review module principles'],
    };
    setExercises([...exercises, item]);
    setNewExercise({
      title: '',
      instructions: '',
      deliverableType: 'practical_task',
      difficulty: 'beginner',
      expectedDuration: '30 mins',
      hints: ['Review foundational lecture concepts before beginning'],
    });
  };

  // Add or Edit Subtopic inside current Topic draft
  const handleSaveSubtopicDraft = () => {
    if (!newSubtopic.title?.trim()) {
      setErrorMessage('Please enter a subtopic title before adding.');
      return;
    }
    setErrorMessage(null);
    const cleanedSpec = extractNormalizedQualitySpec(newSubtopicQualitySpec);
    const subtopicRecord: UnitSubtopic = {
      id: editingSubtopicId || `subtopic_${Date.now()}`,
      title: newSubtopic.title.trim(),
      duration: newSubtopic.duration?.trim() || '10 mins',
      description: newSubtopic.description?.trim() || '',
      content: newSubtopic.content?.trim() || '',
      ...cleanedSpec,
    };

    if (editingSubtopicId) {
      setTopicSubtopics((prev) =>
        prev.map((s) => (s.id === editingSubtopicId ? subtopicRecord : s))
      );
      setEditingSubtopicId(null);
    } else {
      setTopicSubtopics((prev) => [...prev, subtopicRecord]);
    }
    setNewSubtopic({ title: '', duration: '10 mins', description: '', content: '' });
    setNewSubtopicQualitySpec(extractNormalizedQualitySpec(null));
  };

  const handleStartEditSubtopic = (sub: UnitSubtopic) => {
    setEditingSubtopicId(sub.id);
    setNewSubtopic({
      title: sub.title,
      duration: sub.duration || '10 mins',
      description: sub.description || '',
      content: sub.content || '',
    });
    setNewSubtopicQualitySpec(extractNormalizedQualitySpec(sub));
  };

  const handleCancelEditSubtopic = () => {
    setEditingSubtopicId(null);
    setNewSubtopic({ title: '', duration: '10 mins', description: '', content: '' });
    setNewSubtopicQualitySpec(extractNormalizedQualitySpec(null));
  };

  // Add or Edit Topic Helper with In-Depth Pedagogical Content, Subtopics & QA Specs
  const handleSaveTopic = () => {
    if (!newTopic.title?.trim()) {
      setErrorMessage('Please enter a topic title before saving the module topic.');
      return;
    }
    setErrorMessage(null);

    const parsedKeyPoints = topicKeyPointsInput
      .split('\n')
      .map((k) => k.trim())
      .filter((k) => k.length > 0);
    const cleanedTopicSpec = extractNormalizedQualitySpec(newTopicQualitySpec);

    if (editingTopicId) {
      // Update existing topic
      setTopics(
        topics.map((t) => {
          if (t.id === editingTopicId) {
            return {
              ...t,
              title: newTopic.title!.trim(),
              duration: newTopic.duration?.trim() || '15 mins',
              description: newTopic.description?.trim() || '',
              content: newTopic.content?.trim() || '',
              keyPoints: parsedKeyPoints.length > 0 ? parsedKeyPoints : t.keyPoints,
              subtopics: topicSubtopics,
              ...cleanedTopicSpec,
            };
          }
          return t;
        })
      );
      setEditingTopicId(null);
    } else {
      // Add brand new topic
      const item: UnitTopic = {
        id: `topic_${Date.now()}`,
        title: newTopic.title.trim(),
        duration: newTopic.duration?.trim() || '15 mins',
        description: newTopic.description?.trim() || '',
        content: newTopic.content?.trim() || '',
        keyPoints: parsedKeyPoints,
        subtopics: topicSubtopics,
        ...cleanedTopicSpec,
      };
      setTopics([...topics, item]);
    }

    setNewTopic({ title: '', duration: '15 mins', content: '', description: '' });
    setTopicKeyPointsInput('');
    setNewTopicQualitySpec(extractNormalizedQualitySpec(null));
    setTopicSubtopics([]);
    handleCancelEditSubtopic();
  };

  const handleStartEditTopic = (topic: UnitTopic) => {
    setEditingTopicId(topic.id);
    setNewTopic({
      title: topic.title,
      duration: topic.duration || '15 mins',
      description: topic.description || '',
      content: topic.content || '',
    });
    setTopicKeyPointsInput(topic.keyPoints && topic.keyPoints.length > 0 ? topic.keyPoints.join('\n') : '');
    setNewTopicQualitySpec(extractNormalizedQualitySpec(topic));
    setTopicSubtopics(resolveTopicSubtopics(topic));
    handleCancelEditSubtopic();
    // Ensure active tab is topics
    setActiveTab('topics');
  };

  const handleCancelEditTopic = () => {
    setEditingTopicId(null);
    setNewTopic({ title: '', duration: '15 mins', content: '', description: '' });
    setTopicKeyPointsInput('');
    setNewTopicQualitySpec(extractNormalizedQualitySpec(null));
    setTopicSubtopics([]);
    handleCancelEditSubtopic();
  };

  // Local File Upload Handler for Unit Resources
  const handleLocalResourceUpload = async (file: File) => {
    setFileUploadError(null);
    setUploadingLocalFile(true);
    try {
      const res = await readLocalDocumentFile(file);
      const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]/g, ' ');
      setNewResource({
        title: cleanTitle,
        url: res.dataUrl,
        type: res.detectedType,
        fileSize: res.fileSizeFormatted,
        description: `Uploaded document (${res.fileName})`,
      });
      setUploadedFileMeta({ name: res.fileName, size: res.fileSizeFormatted });
    } catch (err: any) {
      console.info('Local file upload notice:', err);
      setFileUploadError(getReadableErrorMessage(err, 'Could not read local file. Please try another file.'));
    } finally {
      setUploadingLocalFile(false);
    }
  };

  const handleSelectCuratedSource = (source: ExternalFileSource) => {
    setNewResource((prev) => ({
      ...prev,
      title: prev.title || `${source.name} Study Resource`,
      url: source.sampleUrl,
      type: source.category === 'data' ? 'sheet' : 'pdf',
      description: source.description,
    }));
    setShowSourcesPanel(false);
  };

  const selectedVideoTopic = topics.find((t) => t.id === newVideo.topicId) || null;
  const videoTopicSubtopics = resolveTopicSubtopics(selectedVideoTopic);
  const selectedVideoSubtopic =
    videoTopicSubtopics.find((s) => s.id === newVideo.subtopicId) || null;

  const activeUnitDraftForBrief: Lesson = {
    id: unit?.id || 'draft_unit',
    courseId: course.id,
    title: title || 'Module',
    description,
    content,
    contentType,
    sortOrder: unit?.sortOrder || 1,
    estimatedDuration,
    keyTakeaways,
    publicationStatus: 'published',
    ...unitQualitySpec,
    topics,
  };

  const unitVideoBrief = resolveCurriculumHierarchyBrief({
    course,
    lesson: activeUnitDraftForBrief,
    topic: selectedVideoTopic,
    subtopic: selectedVideoSubtopic,
  });

  const handleAddVideo = () => {
    if (!newVideo.title?.trim() || !newVideo.url?.trim()) {
      setErrorMessage('Please provide both a video title and a valid video URL before adding.');
      return;
    }
    const rawVideoInput = newVideo.url.trim();
    const isBareYouTubeId = /^[a-zA-Z0-9_-]{11}$/.test(rawVideoInput);
    const normalizedVideoUrl = isBareYouTubeId ? rawVideoInput : normalizeSourceUrl(rawVideoInput);
    const safeVideoUrl = isBareYouTubeId
      ? rawVideoInput
      : sanitizeSafeHref(normalizedVideoUrl, { allowSafeAttachmentDataUri: true });
    const parsedVideo = parseEmbeddableMedia(normalizedVideoUrl, 'video');
    if (!safeVideoUrl || !parsedVideo.canEmbed) {
      setErrorMessage('Please enter a valid, safe video URL (YouTube, Vimeo, Google Drive, or HTTPS MP4/WebM) without scripts or credentials.');
      return;
    }
    const requiredQaIds = buildPreLectureQAChecklist({
      mode: 'unit_video',
      brief: unitVideoBrief,
    })
      .filter((item) => item.required)
      .map((item) => item.id);
    const missingChecks = requiredQaIds.filter((id) => !videoQaCheckedIds.includes(id));
    if (missingChecks.length > 0) {
      setVideoQaError(true);
      setErrorMessage(
        'Please review the Curriculum "About" & QA Notice below and confirm all pre-upload quality checks before attaching this video.'
      );
      return;
    }
    setVideoQaError(false);
    setErrorMessage(null);
    const item: UnitVideo = {
      id: `vid_${Date.now()}`,
      title: newVideo.title.trim(),
      url: safeVideoUrl,
      duration: newVideo.duration?.trim() || '15 mins',
      description: newVideo.description?.trim() || '',
      provider: (newVideo.provider as any) || 'youtube',
      topicId: selectedVideoTopic?.id || undefined,
      topicTitle: selectedVideoTopic?.title || undefined,
      subtopicId: selectedVideoSubtopic?.id || undefined,
      subtopicTitle: selectedVideoSubtopic?.title || undefined,
      qaDeliveryAck: {
        confirmedAt: new Date().toISOString(),
        confirmedBy: user?.uid || 'admin',
        confirmedByName: profile?.displayName || user?.email || 'Curriculum Admin',
        mode: 'unit_video',
        checkedItems: videoQaCheckedIds,
        scopeSummary: unitVideoBrief.scopePath,
        missingAdminSpecs: unitVideoBrief.completeness.missingAdminSpecs,
      },
    };
    setVideos([...videos, item]);
    setNewVideo({
      title: '',
      url: '',
      duration: '12 mins',
      description: '',
      provider: 'youtube',
      topicId: '',
      topicTitle: '',
      subtopicId: '',
      subtopicTitle: '',
    });
    setVideoQaCheckedIds([]);
  };

  const handleAddResource = () => {
    if (!newResource.title?.trim() || !newResource.url?.trim()) {
      setErrorMessage('Please provide both a resource title and a file or document link before adding.');
      return;
    }
    const normalizedResourceUrl = normalizeSourceUrl(newResource.url);
    const safeResourceUrl = sanitizeSafeHref(normalizedResourceUrl, { allowSafeAttachmentDataUri: true });
    if (!safeResourceUrl) {
      setErrorMessage('Document link was rejected because it uses an unsafe scheme or malformed URL. Upload a verified file or enter a valid HTTPS link.');
      return;
    }
    setErrorMessage(null);
    const item: UnitResource = {
      id: `res_${Date.now()}`,
      title: newResource.title.trim(),
      url: safeResourceUrl,
      type: (newResource.type as any) || 'pdf',
      fileSize: newResource.fileSize?.trim() || '1.8 MB',
      description: newResource.description?.trim() || '',
    };
    setResources([...resources, item]);
    setNewResource({ title: '', url: '', type: 'pdf', fileSize: '2.4 MB', description: '' });
    setUploadedFileMeta(null);
  };

  const handleAddLink = () => {
    if (!newLink.title?.trim() || !newLink.url?.trim()) {
      setErrorMessage('Please enter both a link title and a valid URL before adding.');
      return;
    }
    const normalizedLinkUrl = normalizeSourceUrl(newLink.url);
    if (!isSafeHttpUrl(normalizedLinkUrl)) {
      setErrorMessage('Please enter a valid web URL starting with https:// or http:// (without embedded credentials or script schemes).');
      return;
    }
    setErrorMessage(null);
    const item: UnitLink = {
      id: `link_${Date.now()}`,
      title: newLink.title.trim(),
      url: normalizedLinkUrl,
      description: newLink.description?.trim() || '',
    };
    setLinks([...links, item]);
    setNewLink({ title: '', url: '', description: '' });
  };

  const handleAddBook = () => {
    if (!newBook.title?.trim() || !newBook.author?.trim()) {
      setErrorMessage('Please enter both the book title and author name before adding.');
      return;
    }
    setErrorMessage(null);
    const item: UnitBook = {
      id: `book_${Date.now()}`,
      title: newBook.title.trim(),
      author: newBook.author.trim(),
      recommendedChapters: newBook.recommendedChapters?.trim() || '',
      isbnOrLink: newBook.isbnOrLink?.trim() || '',
      description: newBook.description?.trim() || '',
    };
    setBooks([...books, item]);
    setNewBook({ title: '', author: '', recommendedChapters: 'Chapters 1-3', isbnOrLink: '', description: '' });
  };

  const handleAddMCQ = () => {
    if (!newMCQ.question?.trim() || !newMCQ.options || newMCQ.options.some((o) => !o.trim())) {
      setErrorMessage('Please enter the question text and fill in all four answer options before adding.');
      return;
    }
    setErrorMessage(null);
    const item: UnitQuizQuestion = {
      id: `mcq_${Date.now()}`,
      question: newMCQ.question.trim(),
      options: newMCQ.options.map((o) => o.trim()),
      correctOptionIndex: newMCQ.correctOptionIndex ?? 0,
      explanation: newMCQ.explanation?.trim() || 'Comprehensive rationale based on curriculum principles.',
      points: newMCQ.points || 5,
    };
    setQuizQuestions([...quizQuestions, item]);
    setNewMCQ({
      question: '',
      options: ['', '', '', ''],
      correctOptionIndex: 0,
      explanation: '',
      points: 5,
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs animate-in fade-in">
      <div className="relative w-full max-w-4xl max-h-[92vh] bg-white border border-slate-200 rounded-3xl shadow-2xl flex flex-col text-slate-900 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200">
                Senior Curriculum Builder
              </span>
              {course.category && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                  {placementSummary(course)}
                </span>
              )}
              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                {year} • {semester}
              </span>
              <span className="text-xs text-slate-500 font-medium min-w-0 wrap-break-word max-w-xs sm:max-w-md">
                Course: {course.title}
              </span>
            </div>
            <h3 className="font-extrabold text-lg text-slate-900 mt-0.5">
              {unit ? `Edit ${word}: ${unit.title}` : `New ${word}${title && isModule ? `: ${title}` : ''}`}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Alert Banner */}
        {errorMessage && (
          <div className="mx-6 mt-4 shrink-0">
            <PopupMessageNotice
              variant="error"
              title={`The ${word} is not saved`}
              message={errorMessage}
              onDismiss={() => setErrorMessage(null)}
            />
          </div>
        )}

        {/* Tab Navigation Menu */}
        <div className="flex items-center gap-1 px-6 pt-2 border-b border-slate-200 bg-white flex-wrap text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'overview'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <AlignLeft className="w-3.5 h-3.5" />
            <span>1. Module Overview & Text</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('topics')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'topics'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>2. Topics ({topics.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('videos')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'videos'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            <span>3. Videos ({videos.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('resources')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'resources'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>4. Resources & PDFs ({resources.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('books')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'books'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookMarked className="w-3.5 h-3.5" />
            <span>5. Books ({books.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('links')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'links'
                ? 'border-[#245BFF] text-[#245BFF]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" />
            <span>6. Links ({links.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('exercises')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'exercises'
                ? 'border-[#245BFF] text-[#245BFF]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            <span>7. Exercises ({exercises.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('quiz')}
            className={`px-3 py-2 border-b-2 font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'quiz'
                ? 'border-[#245BFF] text-[#245BFF]'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>8. MCQ Quiz ({quizQuestions.length})</span>
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs text-slate-700">
          
          {/* TAB 1: OVERVIEW & CORE TEXT */}
          {activeTab === 'overview' && (
            <div className="space-y-4">
              {/* ASSIGNED COURSE UNIT INSTRUCTOR (Mandatory Requirement) */}
              <div className="p-4 rounded-xl bg-linear-to-r from-blue-50/80 to-slate-50 border border-blue-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-blue-600" />
                    <span>Module Instructor</span>
                  </label>
                  <span className="text-[10px] font-bold text-blue-700 bg-blue-100 border border-blue-200 px-2 py-0.5 rounded uppercase">
                    Can be added later
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Choose the educator who teaches this module. You can save the module now and choose the educator later.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Select Registered Educator
                    </label>
                    <select
                      value={instructorId || ''}
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const found = educatorsList.find((edu) => (edu.id || edu.uid) === selectedId);
                        if (found) {
                          setInstructorId(found.id || found.uid || '');
                          setInstructorName(found.displayName);
                          setInstructorRole(found.title || 'Module Instructor');
                          setInstructorEmail(found.email);
                          setDeletedInstructorNotice(false);
                        } else {
                          setInstructorId('');
                          setInstructorName('');
                          setInstructorRole('');
                          setInstructorEmail('');
                        }
                      }}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    >
                      <option value="">-- Choose Registered Educator / Instructor --</option>
                      {educatorsList.map((edu) => (
                        <option key={edu.id || edu.uid} value={edu.id || edu.uid}>
                          {edu.displayName} — {edu.title || 'Educator'} ({edu.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Instructor Role / Title in this Module
                    </label>
                    <select
                      value={instructorRole || 'Module Instructor'}
                      onChange={(e) => setInstructorRole(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-medium"
                    >
                      <option value="Module Instructor">Module Instructor</option>
                      <option value="Course Lead Instructor">Course Lead Instructor</option>
                      <option value="Lead Lecturer">Lead Lecturer</option>
                      <option value="Assistant Instructor">Assistant Instructor</option>
                      <option value="Practicum & Drill Instructor">Practicum & Drill Instructor</option>
                      <option value="Assessment & Grading Evaluator">Assessment & Grading Evaluator</option>
                      <option value="Technical Lab Instructor">Technical Lab Instructor</option>
                      <option value="Field & Tactics Instructor">Field & Tactics Instructor</option>
                      <option value="Guest Specialist / Industry Expert">Guest Specialist / Industry Expert</option>
                      <option value="Tutor / Academic Mentor">Tutor / Academic Mentor</option>
                    </select>
                  </div>
                </div>

                {instructorName ? (
                  <div className="p-3 rounded-xl bg-white border border-blue-200 flex items-center justify-between shadow-2xs">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-sm shadow-xs">
                        {instructorName.charAt(0)}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                          <span>{instructorName}</span>
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-100 text-blue-800">
                            Verified
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {instructorRole || 'Module Instructor'} {instructorEmail ? `• ${instructorEmail}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Check className="w-3 h-3 text-emerald-600" />
                      Assigned to Module Study Room
                    </span>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      {deletedInstructorNotice
                        ? 'The educator of this module was removed. You can choose another one above.'
                        : 'No educator yet. That is fine: you can save now and choose one later.'}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-900 mb-1">{isModule ? 'Module Title *' : 'Sub-module Title *'}</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Computer Fundamentals (the number is added by itself)"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              {isModule && chosenModule && (
                <p className="rounded-xl border border-teal-200/80 bg-teal-50/60 p-3 text-xs text-slate-800">
                  Module {modules.indexOf(chosenModule) + 1} is in {chosenModule.year}, {chosenModule.semester}. Its topics belong to it directly. Close this window and press the pencil at the module to change this.
                </p>
              )}
              {modules.length > 0 && !isModule && (
                <div className="p-4 rounded-xl bg-teal-50/60 border border-teal-200/80">
                  <label htmlFor="unit-module" className="block text-[11px] font-bold text-slate-800 mb-1">
                    Module
                  </label>
                  <select
                    id="unit-module"
                    value={modules.some((m) => m.id === moduleId) ? moduleId : ''}
                    onChange={(e) => setModuleId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-teal-100 focus:border-teal-600"
                  >
                    <option value="">Not in a module</option>
                    {modules.map((m, i) => !m.direct && (
                      <option key={m.id} value={m.id}>
                        Module {i + 1}: {m.title} ({m.year}, {m.semester})
                      </option>
                    ))}
                  </select>
                  {chosenModule && (
                    <p className="mt-1.5 text-[11px] text-slate-700">
                      This sub-module is in {chosenModule.year}, {chosenModule.semester}, like its module. {number ? `Its number is ${number}.` : 'It gets its number when you save it.'}
                    </p>
                  )}
                </div>
              )}

              <label className="flex items-start gap-2 text-xs text-slate-800">
                <input type="checkbox" checked={shown} onChange={(e) => setShown(e.target.checked)} className="mt-0.5 h-4 w-4" />
                <span><strong>Show to learners.</strong> Take the tick away to keep it as a draft that only you see.</span>
              </label>

              {/* Academic Year & Semester within that Year */}
              <div className={`p-4 rounded-xl bg-teal-50/60 border border-teal-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3 ${chosenModule ? 'hidden' : ''}`}>
                <div>
                  <label className="block text-[11px] font-bold text-slate-800 mb-1">
                    Academic Year for This Module *
                  </label>
                  <select
                    value={STANDARD_ACADEMIC_YEARS.includes(year) ? year : '__custom__'}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== '__custom__') {
                        setYear(val);
                      } else {
                        setYear('');
                      }
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-teal-100 focus:border-teal-600"
                  >
                    {STANDARD_ACADEMIC_YEARS.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                    {!STANDARD_ACADEMIC_YEARS.includes(year) && year && (
                      <option value="__custom__">Custom: {year}</option>
                    )}
                    <option value="__custom__">+ Custom Year Label</option>
                  </select>
                  {!STANDARD_ACADEMIC_YEARS.includes(year) && (
                    <input
                      type="text"
                      placeholder="Enter custom year (e.g. Year 5)"
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                      className="mt-1.5 w-full px-3 py-1.5 bg-white border border-teal-300 rounded-lg text-xs text-slate-900"
                    />
                  )}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-800 mb-1">
                    Semester Within {year || 'This Year'} *
                  </label>
                  <select
                    value={STANDARD_SEMESTERS.includes(semester) ? semester : '__custom__'}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== '__custom__') {
                        setSemester(val);
                      } else {
                        setSemester('');
                      }
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-teal-100 focus:border-teal-600"
                  >
                    {STANDARD_SEMESTERS.map((sem) => (
                      <option key={sem} value={sem}>
                        {sem}
                      </option>
                    ))}
                    {!STANDARD_SEMESTERS.includes(semester) && semester && (
                      <option value="__custom__">Custom: {semester}</option>
                    )}
                    <option value="__custom__">+ Custom Semester / Term</option>
                  </select>
                  {!STANDARD_SEMESTERS.includes(semester) && (
                    <input
                      type="text"
                      placeholder="Enter semester / term (e.g. Recess Term)"
                      value={semester}
                      onChange={(e) => setSemester(e.target.value)}
                      className="mt-1.5 w-full px-3 py-1.5 bg-white border border-teal-300 rounded-lg text-xs text-slate-900"
                    />
                  )}
                </div>
              </div>

              {/* Unit Fee Percentage Allocation (% of Overall Course Fee) */}
              {!course.modules?.length && (() => {
                const coursePricing = resolveCoursePricing(course, rateData.ugxPerUsd);
                const otherUnits = allCourseUnits.filter((u) => u.id !== unit?.id);
                const totalUnitsCount = unit ? Math.max(1, allCourseUnits.length) : otherUnits.length + 1;
                const otherExplicitSum = otherUnits.reduce(
                  (sum, u) => sum + (typeof u.feePercentage === 'number' ? clampPercentage(u.feePercentage) : 0),
                  0
                );
                const hasOtherExplicit = otherUnits.some((u) => typeof u.feePercentage === 'number' && u.feePercentage > 0);
                const remainingPct = Math.max(0, Number((100 - otherExplicitSum).toFixed(2)));
                const combinedTotal = Number((otherExplicitSum + clampPercentage(feePercentage)).toFixed(2));
                const equalSharePct = Number((100 / totalUnitsCount).toFixed(2));

                const unitUgx = coursePricing.isFree
                  ? 0
                  : Math.round((coursePricing.priceUgx * clampPercentage(feePercentage)) / 100);
                const unitUsd = coursePricing.isFree
                  ? 0
                  : convertUgxToUsd(unitUgx, rateData.ugxPerUsd);

                return (
                  <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                          <Percent className="w-3.5 h-3.5 text-amber-700" />
                          <span>Module Fee Allocation (% of Course Tuition)</span>
                        </label>
                        <p className="text-[10px] text-slate-600 mt-0.5">
                          Set what percentage of the course fee ({coursePricing.isFree ? 'Free Course' : `${coursePricing.ugxFormatted} / ${coursePricing.usdFormatted}`}) this module represents so learners can pay per module flexibly.
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setFeePercentage(equalSharePct)}
                          className="px-2 py-1 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 text-[10px] font-bold text-amber-900 cursor-pointer"
                        >
                          Equal ({equalSharePct}%)
                        </button>
                        {hasOtherExplicit && (
                          <button
                            type="button"
                            onClick={() => setFeePercentage(remainingPct)}
                            className="px-2 py-1 rounded-lg bg-white hover:bg-emerald-50 border border-emerald-300 text-[10px] font-bold text-emerald-800 cursor-pointer"
                          >
                            Use Remaining ({remainingPct}%)
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                      <div className="sm:col-span-6 space-y-1">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={0.5}
                          value={safeFiniteNumber(feePercentage, 0)}
                          onChange={(e) => setFeePercentage(clampPercentage(safeFiniteNumber(e.target.value, 0)))}
                          className="w-full accent-blue-600 cursor-pointer"
                        />
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>0%</span>
                          <span>50%</span>
                          <span>100%</span>
                        </div>
                      </div>

                      <div className="sm:col-span-3">
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={safeFiniteNumber(feePercentage, 0)}
                            onChange={(e) => setFeePercentage(clampPercentage(safeFiniteNumber(e.target.value, 0)))}
                            className="w-full px-3 py-2 pr-7 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs font-extrabold focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                            %
                          </span>
                        </div>
                      </div>

                      <div className="sm:col-span-3 p-2.5 rounded-xl bg-white border border-amber-200 text-right">
                        <div className="text-[10px] font-semibold text-slate-500">Module Fee Share</div>
                        <div className="font-black text-slate-900 text-xs">
                          {coursePricing.isFree ? 'FREE (UGX 0)' : formatUgx(unitUgx)}
                        </div>
                        {!coursePricing.isFree && (
                          <div className="text-[10px] font-bold text-emerald-700">
                            &asymp; {formatUsd(unitUsd)} USD
                          </div>
                        )}
                      </div>
                    </div>

                    {otherUnits.length > 0 && hasOtherExplicit && (
                      <div className="flex items-center justify-between text-[10px] pt-1 border-t border-amber-200/70">
                        <span className="text-slate-600">
                          Other {otherUnits.length} module{otherUnits.length === 1 ? '' : 's'}: <strong>{otherExplicitSum}%</strong> + This module: <strong>{feePercentage}%</strong>
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            Math.abs(combinedTotal - 100) <= 0.1
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                              : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}
                        >
                          Course Total: {combinedTotal}% {Math.abs(combinedTotal - 100) <= 0.1 ? '(Balanced)' : '(Target 100%)'}
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-slate-900 mb-1">Primary Content Type</label>
                  <select
                    value={contentType}
                    onChange={(e) => setContentType(e.target.value as any)}
                    className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  >
                    <option value="article">Theoretical Article & Core Reading</option>
                    <option value="exercise">Applied Exercise & Lab Drills</option>
                    <option value="case_study">Case Study & Match Review</option>
                    <option value="video_summary">Video Lecture & Technical Breakdown</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-900 mb-1">Estimated Study Duration</label>
                  <input
                    type="text"
                    placeholder="e.g. 45 mins"
                    value={estimatedDuration}
                    onChange={(e) => setEstimatedDuration(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-900 mb-1">Module Summary / Syllabus Teaser</label>
                <textarea
                  rows={2}
                  placeholder="Summary displayed on syllabus listings..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-900 mb-1">
                  Introduction (optional)
                </label>
                <p className="text-[13px] text-slate-600 mb-1">
                  A short welcome to this part. Write the lesson notes in the <strong>Topics</strong> tab: in the sub-topics, or in the topic when it has none.
                </p>
                <textarea
                  rows={8}
                  placeholder="What the learner will be able to do after this part"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 resize-y focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-sans leading-relaxed"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-900 mb-1">Key Pedagogical Takeaways (one per line)</label>
                <textarea
                  rows={3}
                  placeholder="Master key concept&#10;Execute procedural protocol&#10;Analyze benchmark outcome"
                  value={keyTakeaways.join('\n')}
                  onChange={(e) =>
                    setKeyTakeaways(e.target.value.split('\n').filter((t) => t.trim().length > 0))
                  }
                  className="w-full px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <CurriculumQualitySpecEditor
                level="unit"
                entityTitle={title}
                serviceId={course.serviceId}
                defaultOpen={true}
                value={unitQualitySpec}
                onChange={setUnitQualitySpec}
              />
            </div>
          )}

          {/* TAB 2: TOPICS (SUB-UNITS WITH DEEP CONTENT) */}
          {activeTab === 'topics' && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-blue-50/60 border border-blue-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-blue-900 text-xs flex items-center gap-1.5 mb-1">
                    <Layers className="w-4 h-4 text-blue-600" />
                    <span>Topics ({topics.length})</span>
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Add and edit comprehensive lecture notes, drills, takeaways, and study content for each specific topic in this module.
                  </p>
                </div>
                <div className="text-[11px] font-bold text-blue-700 bg-white px-3 py-1.5 rounded-xl border border-blue-200 shadow-2xs self-start sm:self-auto">
                  {editingTopicId ? 'Editing Active Topic' : 'Authoring Mode'}
                </div>
              </div>

              {/* Topic Authoring & Editing Form */}
              <div className={`p-5 rounded-2xl border space-y-4 transition-all shadow-xs ${
                editingTopicId
                  ? 'bg-amber-50/60 border-amber-300 ring-2 ring-amber-200'
                  : 'bg-slate-50 border-slate-200'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${editingTopicId ? 'bg-amber-500 animate-pulse' : 'bg-blue-600'}`} />
                    <span className="font-bold text-slate-900 text-xs uppercase tracking-wider">
                      {editingTopicId ? 'Edit Content for This Specific Topic' : '+ Add New Topic with In-Depth Content'}
                    </span>
                  </div>
                  {editingTopicId && (
                    <button
                      type="button"
                      onClick={handleCancelEditTopic}
                      className="text-xs text-slate-500 hover:text-slate-800 font-semibold underline cursor-pointer"
                    >
                      Cancel Editing & Add New
                    </button>
                  )}
                </div>

                {/* Quick Topic Title Presets */}
                {!editingTopicId && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] text-slate-500 font-bold uppercase">Quick Starters:</span>
                    {[
                      'Foundational Principles & Mechanics',
                      'Applied Tactical Drill & Spacing',
                      'Match Case Study & Video Review',
                      'Code Implementation & Pipeline',
                    ].map((presetTitle) => (
                      <button
                        key={presetTitle}
                        type="button"
                        onClick={() => setNewTopic((prev) => ({ ...prev, title: presetTitle }))}
                        className="px-2 py-0.5 rounded-md bg-white hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 text-[10px] font-medium transition-colors cursor-pointer"
                      >
                        {presetTitle}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Topic Title *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. What a computer is (the number is added by itself)"
                      value={newTopic.title || ''}
                      onChange={(e) => setNewTopic({ ...newTopic, title: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Estimated Duration
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 20 mins"
                      value={newTopic.duration || ''}
                      onChange={(e) => setNewTopic({ ...newTopic, duration: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Topic Overview / Short Summary
                  </label>
                  <input
                    type="text"
                    placeholder="Brief 1-sentence synopsis of what this topic covers..."
                    value={newTopic.description || ''}
                    onChange={(e) => setNewTopic({ ...newTopic, description: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-900 text-xs mb-1">
                    {topicSubtopics.length > 0 ? 'Introduction to the topic (optional)' : 'Notes of this topic'}
                  </label>
                  <p className="text-[13px] text-slate-600 mb-1.5">
                    {topicSubtopics.length > 0
                      ? 'This topic has sub-topics, so write the notes in each sub-topic below.'
                      : 'Learners read these notes to the end before they can complete this part. A big topic? Add sub-topics below and write the notes there.'}
                  </p>
                  <textarea
                    rows={6}
                    placeholder="Enter comprehensive, structured instructional study material for this topic..."
                    value={newTopic.content || ''}
                    onChange={(e) => setNewTopic({ ...newTopic, content: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-slate-900 resize-y focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-sans leading-relaxed text-xs"
                  />
                  <p className="text-[13px] text-slate-600 mt-1">
                    Learners also get these notes as a PDF. For a tidy page you can use: <strong>### Heading</strong>, <strong>**bold**</strong>, <strong>- point</strong>, <strong>1. step</strong> and <strong>**Warning.** text</strong>.
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-900 text-xs mb-1">
                    Topic Key Takeaways & Action Points (one per line)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Identify force dissipation vector&#10;Execute proper foot strike angle&#10;Verify metric threshold"
                    value={topicKeyPointsInput}
                    onChange={(e) => setTopicKeyPointsInput(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 text-xs"
                  />
                </div>

                {/* Topic-Level Pedagogical & QA Specs */}
                <CurriculumQualitySpecEditor
                  level="topic"
                  entityTitle={newTopic.title}
                  serviceId={course.serviceId}
                  compact
                  defaultOpen={false}
                  value={newTopicQualitySpec}
                  onChange={setNewTopicQualitySpec}
                />

                {/* Subtopics Authoring Section Inside This Topic */}
                <div className="rounded-xl border border-indigo-200 bg-white p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h5 className="text-xs font-bold text-slate-900">
                        Subtopics inside this Topic ({topicSubtopics.length})
                      </h5>
                      <p className="text-[11px] text-slate-500">
                        Break this topic into focused subtopics with their own &ldquo;About&rdquo;, learning outcomes, competences, and tools so video lectures target exact segments.
                      </p>
                    </div>
                    {editingSubtopicId && (
                      <button
                        type="button"
                        onClick={handleCancelEditSubtopic}
                        className="text-[11px] font-semibold text-slate-600 hover:underline"
                      >
                        Cancel Subtopic Edit
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="sm:col-span-2">
                      <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                        Subtopic Title *
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Parts of a computer"
                        value={newSubtopic.title || ''}
                        onChange={(e) => setNewSubtopic((prev) => ({ ...prev, title: e.target.value }))}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                        Duration
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. 10 mins"
                        value={newSubtopic.duration || ''}
                        onChange={(e) => setNewSubtopic((prev) => ({ ...prev, duration: e.target.value }))}
                        className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                      About This Subtopic (Scope &amp; Context)
                    </label>
                    <input
                      type="text"
                      placeholder="Concise summary of what a video or live session for this subtopic must cover..."
                      value={newSubtopic.description || ''}
                      onChange={(e) => setNewSubtopic((prev) => ({ ...prev, description: e.target.value }))}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-700 mb-0.5">
                      Notes of this sub-topic
                    </label>
                    <textarea
                      rows={8}
                      placeholder="Key concepts, instructions, or tactical cues for this subtopic..."
                      value={newSubtopic.content || ''}
                      onChange={(e) => setNewSubtopic((prev) => ({ ...prev, content: e.target.value }))}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-[14px] leading-relaxed text-slate-900 resize-y"
                    />
                    <p className="text-[13px] text-slate-600 mt-1">
                      Learners also get these notes as a PDF. For a tidy page you can use: <strong>### Heading</strong>, <strong>**bold**</strong>, <strong>- point</strong>, <strong>1. step</strong> and <strong>**Warning.** text</strong>.
                    </p>
                  </div>

                  <CurriculumQualitySpecEditor
                    level="subtopic"
                    entityTitle={newSubtopic.title}
                    serviceId={course.serviceId}
                    compact
                    defaultOpen={false}
                    value={newSubtopicQualitySpec}
                    onChange={setNewSubtopicQualitySpec}
                  />

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveSubtopicDraft}
                      disabled={!newSubtopic.title?.trim()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {editingSubtopicId ? 'Update Subtopic' : 'Add Subtopic to Topic'}
                    </button>
                  </div>

                  {topicSubtopics.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-slate-100">
                      {topicSubtopics.map((sub, subIdx) => (
                        <div
                          key={sub.id}
                          className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900">
                              {editedTopicNumber ? partNumber(editedTopicNumber, subIdx) : `${subIdx + 1}.`} {sub.title}
                              {sub.duration ? (
                                <span className="font-normal text-slate-500"> · {sub.duration}</span>
                              ) : null}
                            </div>
                            {sub.description && (
                              <div className="text-slate-600 mt-0.5">{sub.description}</div>
                            )}
                            <div className="text-[10px] text-indigo-700 mt-0.5">
                              {sub.learningOutcomes?.length || 0} outcomes · {sub.competences?.length || 0} competences · {sub.learningTools?.length || 0} tools
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <MoveButtons
                              name={`sub-topic ${sub.title}`}
                              first={subIdx === 0}
                              last={subIdx === topicSubtopics.length - 1}
                              onMove={(by) => setTopicSubtopics((prev) => moved(prev, subIdx, by))}
                            />
                            <button
                              type="button"
                              onClick={() => handleStartEditSubtopic(sub)}
                              className="rounded px-2 py-1 text-[10px] font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setTopicSubtopics((prev) => prev.filter((item) => item.id !== sub.id))
                              }
                              className="p-1 text-slate-400 hover:text-rose-600"
                              title="Remove subtopic"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleSaveTopic}
                    disabled={!newTopic.title?.trim()}
                    className={`px-4 py-2 rounded-xl text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer disabled:opacity-50 ${
                      editingTopicId
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {editingTopicId ? (
                      <>
                        <Save className="w-3.5 h-3.5" />
                        <span>Save Topic Changes</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Topic</span>
                      </>
                    )}
                  </button>

                  {editingTopicId && (
                    <button
                      type="button"
                      onClick={handleCancelEditTopic}
                      className="px-3.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold text-xs transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>

              {/* Topics List with Expandable Detailed Content */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span>Module Topics ({topics.length})</span>
                  <span className="text-[11px] text-slate-500 font-normal">
                    Click 'Edit Content' on any topic to update its notes
                  </span>
                </div>

                {topics.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 bg-slate-50/50 rounded-2xl border border-dashed border-slate-200 space-y-1">
                    <Layers className="w-8 h-8 text-slate-300 mx-auto" />
                    <div className="font-semibold text-xs text-slate-600">No topics added yet</div>
                    <p className="text-[11px] text-slate-400">
                      Use the form above to add specific topics with detailed instructional content.
                    </p>
                  </div>
                ) : (
                  topics.map((top, idx) => {
                    const isExpanded = !!expandedTopicIds[top.id];
                    const isBeingEdited = editingTopicId === top.id;

                    return (
                      <div
                        key={top.id || idx}
                        className={`rounded-2xl border transition-all overflow-hidden shadow-xs ${
                          isBeingEdited
                            ? 'bg-amber-50/40 border-amber-300 ring-2 ring-amber-200'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        {/* Topic Header Row */}
                        <div className="p-4 flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <span className="min-w-7 h-7 px-1.5 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center border border-blue-200 shrink-0 mt-0.5">
                              {partNumber(number, idx)}
                            </span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <h5 className="font-bold text-slate-900 text-xs sm:text-sm">
                                  {top.title}
                                </h5>
                                {top.duration && (
                                  <span className="px-2 py-0.5 rounded text-[10px] bg-slate-100 text-slate-600 font-medium flex items-center gap-1 border border-slate-200">
                                    <Clock className="w-3 h-3 text-slate-400" />
                                    <span>{top.duration}</span>
                                  </span>
                                )}
                                {(() => {
                                  const places = top.subtopics?.length ? top.subtopics.map((x) => x.content) : [top.content];
                                  const written = places.filter((x) => x?.trim()).length;
                                  return (
                                    <span className={`px-2 py-0.5 rounded text-[12px] border font-semibold ${written === places.length ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-amber-50 text-amber-900 border-amber-200'}`}>
                                      {top.subtopics?.length ? `Notes in ${written} of ${places.length} sub-topics` : written ? 'Notes written' : 'No notes yet'}
                                    </span>
                                  );
                                })()}
                              </div>
                              {top.description && (
                                <p className="text-[11px] text-slate-600 leading-relaxed">
                                  {top.description}
                                </p>
                              )}
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0 max-w-[45%] sm:max-w-none">
                            <MoveButtons
                              name={`topic ${top.title}`}
                              first={idx === 0}
                              last={idx === topics.length - 1}
                              onMove={(by) => setTopics((prev) => moved(prev, idx, by))}
                            />
                            <button
                              type="button"
                              onClick={() => handleStartEditTopic(top)}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold flex items-center gap-1 border border-blue-200 transition-colors cursor-pointer"
                              title="Edit topic content, notes, and takeaways"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Edit Content</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setExpandedTopicIds((prev) => ({
                                  ...prev,
                                  [top.id]: !prev[top.id],
                                }))
                              }
                              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                              title={isExpanded ? 'Collapse Content' : 'Expand Content'}
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setTopics(topics.filter((_, i) => i !== idx));
                                if (editingTopicId === top.id) {
                                  handleCancelEditTopic();
                                }
                              }}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                              title="Delete Topic"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Expandable In-Depth Topic Content Preview */}
                        {isExpanded && (
                          <div className="px-5 pb-5 pt-2 border-t border-slate-100 bg-slate-50/70 space-y-3 text-xs">
                            <div>
                              <span className="font-bold text-slate-800 text-[11px] uppercase tracking-wider block mb-1">
                                Topic Study Notes & Detailed Content:
                              </span>
                              {top.content ? (
                                <div className="p-3.5 rounded-xl bg-white border border-slate-200 text-slate-700 whitespace-pre-line leading-relaxed font-sans text-xs">
                                  {top.content}
                                </div>
                              ) : (
                                <p className="text-slate-400 italic text-[11px]">
                                  No extended study notes written for this topic yet. Click "Edit Content" to author rich instructional material.
                                </p>
                              )}
                            </div>

                            {top.keyPoints && top.keyPoints.length > 0 && (
                              <div>
                                <span className="font-bold text-blue-900 text-[11px] uppercase tracking-wider block mb-1">
                                  Topic Key Takeaways:
                                </span>
                                <ul className="space-y-1 pl-1">
                                  {top.keyPoints.map((kp, kpIdx) => (
                                    <li key={kpIdx} className="flex items-start gap-1.5 text-[11px] text-slate-700">
                                      <Check className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
                                      <span>{kp}</span>
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}

                            {resolveTopicSubtopics(top).length > 0 && (
                              <div>
                                <span className="font-bold text-indigo-900 text-[11px] uppercase tracking-wider block mb-1.5">
                                  Subtopics &amp; QA Briefs ({resolveTopicSubtopics(top).length}):
                                </span>
                                <div className="space-y-1.5">
                                  {resolveTopicSubtopics(top).map((sub, subIdx) => (
                                    <div
                                      key={sub.id}
                                      className="rounded-lg border border-indigo-200/80 bg-white p-2.5 text-[11px]"
                                    >
                                      <div className="font-bold text-slate-900">
                                        {partNumber(partNumber(number, idx), subIdx)} {sub.title}
                                        {sub.duration ? (
                                          <span className="font-normal text-slate-500"> · {sub.duration}</span>
                                        ) : null}
                                      </div>
                                      {sub.description && (
                                        <p className="text-slate-600 mt-0.5">{sub.description}</p>
                                      )}
                                      {(sub.learningOutcomes?.length ||
                                        sub.competences?.length ||
                                        sub.learningTools?.length) ? (
                                        <p className="text-[10px] text-indigo-700 mt-1">
                                          {sub.learningOutcomes?.length || 0} outcomes · {sub.competences?.length || 0} competences · {sub.learningTools?.length || 0} learning tools
                                        </p>
                                      ) : null}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* TAB 3: VIDEOS & MULTIMEDIA */}
          {activeTab === 'videos' && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200">
                <h4 className="font-bold text-amber-900 text-xs flex items-center gap-1.5 mb-1">
                  <Video className="w-4 h-4 text-amber-600" />
                  <span>Video Lectures & Visual Demonstrations</span>
                </h4>
                <p className="text-[11px] text-slate-600">
                  Embed video tutorials, recorded masterclasses, match analyses, or drill demonstrations for learners.
                </p>
              </div>

              {/* Add Video Form */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <span className="font-bold text-slate-900 block text-xs">+ Add Video Lecture</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Video Title *</label>
                    <input
                      type="text"
                      placeholder="e.g. Match Analysis: Low-Block Defensive Transitions"
                      value={newVideo.title || ''}
                      onChange={(e) => setNewVideo({ ...newVideo, title: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Video URL (YouTube/Vimeo/MP4) *</label>
                    <input
                      type="text"
                      placeholder="https://www.youtube.com/watch?v=..."
                      value={newVideo.url || ''}
                      onChange={(e) => setNewVideo({ ...newVideo, url: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Duration</label>
                    <input
                      type="text"
                      placeholder="e.g. 18 mins"
                      value={newVideo.duration || ''}
                      onChange={(e) => setNewVideo({ ...newVideo, duration: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Brief Description / Notes</label>
                    <input
                      type="text"
                      placeholder="Key timestamps or drill focuses..."
                      value={newVideo.description || ''}
                      onChange={(e) => setNewVideo({ ...newVideo, description: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                {topics.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Target Topic (Loads Topic QA Brief)
                      </label>
                      <select
                        value={newVideo.topicId || ''}
                        onChange={(e) => {
                          const t = topics.find((item) => item.id === e.target.value);
                          setNewVideo((prev) => ({
                            ...prev,
                            topicId: t?.id || '',
                            topicTitle: t?.title || '',
                            subtopicId: '',
                            subtopicTitle: '',
                          }));
                          setVideoQaCheckedIds([]);
                          setVideoQaError(false);
                        }}
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs"
                      >
                        <option value="">General Module Video (All Topics)</option>
                        {topics.map((t, tIdx) => (
                          <option key={t.id} value={t.id}>
                            Topic {tIdx + 1}: {t.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    {videoTopicSubtopics.length > 0 && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Target Subtopic
                        </label>
                        <select
                          value={newVideo.subtopicId || ''}
                          onChange={(e) => {
                            const sub = videoTopicSubtopics.find((s) => s.id === e.target.value);
                            setNewVideo((prev) => ({
                              ...prev,
                              subtopicId: sub?.id || '',
                              subtopicTitle: sub?.title || '',
                            }));
                            setVideoQaCheckedIds([]);
                            setVideoQaError(false);
                          }}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs"
                        >
                          <option value="">Entire Topic</option>
                          {videoTopicSubtopics.map((sub, sIdx) => (
                            <option key={sub.id} value={sub.id}>
                              Subtopic {sIdx + 1}: {sub.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>
                )}

                <EducatorLectureQualityNotice
                  mode="unit_video"
                  brief={unitVideoBrief}
                  checkedItemIds={videoQaCheckedIds}
                  onCheckedItemsChange={(ids) => {
                    setVideoQaCheckedIds(ids);
                    setVideoQaError(false);
                  }}
                  requireConfirmation
                  compact
                  defaultExpandedBrief={false}
                  highlightError={videoQaError}
                />

                <button
                  type="button"
                  onClick={handleAddVideo}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Add Video to Module
                </button>
              </div>

              {/* Videos List */}
              <div className="space-y-3">
                {videos.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    No video lectures attached yet. Add video links above.
                  </div>
                ) : (
                  videos.map((vid, idx) => (
                    <div
                      key={vid.id || idx}
                      className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center shrink-0 border border-amber-200">
                          <Video className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="font-bold text-slate-900 text-xs">{vid.title}</h5>
                          <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                            <span>{vid.duration}</span>
                            <span>•</span>
                            <span className="min-w-0 wrap-anywhere max-w-xs text-blue-600">{vid.url}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewMediaItem({
                              title: vid.title,
                              url: vid.url,
                              type: 'video',
                              description: vid.description,
                              courseTitle: course.title,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          title="Play video in app"
                        >
                          <Video className="w-3.5 h-3.5" />
                          <span>Play in App</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setVideos(videos.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove video"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 4: RESOURCES & DOWNLOADS WITH LOCAL FILE UPLOAD & SOURCES */}
          {activeTab === 'resources' && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-indigo-50/60 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-bold text-indigo-900 text-xs flex items-center gap-1.5 mb-1">
                    <Download className="w-4 h-4 text-indigo-600" />
                    <span>Downloadable Resources, Slides, Documents & Data ({resources.length})</span>
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Upload documents directly from your computer, link cloud drives (Google Drive, Dropbox, OneDrive), or attach research papers.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSourcesPanel(!showSourcesPanel)}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-indigo-50 text-indigo-700 font-semibold text-xs border border-indigo-200 shadow-2xs flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto"
                >
                  <Globe className="w-3.5 h-3.5 text-indigo-600" />
                  <span>{showSourcesPanel ? 'Hide External Sources' : 'Browse External Sources & Templates'}</span>
                </button>
              </div>

              {/* CURATED EXTERNAL SOURCES DRAWER */}
              {showSourcesPanel && (
                <div className="p-5 rounded-2xl bg-slate-900 text-white space-y-4 shadow-lg border border-slate-800 animate-in fade-in">
                  <div className="flex items-center justify-between">
                    <div>
                      <h5 className="font-bold text-xs uppercase tracking-wider text-indigo-400 flex items-center gap-2">
                        <Database className="w-4 h-4" />
                        <span>Curated Cloud Sources & Research Repositories</span>
                      </h5>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Select a cloud drive or scientific hub to automatically populate a structured file link:
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowSourcesPanel(false)}
                      className="p-1 rounded-lg text-slate-400 hover:text-white"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {CURATED_EXTERNAL_FILE_SOURCES.map((source) => (
                      <button
                        key={source.id}
                        type="button"
                        onClick={() => handleSelectCuratedSource(source)}
                        className="p-3 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 hover:border-indigo-400/60 text-left transition-all cursor-pointer flex flex-col justify-between space-y-1.5 group"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs text-white group-hover:text-indigo-300 transition-colors">
                            {source.name}
                          </span>
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            {source.badge}
                          </span>
                        </div>
                        <ReadMore lines={2} insideButton onDark className="text-[10px] text-slate-400">
                          {source.description}
                        </ReadMore>
                        <span className="text-[10px] text-indigo-400 font-semibold group-hover:underline inline-flex items-center gap-1 pt-1">
                          <span>Use {source.name} Link</span>
                          <ExternalLink className="w-3 h-3" />
                        </span>
                      </button>
                    ))}
                  </div>

                </div>
              )}

              {/* Add Resource Form with Local File Upload Dropzone */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <span className="font-bold text-slate-900 block text-xs uppercase tracking-wider">
                  + Add Downloadable Resource
                </span>

                {/* LOCAL FILE UPLOAD DROPZONE */}
                <div className="relative border-2 border-dashed border-indigo-300/80 rounded-2xl p-4 sm:p-5 bg-white text-center hover:bg-indigo-50/30 hover:border-indigo-500 transition-colors">
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.zip,.png,.jpg,.jpeg,.txt,.md"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        handleLocalResourceUpload(e.target.files[0]);
                      }
                    }}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    title="Upload file from local computer"
                  />
                  <div className="flex flex-col items-center justify-center space-y-2 pointer-events-none">
                    <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-200">
                      {uploadingLocalFile ? (
                        <span className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <UploadCloud className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-800">
                        {uploadingLocalFile ? 'Reading file from computer...' : 'Upload File from Your Computer'}
                      </span>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Drag & drop PDF, Word, PowerPoint, Excel, CSV, or ZIP files here, or click to browse disk
                      </p>
                    </div>
                    {uploadedFileMeta && (
                      <div className="mt-1 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold flex items-center gap-1.5 shadow-2xs">
                        <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Ready: {uploadedFileMeta.name} ({uploadedFileMeta.size})</span>
                      </div>
                    )}
                  </div>
                </div>

                {fileUploadError && (
                  <PopupMessageNotice
                    variant="error"
                    message={fileUploadError}
                    onDismiss={() => setFileUploadError(null)}
                  />
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Resource Title *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Weekly Morphocycle Session Plan Template (PDF)"
                      value={newResource.title || ''}
                      onChange={(e) => setNewResource({ ...newResource, title: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      File URL or Stored Data *
                    </label>
                    <input
                      type="text"
                      placeholder="https://... or uploaded file data"
                      value={newResource.url || ''}
                      onChange={(e) => setNewResource({ ...newResource, url: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-mono text-[11px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Resource Type</label>
                    <select
                      value={newResource.type || 'pdf'}
                      onChange={(e) => setNewResource({ ...newResource, type: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 text-xs"
                    >
                      <option value="pdf">PDF Document</option>
                      <option value="slides">Presentation Slides</option>
                      <option value="sheet">Spreadsheet / Excel / CSV</option>
                      <option value="doc">Word / Text Document</option>
                      <option value="zip">ZIP Archive / Dataset</option>
                      <option value="other">Other File Asset</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">File Size</label>
                    <input
                      type="text"
                      placeholder="e.g. 2.4 MB"
                      value={newResource.fileSize || ''}
                      onChange={(e) => setNewResource({ ...newResource, fileSize: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Description</label>
                    <input
                      type="text"
                      placeholder="Brief usage description..."
                      value={newResource.description || ''}
                      onChange={(e) => setNewResource({ ...newResource, description: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 text-xs"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddResource}
                  disabled={!newResource.title?.trim() || !newResource.url?.trim()}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Resource to Module</span>
                </button>
              </div>

              {/* Resource List */}
              <div className="space-y-3">
                {resources.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    No resources added yet. Add documents or templates above.
                  </div>
                ) : (
                  resources.map((res, idx) => (
                    <div
                      key={res.id || idx}
                      className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0 border border-indigo-200">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="font-bold text-slate-900 text-xs">{res.title}</h5>
                          <div className="flex items-center gap-2 text-[10px] text-slate-500 mt-0.5">
                            <span className="uppercase font-semibold text-indigo-700">{res.type}</span>
                            <span>•</span>
                            <span>{res.fileSize}</span>
                            {res.description && (
                              <>
                                <span>•</span>
                                <span>{res.description}</span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewMediaItem({
                              title: res.title,
                              url: res.url,
                              type: res.type,
                              description: res.description,
                              courseTitle: course.title,
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          title="Read document inside app"
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>Preview in App</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setResources(resources.filter((_, i) => i !== idx))}
                          className="text-slate-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove resource"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 5: RECOMMENDED BOOKS */}
          {activeTab === 'books' && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-teal-50/50 border border-teal-200">
                <h4 className="font-bold text-teal-900 text-xs flex items-center gap-1.5 mb-1">
                  <BookMarked className="w-4 h-4 text-teal-700" />
                  <span>Recommended Academic Books & Literature</span>
                </h4>
                <p className="text-[11px] text-slate-600">
                  Direct enrolled learners to authoritative sports science, software engineering, or sports management textbooks.
                </p>
              </div>

              {/* Add Book Form */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <span className="font-bold text-slate-900 block text-xs">+ Add Recommended Book</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Book Title *</label>
                    <input
                      type="text"
                      placeholder="e.g. Tactical Periodization: A Proven Successful Training Model"
                      value={newBook.title || ''}
                      onChange={(e) => setNewBook({ ...newBook, title: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Author(s) *</label>
                    <input
                      type="text"
                      placeholder="e.g. Juan Luis Delgado-Bordonau & José Alberto Mendez-Villanueva"
                      value={newBook.author || ''}
                      onChange={(e) => setNewBook({ ...newBook, author: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Recommended Chapters</label>
                    <input
                      type="text"
                      placeholder="e.g. Chapter 3: The Morphocycle in Practice"
                      value={newBook.recommendedChapters || ''}
                      onChange={(e) => setNewBook({ ...newBook, recommendedChapters: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">ISBN / Reference Link</label>
                    <input
                      type="text"
                      placeholder="ISBN or online library URL"
                      value={newBook.isbnOrLink || ''}
                      onChange={(e) => setNewBook({ ...newBook, isbnOrLink: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddBook}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Add Book to Module
                </button>
              </div>

              {/* Books List */}
              <div className="space-y-3">
                {books.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    No books added yet. Recommend academic literature above.
                  </div>
                ) : (
                  books.map((book, idx) => (
                    <div
                      key={book.id || idx}
                      className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-teal-50 text-teal-800 flex items-center justify-center shrink-0 border border-teal-200">
                          <BookOpen className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="font-bold text-slate-900 text-xs">{book.title}</h5>
                          <div className="text-[11px] text-slate-600 mt-0.5">By {book.author}</div>
                          {book.recommendedChapters && (
                            <span className="text-[10px] text-teal-700 font-semibold block mt-0.5">
                              Focus: {book.recommendedChapters}
                            </span>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBooks(books.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 6: EXTERNAL LINKS & PORTALS */}
          {activeTab === 'links' && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-cyan-50/50 border border-cyan-200">
                <h4 className="font-bold text-cyan-900 text-xs flex items-center gap-1.5 mb-1">
                  <LinkIcon className="w-4 h-4 text-cyan-700" />
                  <span>External References & Industry Portals</span>
                </h4>
                <p className="text-[11px] text-slate-600">
                  Curate links to federation regulations, sports technology APIs, live tracking documentation, and research articles.
                </p>
              </div>

              {/* Add Link Form */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <span className="font-bold text-slate-900 block text-xs">+ Add Web Link</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Link Title *</label>
                    <input
                      type="text"
                      placeholder="e.g. WADA 2026 Prohibited List & Therapeutic Use Portal"
                      value={newLink.title || ''}
                      onChange={(e) => setNewLink({ ...newLink, title: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Web URL *</label>
                    <input
                      type="text"
                      placeholder="https://www.wada-ama.org/en/prohibited-list"
                      value={newLink.url || ''}
                      onChange={(e) => setNewLink({ ...newLink, url: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Description / Context</label>
                  <input
                    type="text"
                    placeholder="Why this link is essential for this module..."
                    value={newLink.description || ''}
                    onChange={(e) => setNewLink({ ...newLink, description: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddLink}
                  className="px-3.5 py-1.5 rounded-xl bg-blue-600 text-white font-semibold text-xs hover:bg-blue-700 transition-colors cursor-pointer"
                >
                  Add Link to Module
                </button>
              </div>

              {/* Links List */}
              <div className="space-y-3">
                {links.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    No reference links attached yet.
                  </div>
                ) : (
                  links.map((link, idx) => (
                    <div
                      key={link.id || idx}
                      className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-lg bg-cyan-50 text-cyan-700 flex items-center justify-center shrink-0 border border-cyan-200">
                          <ExternalLink className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="font-bold text-slate-900 text-xs">{link.title}</h5>
                          <span className="text-[10px] text-blue-600 min-w-0 wrap-anywhere max-w-sm block">
                            {link.url}
                          </span>
                          {link.description && <p className="text-[11px] text-slate-500 mt-0.5">{link.description}</p>}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLinks(links.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 7: PRACTICAL EXERCISES & DELIVERABLES */}
          {activeTab === 'exercises' && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-200">
                <h4 className="font-bold text-indigo-900 text-xs flex items-center gap-1.5 mb-1">
                  <Award className="w-4 h-4 text-indigo-700" />
                  <span>Practical Module Exercises, Laboratory Tasks & Prompts</span>
                </h4>
                <p className="text-[11px] text-slate-600">
                  Assign hands-on tactical analysis, coding drills, fitness programming tasks, or problem sets that learners can complete and reflect upon.
                </p>
              </div>

              {/* Add Exercise Form */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <span className="font-bold text-slate-900 block text-xs">+ Add Module Exercise</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Exercise Title *</label>
                    <input
                      type="text"
                      placeholder="e.g. Build a High-Pressing Microcycle Plan or React Hook Formulation"
                      value={newExercise.title || ''}
                      onChange={(e) => setNewExercise({ ...newExercise, title: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Difficulty</label>
                    <select
                      value={newExercise.difficulty || 'beginner'}
                      onChange={(e) => setNewExercise({ ...newExercise, difficulty: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
                    >
                      <option value="beginner">Beginner</option>
                      <option value="intermediate">Intermediate</option>
                      <option value="advanced">Advanced</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Deliverable Type</label>
                    <select
                      value={newExercise.deliverableType || 'practical_task'}
                      onChange={(e) => setNewExercise({ ...newExercise, deliverableType: e.target.value as any })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
                    >
                      <option value="practical_task">Practical Task / Field Simulation</option>
                      <option value="code">Code Repository / Interactive Script</option>
                      <option value="text_submission">Analytical Text / Reflection</option>
                      <option value="link">Cloud Link / Video Recording</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Estimated Duration</label>
                    <input
                      type="text"
                      placeholder="e.g. 30 mins or 1 hour"
                      value={newExercise.expectedDuration || ''}
                      onChange={(e) => setNewExercise({ ...newExercise, expectedDuration: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-[#245BFF]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Exercise Instructions & Deliverables *</label>
                  <textarea
                    rows={3}
                    placeholder="Provide clear step-by-step instructions, constraints, and success criteria for this exercise..."
                    value={newExercise.instructions || ''}
                    onChange={(e) => setNewExercise({ ...newExercise, instructions: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 resize-none focus:outline-none focus:border-[#245BFF]"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddExercise}
                  className="px-3.5 py-1.5 rounded-xl bg-[#245BFF] text-white font-semibold text-xs hover:bg-[#1A46D6] transition-colors cursor-pointer"
                >
                  Add Exercise to Module
                </button>
              </div>

              {/* Exercises List */}
              <div className="space-y-3">
                {exercises.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    No exercises added yet. Add hands-on tasks and laboratory exercises above.
                  </div>
                ) : (
                  exercises.map((ex, idx) => (
                    <div
                      key={ex.id || idx}
                      className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-xs">{ex.title}</span>
                          <span className="px-2 py-0.5 rounded text-[10px] uppercase font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            {ex.difficulty || 'Beginner'}
                          </span>
                          {ex.expectedDuration && (
                            <span className="text-[11px] text-slate-500 font-medium">
                              • {ex.expectedDuration}
                            </span>
                          )}
                        </div>
                        <ReadMore className="text-[11px] text-slate-600 leading-relaxed whitespace-pre-line">
                          {ex.instructions}
                        </ReadMore>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExercises(exercises.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition-colors shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB 8: MULTIPLE CHOICE QUESTIONS (MCQ QUIZ) */}
          {activeTab === 'quiz' && (
            <div className="space-y-6">
              <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200">
                <h4 className="font-bold text-purple-900 text-xs flex items-center gap-1.5 mb-1">
                  <HelpCircle className="w-4 h-4 text-purple-600" />
                  <span>Interactive Knowledge Check & Multiple Choice Questions</span>
                </h4>
                <p className="text-[11px] text-slate-600">
                  Create multiple-choice questions for formative assessment. Enrolled learners can test their understanding and receive pedagogical explanations.
                </p>
              </div>

              {/* Add MCQ Form */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <span className="font-bold text-slate-900 block text-xs">+ Add Multiple Choice Question</span>
                
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Question Prompt *</label>
                  <textarea
                    rows={2}
                    placeholder="e.g. What is the primary physiological marker of anaerobic glycolytic threshold in athletes?"
                    value={newMCQ.question || ''}
                    onChange={(e) => setNewMCQ({ ...newMCQ, question: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 resize-none focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="space-y-2">
                  <label className="block text-[11px] font-semibold text-slate-700">
                    Answer Options (Select the correct option below) *
                  </label>
                  {[0, 1, 2, 3].map((optIdx) => (
                    <div key={optIdx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="correctOption"
                        id={`opt_${optIdx}`}
                        checked={newMCQ.correctOptionIndex === optIdx}
                        onChange={() => setNewMCQ({ ...newMCQ, correctOptionIndex: optIdx })}
                        className="text-blue-600 focus:ring-blue-500 h-4 w-4"
                      />
                      <label htmlFor={`opt_${optIdx}`} className="text-xs font-bold text-slate-500 w-6 shrink-0">
                        {String.fromCharCode(65 + optIdx)}:
                      </label>
                      <input
                        type="text"
                        placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                        value={newMCQ.options?.[optIdx] || ''}
                        onChange={(e) => {
                          const updated = [...(newMCQ.options || ['', '', '', ''])];
                          updated[optIdx] = e.target.value;
                          setNewMCQ({ ...newMCQ, options: updated });
                        }}
                        className={`flex-1 px-3 py-1.5 bg-white border rounded-xl text-slate-900 text-xs focus:outline-none ${
                          newMCQ.correctOptionIndex === optIdx
                            ? 'border-emerald-500 bg-emerald-50/20 ring-1 ring-emerald-300'
                            : 'border-slate-300 focus:border-blue-600'
                        }`}
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Pedagogical Explanation (Shown after learner answers)
                    </label>
                    <input
                      type="text"
                      placeholder="Why this answer is scientifically correct..."
                      value={newMCQ.explanation || ''}
                      onChange={(e) => setNewMCQ({ ...newMCQ, explanation: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Point Value</label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={safeFiniteNumber(newMCQ.points, 5)}
                      onChange={(e) => setNewMCQ({ ...newMCQ, points: Math.max(1, Math.min(50, safeFiniteNumber(e.target.value, 5))) })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleAddMCQ}
                  className="px-3.5 py-1.5 rounded-xl bg-purple-600 text-white font-semibold text-xs hover:bg-purple-700 transition-colors cursor-pointer"
                >
                  Add MCQ to Module
                </button>
              </div>

              {/* MCQs List */}
              <div className="space-y-4">
                {quizQuestions.length === 0 ? (
                  <div className="py-6 text-center text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200">
                    No multiple choice questions added yet. Create questions above to build the module quiz.
                  </div>
                ) : (
                  quizQuestions.map((mcq, qIdx) => (
                    <div
                      key={mcq.id || qIdx}
                      className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700">
                            Question {qIdx + 1} ({mcq.points || 5} pts)
                          </span>
                          <h5 className="font-bold text-slate-900 text-xs sm:text-sm">{mcq.question}</h5>
                        </div>
                        <button
                          type="button"
                          onClick={() => setQuizQuestions(quizQuestions.filter((_, i) => i !== qIdx))}
                          className="text-slate-400 hover:text-red-600 p-1 rounded-lg hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        {mcq.options.map((opt, oIdx) => (
                          <div
                            key={oIdx}
                            className={`p-2.5 rounded-xl border flex items-center gap-2 ${
                              mcq.correctOptionIndex === oIdx
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-300 font-semibold'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            <span className="w-5 h-5 rounded-full bg-white text-slate-800 text-[10px] font-bold flex items-center justify-center border border-slate-300 shrink-0">
                              {String.fromCharCode(65 + oIdx)}
                            </span>
                            <span className="min-w-0 wrap-break-word">{opt}</span>
                            {mcq.correctOptionIndex === oIdx && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 ml-auto shrink-0" />
                            )}
                          </div>
                        ))}
                      </div>

                      {mcq.explanation && (
                        <div className="p-3 rounded-xl bg-purple-50/40 border border-purple-100 text-[11px] text-purple-900 leading-relaxed">
                          <strong className="font-semibold">Explanation: </strong>
                          {mcq.explanation}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <div className="text-slate-500">
            Total Content Items: {topics.length} topics • {videos.length} videos • {resources.length} files • {books.length} books • {quizQuestions.length} MCQs
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-medium transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : `Save ${word}`}</span>
            </button>
          </div>
        </div>

      </div>

      {/* In-App Media Viewer Modal for Unit Authoring Preview */}
      <InAppMediaViewerModal
        media={previewMediaItem}
        onClose={() => setPreviewMediaItem(null)}
      />
    </div>
  );
};
