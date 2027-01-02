export type ServiceId = 'code-academy' | 'athlete-education' | 'coach-education' | 'referees-academy';

export interface Service {
  id: ServiceId;
  name: string;
  slug: string;
  tagline: string;
  description: string;
  image: string;
  icon: string;
  publicationStatus: 'published' | 'draft';
  sortOrder: number;
  features: string[];
}

export interface Sport {
  id: string;
  name: string;
  slug: string;
  description: string;
  image: string;
  icon: string;
  coachingTopics: string[];
  keyCompetencies: string[];
  publicationStatus: 'published' | 'draft';
  sortOrder: number;
}

export interface CourseSubcategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder?: number;
}

/** One category of a course, with its subcategories there. */
export interface CoursePlacement {
  category: string;
  subcategories: { id: string; name: string }[];
}

export interface CourseCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon?: string;
  color?: string;
  serviceId?: ServiceId | 'all';
  /** Two or three academies (see src/utils/categoryAcademies.ts); empty for one or all. */
  serviceIds?: ServiceId[];
  sortOrder?: number;
  courseCount?: number;
  subcategories?: CourseSubcategory[];
}

export interface CurriculumQualitySpec {
  learningOutcomes?: string[];
  competences?: string[];
  learningTools?: string[];
  pedagogicalMethods?: string[];
  assessmentCriteria?: string[];
  prerequisites?: string[];
  qualityWatchpoints?: string[];
}

export interface UnitSubtopic extends CurriculumQualitySpec {
  id: string;
  title: string;
  description?: string;
  duration?: string;
  content?: string;
  keyPoints?: string[];
}

export interface QADeliveryAcknowledgement {
  confirmedAt: string;
  confirmedBy: string;
  confirmedByName?: string;
  mode: 'video_upload' | 'live_lecture' | 'unit_video';
  checkedItems: string[];
  scopeSummary?: string;
  missingAdminSpecs?: string[];
}

/** A module of a course. Its sub-modules are the course units (Lesson) with its id as moduleId. */
export interface CourseModule {
  id: string;
  title: string;
  /** The code in the syllabus, e.g. NCITM111. */
  code?: string;
  year: string;
  semester: string;
  /** The module has no sub-modules: its topics belong to it directly. They are kept in its one row of lessons. */
  direct?: boolean;
  /** Nothing: 20 coursework, 20 project, 60 final assessment. `whole`: one project of 100 marks. `training`: industrial training, 100 marks. */
  marking?: 'whole' | 'training';
  /** What a learner pays for this module. When every module has a price, the course costs their sum. */
  priceUgx?: number;
}

export interface Course extends Omit<CurriculumQualitySpec, 'prerequisites'> {
  id: string;
  title: string;
  slug: string;
  serviceId: ServiceId;
  sportId?: string; // For Coach Education
  category: string;
  subcategoryId?: string;
  subcategory?: string;
  /** In the order of the course (see src/utils/academicStructure.ts). */
  modules?: CourseModule[];
  /** All categories; the first is also in category and subcategory (see src/utils/educationLevels.ts). */
  placements?: CoursePlacement[];
  year?: string;
  semester?: string;
  description: string;
  learningObjectives: string[];
  level: 'Beginner' | 'Intermediate' | 'Advanced' | 'All Levels';
  duration: string;
  prerequisites: string;
  deliveryMode: string;
  thumbnail: string;
  publicationStatus: 'published' | 'draft';
  instructorId?: string;
  instructorName?: string;
  instructorRole?: string;
  instructorEmail?: string;
  lessonCount?: number;
  isFree?: boolean; // True when course is free (UGX 0 / $0.00)
  /** False while the course has no lesson content: "Coming soon". The database writes it (migration 91). */
  lessonsReady?: boolean;
  includedInTrial?: boolean; // Paid course that new learners may study free during their 7-day trial
  priceUgx?: number; // Tuition fee in Uganda Shilling (UGX)
  priceUsd?: number; // Equivalent tuition fee in USD calculated via live FOREX
  exchangeRateUgxPerUsd?: number; // Snapshot exchange rate (UGX per 1 USD)
  exchangeRateUpdatedAt?: string; // Timestamp of FOREX rate snapshot
  createdAt?: string;
  updatedAt?: string;
}

export interface UnitTopic extends CurriculumQualitySpec {
  id: string;
  title: string;
  description?: string;
  duration?: string;
  content?: string;
  keyPoints?: string[];
  subtopics?: UnitSubtopic[];
  resources?: UnitResource[];
}

export interface UnitVideo {
  id: string;
  title: string;
  url: string;
  duration?: string;
  description?: string;
  provider?: 'youtube' | 'vimeo' | 'mp4' | 'other';
  topicId?: string;
  topicTitle?: string;
  subtopicId?: string;
  subtopicTitle?: string;
  qaDeliveryAck?: QADeliveryAcknowledgement;
}

export interface UnitResource {
  id: string;
  title: string;
  url: string;
  type: 'pdf' | 'doc' | 'slides' | 'sheet' | 'zip' | 'other';
  fileSize?: string;
  pageCount?: number;
  description?: string;
}

export interface UnitLink {
  id: string;
  title: string;
  url: string;
  description?: string;
}

export interface UnitBook {
  id: string;
  title: string;
  author: string;
  isbnOrLink?: string;
  recommendedChapters?: string;
  description?: string;
}

export interface UnitQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
  points?: number;
}

export interface UnitExercise {
  id: string;
  title: string;
  instructions: string;
  /** The topic to which it belongs. Without it, the exercise is about the whole sub-module. */
  topicId?: string;
  deliverableType?: 'text_submission' | 'code' | 'link' | 'practical_task';
  difficulty?: 'beginner' | 'intermediate' | 'advanced';
  expectedDuration?: string;
  hints?: string[];
}

export interface Lesson extends CurriculumQualitySpec {
  id: string;
  courseId: string;
  moduleId?: string;
  category?: string;
  subcategoryId?: string;
  subcategory?: string;
  year?: string;
  semester?: string;
  title: string;
  description: string;
  content: string;
  contentType: 'article' | 'video_summary' | 'exercise' | 'case_study';
  sortOrder: number;
  estimatedDuration: string;
  keyTakeaways?: string[];
  publicationStatus: 'published' | 'draft';
  instructorId?: string;
  instructorName?: string;
  instructorRole?: string;
  instructorEmail?: string;
  // Educational rich content extensions
  topics?: UnitTopic[];
  videos?: UnitVideo[];
  resources?: UnitResource[];
  links?: UnitLink[];
  books?: UnitBook[];
  exercises?: UnitExercise[];
  quizQuestions?: UnitQuizQuestion[];
  readingMaterial?: string;
  feePercentage?: number; // Percentage (0-100) of the overall course fee allocated to this unit
}

export interface UnitPaymentOrder {
  id: string;
  unitIds: string[];
  scope: 'full' | 'partial_units';
  amountUgx: number;
  amountUsd: number;
  exchangeRateUgxPerUsd: number;
  percentagePaid: number;
  paymentMethod?: string;
  reference?: string;
  /** 'requested' = waiting for an admin to confirm payment; 'paid' = confirmed.
   *  Orders saved before task 4.1 have no status and count as paid. */
  status?: 'requested' | 'paid';
  requestedAt?: string;
  /** Set when the payment is confirmed (or for free enrolments). */
  paidAt?: string;
  confirmedById?: string;
}

export interface Enrolment {
  id: string;
  userId: string;
  courseId: string;
  courseTitle: string;
  serviceId: ServiceId;
  status: 'active' | 'completed' | 'cancelled' | 'pending_payment';
  accessScope?: 'full' | 'partial_units';
  paidUnitIds?: string[];
  paidAmountUgx?: number;
  paidAmountUsd?: number;
  paidPercentage?: number;
  paymentOrders?: UnitPaymentOrder[];
  enrolledAt: string;
  cancelledAt?: string;
  updatedAt?: string;
}

export interface Progress {
  id: string;
  userId: string;
  courseId: string;
  lessonId: string;
  completionStatus: 'in_progress' | 'completed';
  completedAt?: string;
  updatedAt?: string;
  completedMaterialIds?: string[];
  watchedVideoIds?: string[];
  lastMaterialId?: string;
  lastMaterialTitle?: string;
  lastStudiedAt?: string;
  timeSpentSeconds?: number;
  materialTimeSeconds?: Record<string, number>;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  username?: string;
  phoneNumber?: string;
  role: 'learner' | 'instructor' | 'admin' | 'educator' | 'revoked';
  adminTier?: 'super_admin' | 'admin';
  serviceId?: ServiceId;
  targetService?: ServiceId | 'all';
  registeredServices?: ServiceId[];
  adminService?: ServiceId | 'all';
  learnerCategories?: string;
  bio?: string;
  photoURL?: string;
  title?: string;
  trialStartedAt?: string;
  trialEndsAt?: string;
  assignedServices?: (ServiceId | 'all')[];
  assignedPlatforms?: string[];
  registeredPlatforms?: string[];
  defaultDeliveryAddress?: string;
  district?: string;
  primarySport?: SportCategory;
  lastLearningSession?: {
    courseId: string;
    courseTitle?: string;
    serviceId?: ServiceId;
    lessonId: string;
    lessonTitle?: string;
    materialId?: string;
    materialTitle?: string;
    scrollPercent?: number;
    videoTimestamp?: number;
    timeSpentSeconds?: number;
    updatedAt: string;
  };
  createdAt?: string;
  updatedAt?: string;
  createdByAdmin?: string;
  deletedAt?: string;
  deletedBy?: string;
  status?: 'active' | 'suspended' | 'deleted';
  mfaEnrolled?: boolean;
  passwordChangedAt?: string;
  lastSecuritySignInAt?: string;
  emailVerified?: boolean;
  emailVerificationSentAt?: string;
}

export type AdminPlatformId =
  | 'sportech-innovations'
  | 'sportech-education'
  | 'sportech-podcast'
  | 'sportech-shop'
  | 'sportech-fitness'
  | 'all'
  | (string & {});

export interface AdminAccount {
  id: string;
  uid: string;
  email: string;
  displayName: string;
  title: string;
  adminTier: 'super_admin' | 'admin';
  status: 'active' | 'suspended';
  assignedServices: (ServiceId | 'all')[];
  assignedPlatforms?: string[];
  /** Given by the super admin: may download and print course content. */
  canDownloadContent?: boolean;
  mfaEnrolled?: boolean;
  passwordResetRequestedAt?: string;
  createdBy: string;
  createdByUid?: string;
  grantedAt?: string;
  createdAt: string;
  updatedAt?: string;
  credentialsSentAt?: string;
  credentialsSentTo?: string;
  credentialsSentBy?: string;
  credentialsSentChannel?: 'firebase_email' | 'email_client' | 'gmail_web' | 'manual_share';
}

export interface AdminCredentialVaultRecord {
  id: string;
  uid: string;
  email: string;
  passwordUpdatedAt: string;
  issuedBy: string;
  issuedByUid?: string;
  updatedAt?: string;
}

export interface EducatorAccount {
  id: string;
  uid?: string;
  username: string;
  email: string;
  displayName: string;
  title: string;
  assignedServices: (ServiceId | 'all')[];
  status: 'active' | 'suspended';
  mfaEnrolled?: boolean;
  passwordResetRequestedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
  credentialsSentAt?: string;
  credentialsSentTo?: string;
  credentialsSentBy?: string;
  credentialsSentChannel?: 'firebase_email' | 'email_client' | 'gmail_web' | 'manual_share';
}

export interface Enquiry {
  id: string;
  name: string;
  email: string;
  phone?: string;
  serviceId: string;
  subject: string;
  message: string;
  userType?: string;
  status: 'new' | 'in_review' | 'responded' | 'archived';
  createdAt: string;
  updatedAt?: string;
}

export type MaterialType =
  | 'assignment'
  | 'test'
  | 'project'
  | 'quiz'
  | 'document'
  | 'video'
  | 'audio'
  | 'question'
  | 'tactical_diagram';

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctOptionIndex: number;
  explanation?: string;
  points: number;
}

export interface LearningMaterial {
  id: string;
  courseId: string;
  courseTitle?: string;
  serviceId?: ServiceId;
  category?: string;
  subcategoryId?: string;
  subcategory?: string;
  year?: string;
  semester?: string;
  lessonId?: string;
  lessonTitle?: string;
  /** Only for an assessment of a whole module. It then has no lessonId and stands beside the sub-modules. */
  moduleId?: string;
  topicId?: string; // Topic/sub-unit inside the course unit
  topicTitle?: string; // Human-readable topic title inside the unit
  subtopicId?: string; // Specific subtopic inside the topic
  subtopicTitle?: string; // Human-readable subtopic title
  title: string;
  description: string;
  type: MaterialType;
  content: string; // Instructions, document notes, markdown, question prompt, or media embed URL
  mediaUrl?: string; // Direct audio/video URL or file link (Google Drive, Docs, YouTube, MP4, MP3)
  isGradable?: boolean; // True for assessments (assignments, tests, projects, quizzes); False for study resources (documents, videos, audios)
  quizData?: {
    questions: QuizQuestion[];
    passingScorePercentage?: number;
  };
  totalPoints: number; // Required only for gradable assessments; 0 for study resources
  dueDate?: string;
  resourceLinks?: {
    title: string;
    url: string;
    fileType: 'pdf' | 'video' | 'audio' | 'document' | 'link' | 'image' | 'code';
  }[];
  format?: 'text' | 'pdf' | 'video' | 'audio' | 'interactive_quiz' | 'tactical_board' | 'document';
  duration?: string; // Optional duration label (e.g. "08:45" or "12 mins")
  pageCount?: number; // Document page count for educational consultant pacing
  publicationStatus: 'published' | 'draft';
  approvalStatus?: ApprovalStatus;
  submittedByRole?: 'admin' | 'educator';
  submittedById?: string;
  submittedByName?: string;
  approvalNotes?: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  liveSessionId?: string; // Reference back to live lecture session when archived as course replay material
  qaDeliveryAck?: QADeliveryAcknowledgement;
  createdBy?: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export type ApprovalStatus = 'pending_approval' | 'approved' | 'rejected';

/** How an educator marked a project, line by line (src/utils/moduleProjects.ts). */
export interface ProjectMarkingSheet {
  /** A project when it is not said. Industrial training has a sheet of its own. */
  kind?: 'project' | 'training';
  lines: Partial<Record<'plan' | 'skills' | 'work' | 'proof' | 'report' | 'talk' | 'attendance' | 'time' | 'discipline' | 'initiative' | 'performance', { marks?: number; comment?: string }>>;
  /** Up to one week late: 2 of the 20 marks less. */
  late?: boolean;
}

export interface Submission {
  id: string;
  materialId: string;
  materialTitle: string;
  courseId: string;
  courseTitle: string;
  serviceId: ServiceId;
  lessonId?: string;
  lessonTitle?: string;
  topicId?: string;
  topicTitle?: string;
  userId: string;
  learnerName: string;
  learnerEmail: string;
  submissionType: MaterialType;
  submissionMethod?: 'file_upload' | 'external_link' | 'text_response' | 'interactive_quiz';
  submittedAt: string;
  content: string; // Answer text, notes, or response summary
  attachmentUrl?: string; // Data URL or storage URL for uploaded file
  attachmentName?: string;
  attachmentType?: 'pdf' | 'slides' | 'sheet' | 'doc' | 'zip' | 'other';
  attachmentSize?: string;
  attachmentStorageKey?: string;
  attachmentSha256?: string;
  attachmentScanStatus?: 'verified_clean' | 'pending_scan' | 'quarantined';
  externalLink?: string; // Google Drive link, Google Docs, GitHub, Figma, etc.
  externalLinkPlatform?: string;
  quizAnswers?: Record<string, number>; // questionId -> chosen index
  status: 'pending' | 'graded' | 'revision_requested';
  score?: number;
  maxScore: number;
  percentage?: number;
  gradeLetter?: import('../utils/gradeScale').GradeLetter;
  feedback?: string;
  /** Only for a project of a module. */
  marking?: ProjectMarkingSheet;
  gradedBy?: string;
  gradedByName?: string;
  gradedAt?: string;
  gradeApprovalStatus?: ApprovalStatus;
  gradeReviewNotes?: string;
  gradeReviewedById?: string;
  gradeReviewedByName?: string;
  gradeReviewedAt?: string;
}

export type InteractionType = 'question' | 'enquiry' | 'praise';

export interface CourseInteraction {
  id: string;
  type: InteractionType;
  thumbsUp: boolean;
  praiseTag?: string;
  sentimentLabel?: 'positive' | 'curious' | 'needs_clarification';
  courseId: string;
  courseTitle: string;
  serviceId: ServiceId;
  lessonId: string;
  lessonTitle: string;
  topicId?: string;
  topicTitle?: string;
  materialId?: string;
  materialTitle?: string;
  materialType?: string;
  instructorId?: string;
  instructorName: string;
  instructorEmail?: string;
  instructorRole?: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  subject?: string;
  message: string;
  instructorReply?: string;
  repliedById?: string;
  repliedByName?: string;
  repliedAt?: string;
  status: 'open' | 'replied' | 'acknowledged' | 'resolved';
  replyApprovalStatus?: ApprovalStatus;
  pendingStatus?: 'replied' | 'acknowledged' | 'resolved';
  replyReviewNotes?: string;
  replyReviewedById?: string;
  replyReviewedByName?: string;
  replyReviewedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface CourseSuggestion {
  id: string;
  courseId: string;
  courseTitle: string;
  serviceId: ServiceId;
  lessonId?: string;
  lessonTitle?: string;
  materialId?: string;
  materialTitle?: string;
  targetType: 'course' | 'unit' | 'material';
  suggestionType: 'addition' | 'correction' | 'suggestion';
  subject: string;
  message: string;
  educatorId: string;
  educatorName: string;
  educatorEmail?: string;
  status: 'pending_approval' | 'approved' | 'implemented' | 'rejected';
  adminNotes?: string;
  reviewedById?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PartnerLogo {
  id: string;
  name: string;
  logoUrl: string;
  sortOrder: number;
  isActive: boolean;
  logoScale?: number;
  offsetX?: number;
  offsetY?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SportLogo {
  id: string;
  name: string;
  logoUrl: string;
  sortOrder: number;
  isActive: boolean;
  logoScale?: number;
  offsetX?: number;
  offsetY?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type LiveStreamMode = 'webrtc_broadcast' | 'jitsi_room' | 'external_stream';
export type LiveSessionStatus = 'scheduled' | 'live' | 'ended' | 'cancelled';

export interface LiveLectureSession {
  id: string;
  courseId: string;
  courseTitle: string;
  serviceId: ServiceId;
  lessonId?: string;
  lessonTitle?: string;
  topicId?: string;
  topicTitle?: string;
  subtopicId?: string;
  subtopicTitle?: string;
  title: string;
  description: string;
  instructorId: string;
  instructorName: string;
  instructorEmail?: string;
  scheduledStart: string; // ISO datetime string
  durationMinutes: number;
  status: LiveSessionStatus;
  streamMode: LiveStreamMode;
  streamUrl?: string;
  recordingUrl?: string;
  archivedMaterialId?: string;
  jitsiRoomName?: string;
  startedAt?: string;
  endedAt?: string;
  autoStartOnYouTubeLive?: boolean;
  youtubeChannelUrl?: string;
  listeningStartedAt?: string;
  youtubeDetectedVideoId?: string;
  qaDeliveryAck?: QADeliveryAcknowledgement;
  createdBy: string;
  createdAt: string;
  updatedAt?: string;
}

export interface LiveLectureMessage {
  id: string;
  sessionId: string;
  userId: string;
  senderName: string;
  senderRole: 'learner' | 'educator' | 'admin';
  type: 'chat' | 'question' | 'announcement';
  text: string;
  isAnswered?: boolean;
  isPinned?: boolean;
  createdAt: string;
}

export interface LiveLectureParticipant {
  userId: string;
  displayName: string;
  role: 'learner' | 'educator' | 'admin';
  isOnline: boolean;
  handRaised: boolean;
  handRaisedAt?: string;
  joinedAt: string;
  lastSeenAt: string;
}

export interface WebRtcPeerSignal {
  viewerId: string;
  viewerName?: string;
  connectionEpoch: number;
  offerSdp?: string; // JSON-stringified RTCSessionDescriptionInit (written by host)
  answerSdp?: string; // JSON-stringified RTCSessionDescriptionInit (written by viewer)
  hostIceCandidates?: string[]; // JSON-stringified RTCIceCandidateInit[] (written by host)
  viewerIceCandidates?: string[]; // JSON-stringified RTCIceCandidateInit[] (written by viewer)
  updatedAt: string;
}

export type SitePageId = 'home' | 'about' | 'contact' | 'innovations' | 'podcast';

export type InnovationsNavActionType =
  | 'section'
  | 'modal'
  | 'enter_education'
  | 'enter_podcast'
  | 'enter_shop'
  | 'external_url';

export type InnovationsNavSubItemAction =
  | 'enter_education'
  | 'enter_podcast'
  | 'enter_shop'
  | 'nav_page'
  | 'enquiry'
  | 'external_url';

export interface InnovationsNavSubItem {
  id: string;
  label: string;
  actionType: InnovationsNavSubItemAction;
  targetValue?: string;
  sortOrder: number;
}

export interface InnovationsGallerySlide {
  id: string;
  title: string;
  caption: string;
  metaLabel?: string;
  imageUrl: string;
  ctaLabel?: string;
  ctaAction?: 'enter_education' | 'enter_podcast' | 'enter_shop' | 'signup' | 'enquiry' | 'external_url';
  targetUrl?: string;
}

export interface InnovationsVisualCard {
  id: string;
  title: string;
  caption: string;
  metricValue?: string;
  imageUrl?: string;
}

export interface InnovationsHeroSlide {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaText: string;
  ctaAction: 'enter_education' | 'enter_podcast' | 'enter_shop' | 'signup' | 'navigate_page';
  targetSlug?: string;
}

export interface InnovationsNavItem {
  id: string;
  label: string;
  slug: string;
  eyebrow?: string;
  headline?: string;
  summary: string;
  body: string;
  heroImageUrl?: string;
  subItems?: InnovationsNavSubItem[];
  gallerySlides?: InnovationsGallerySlide[];
  visualCards?: InnovationsVisualCard[];
  ctaLabel?: string;
  actionType: InnovationsNavActionType;
  targetValue?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type InnovationsServiceStatus = 'live' | 'coming_soon' | 'beta';

export interface InnovationsServiceItem {
  id: string;
  title: string;
  tagline: string;
  description: string;
  badgeText: string;
  status: InnovationsServiceStatus;
  imageUrl?: string;
  ctaLabel: string;
  actionType: 'enter_education' | 'enter_podcast' | 'enter_shop' | 'open_details' | 'external_url';
  targetUrl?: string;
  isFeatured: boolean;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface InnovationsStepItem {
  id: string;
  stepNumber: string;
  title: string;
  description: string;
}

export interface InnovationsFaqItem {
  id: string;
  question: string;
  answer: string;
}

export type ServiceCarouselDirection = 'rtl' | 'ltr';

export type ServiceCarouselCardAction =
  | 'enter_education'
  | 'enter_podcast'
  | 'enter_shop'
  | 'open_chooser'
  | 'enquiry'
  | 'external_url';

export interface ServiceCarouselCardItem {
  id: string;
  title: string;
  badgeText: string;
  metaText: string;
  description: string;
  imageUrl?: string;
  ctaLabel: string;
  actionType: ServiceCarouselCardAction;
  targetUrl?: string;
  sortOrder: number;
  isActive: boolean;
}

export interface InnovationsServiceCarouselGroup {
  id: string;
  serviceKey: string;
  title: string;
  subtitle: string;
  badgeText: string;
  ctaLabel: string;
  ctaAction: ServiceCarouselCardAction;
  targetUrl?: string;
  direction: ServiceCarouselDirection;
  containerBgClass: string;
  sortOrder: number;
  isActive: boolean;
  cards: ServiceCarouselCardItem[];
}

export interface SportechInnovationsPageContent {
  logoTitle: string;
  logoSubtitle: string;
  loginLinkText: string;
  signupButtonText: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCtaText: string;
  heroSecondaryCtaText: string;
  heroBackdropUrl: string;
  heroSlides?: InnovationsHeroSlide[];
  servicesSectionKicker: string;
  servicesSectionTitle: string;
  servicesSectionSubtitle: string;
  serviceCarousels?: InnovationsServiceCarouselGroup[];
  stepsSectionKicker: string;
  stepsSectionTitle: string;
  steps: InnovationsStepItem[];
  devicesSectionKicker: string;
  devicesSectionTitle: string;
  devicesSectionSubtitle: string;
  devicesSectionHighlights: string[];
  devicesImageUrl: string;
  showcaseSlides?: InnovationsGallerySlide[];
  devicesCtaText: string;
  sectionsHubKicker: string;
  sectionsHubTitle: string;
  sectionsHubSubtitle: string;
  faqTitle: string;
  faqs: InnovationsFaqItem[];
  bottomCtaTitle: string;
  bottomCtaSubtitle: string;
  bottomCtaButtonText: string;
  footerTagline: string;
  footerContactEmail: string;
  footerLocation: string;
  footerCopyright: string;
}

export interface BillboardSlideContent {
  id: string;
  dropTag: string;
  badgeLabel: string;
  badgeColorClass: string;
  titleLine1: string;
  titleLine2: string;
  kicker: string;
  pillButtonText: string;
  pillButtonPrice: string;
  exploreLinkText: string;
  targetService: ServiceId;
  courseTargetId?: string;
  imageSrc: string;
  certificationBadge: {
    icon: 'trophy' | 'shield' | 'code' | 'grad' | 'scale';
    title: string;
    subtitle: string;
  };
  dispatchFooter: string;
  termsText?: string;
}

export interface AcademyCarouselMeta {
  title: string;
  subtitle: string;
  badgeText: string;
}

export interface AcademyHeroContent {
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  imageUrl?: string;
}

export interface HomePageContent {
  heroEyebrow?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  heroBackdropUrl?: string;
  academyHeroes?: Record<ServiceId, AcademyHeroContent>;
  billboardSlides: BillboardSlideContent[];
  guestSectionKicker: string;
  guestSectionTitle: string;
  guestSectionDescription: string;
  academyCarousels: Record<ServiceId, AcademyCarouselMeta>;
  learnerSectionKicker: string;
  learnerSectionDescription: string;
  signInSectionTitle: string;
  signInSectionSubtitle: string;
  signInQuickDemoHeading: string;
  sportsOfferTitle: string;
  sportsOfferEmptyMessage: string;
  sportsOfferAddButtonLabel: string;
  partnerMarqueeTitle: string;
  partnerMarqueeEmptyMessage: string;
  partnerMarqueeAddButtonLabel: string;
}

export interface AboutUsPillarItem {
  id: string;
  icon: 'target' | 'globe' | 'shield' | 'award' | 'compass';
  title: string;
  description: string;
}

export interface AboutUsAcademyCard {
  id: string;
  serviceId: ServiceId;
  title: string;
  description: string;
  bullets: string[];
  priceLabel: string;
  buttonText: string;
  targetView: string;
}

export interface AboutUsStatItem {
  id: string;
  value: string;
  label: string;
  accentColor: 'blue' | 'emerald' | 'amber' | 'sky';
}

export interface AboutUsPageContent {
  heroImageUrl?: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryButtonText: string;
  heroSecondaryButtonText: string;
  pillars: AboutUsPillarItem[];
  academiesKicker: string;
  academiesTitle: string;
  academiesSubtitle: string;
  academyCards: AboutUsAcademyCard[];
  stats: AboutUsStatItem[];
  ctaTitle: string;
  ctaDescription: string;
  ctaPrimaryButtonText: string;
  ctaSecondaryButtonText: string;
}

export interface ContactTrackGuidanceItem {
  id: string;
  serviceId: ServiceId;
  label: string;
  priceLabel: string;
}

export interface ContactUsPageContent {
  heroImageUrl?: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  campusHubTitle: string;
  locationTitle: string;
  locationAddress: string;
  phoneTitle: string;
  phoneNumbers: string;
  phoneSublabel: string;
  emailTitle: string;
  primaryEmail: string;
  secondaryEmail: string;
  hoursTitle: string;
  weekdayHours: string;
  weekendHours: string;
  socialCardTitle: string;
  socialCardStatus: string;
  socialCardDescription: string;
  trackGuidanceTitle: string;
  trackGuidanceItems: ContactTrackGuidanceItem[];
  formTitle: string;
  formSubtitle: string;
  formMessagePlaceholder: string;
  formSubmitButtonText: string;
  formSuccessNote: string;
  userTypeLabels: {
    learner: string;
    coach: string;
    parent: string;
    institution: string;
  };
  communityBannerBadge: string;
  communityBannerTitle: string;
  communityBannerDescription: string;
}

export interface SportechPodcastPageContent {
  heroBackdropUrl?: string;
  logoTitle: string;
  logoSubtitle: string;
  eyebrow: string;
  headline: string;
  subtitle: string;
  primaryCtaLabel: string;
  highlightsBadge: string;
  highlightsTitle: string;
  upcomingBadge: string;
  upcomingTitle: string;
  directoryBadge: string;
  directoryTitle: string;
  footerTagline: string;
  footerContactEmail: string;
  footerLocation: string;
  footerCopyright: string;
}

export interface SitePageContentMap {
  home: HomePageContent;
  about: AboutUsPageContent;
  contact: ContactUsPageContent;
  innovations: SportechInnovationsPageContent;
  podcast: SportechPodcastPageContent;
}

export interface SitePageDocument<T = any> {
  pageId: SitePageId;
  data: T;
  updatedAt: string;
  updatedBy?: string;
}

export type ErrorReportSeverity = 'error' | 'warning' | 'info';
export type ErrorReportStatus = 'open' | 'in_progress' | 'done';

export interface SystemErrorReport {
  id: string;
  title: string;
  severity: ErrorReportSeverity;
  status: ErrorReportStatus;
  userMessage: string;
  technicalDetails: string;
  howToFix: string;
  locationLabel?: string;
  source?: string;
  errorCode?: string;
  rawError?: string;
  actionUrl?: string;
  pageUrl?: string;
  userRole?: string;
  userEmail?: string;
  userId?: string;
  viewport?: string;
  occurrenceCount: number;
  adminNotes?: string;
  reportedToDeveloper?: boolean;
  reportedToDeveloperAt?: string;
  resolvedAt?: string;
  resolvedBy?: string;
  dedupeKey?: string;
  createdAt: string;
  updatedAt: string;
}

export type TalkTopicDomain =
  | 'sports'
  | 'technology'
  | 'teenager_education'
  | 'sports_tech'
  | 'career_leadership'
  | 'officiating_ethics';

export type TalkTargetApp = ServiceId | 'all' | 'teenager-education';
export type PodcastMediaKind = 'video' | 'audio';
export type PodcastLanguage = 'English' | 'Luganda' | 'Swahili';
export type PodcastCategory = 'tech' | 'sports' | 'sports_tech';
export type PodcastFormatType =
  | 'full_episode'
  | 'short'
  | 'reel'
  | 'live_stream'
  | 'interview'
  | 'documentary'
  | 'audio_episode'
  | 'audio_bite'
  | 'audio_interview'
  | 'audio_series';

export type TalkDeliveryMode =
  | 'youtube_live'
  | 'recorded_upload'
  | 'in_app_recording'
  | 'audio_upload'
  | 'audio_recording';
export type PodcastReviewStatus = 'draft' | 'in_review' | 'changes_requested' | 'approved';
export type TalkStatus = 'scheduled' | 'live' | 'recorded' | 'pending_upload' | 'ended';

export interface SportechTalk {
  id: string;
  title: string;
  topicTheme: string;
  description: string;
  domain: TalkTopicDomain;
  language?: PodcastLanguage;
  podcastCategory?: PodcastCategory;
  sportTopic?: string;
  mediaKind?: PodcastMediaKind;
  podcastFormat?: PodcastFormatType;
  seriesName?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  tags?: string[];
  targetApps: TalkTargetApp[];
  speakerName: string;
  speakerRole: string;
  speakerOrganization?: string;
  speakerBio?: string;
  thumbnailUrl?: string;
  highlightVideoUrl?: string;
  deliveryMode: TalkDeliveryMode;
  status: TalkStatus;
  streamUrl?: string;
  recordingUrl?: string;
  audioUrl?: string;
  youtubeChannelUrl?: string;
  youtubeDetectedVideoId?: string;
  autoStartOnYouTubeLive?: boolean;
  listeningStartedAt?: string;
  scheduledStart?: string;
  durationMinutes?: number;
  startedAt?: string;
  endedAt?: string;
  publicationStatus: 'published' | 'draft';
  /** Task 5.2c: team members send items for review; only a Podcast admin publishes. */
  reviewStatus?: PodcastReviewStatus;
  reviewNote?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  /** The approved topic proposal this episode comes from (optional). */
  topicProposalId?: string | null;
  featured?: boolean;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export type TalkShowcaseItemKind = 'video_highlight' | 'upcoming_poster';
export type ShowcaseContentFormat =
  | 'highlight'
  | 'short'
  | 'reel'
  | 'trailer'
  | 'audio_clip'
  | 'poster';
export type ShowcaseAspectOrientation = 'landscape' | 'portrait' | 'square';
export type ShowcaseButtonActionType =
  | 'open_preview'
  | 'open_linked_talk'
  | 'external_link'
  | 'scroll_directory';
export type ShowcaseButtonVariant = 'primary' | 'dark' | 'outline';

export interface ShowcaseActionButton {
  id: string;
  label: string;
  actionType: ShowcaseButtonActionType;
  url?: string;
  variant: ShowcaseButtonVariant;
}

export interface SportechTalkShowcaseItem {
  id: string;
  kind: TalkShowcaseItemKind;
  mediaKind?: PodcastMediaKind;
  contentFormat?: ShowcaseContentFormat;
  title: string;
  caption?: string;
  badgeText?: string;
  showBadge?: boolean;
  eyebrowText?: string;
  showOverlayText?: boolean;
  actionButtons?: ShowcaseActionButton[];
  domain: TalkTopicDomain;
  language?: PodcastLanguage;
  podcastCategory?: PodcastCategory;
  sportTopic?: string;
  targetApps: TalkTargetApp[];
  speakerName?: string;
  speakerRole?: string;
  imageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  durationLabel?: string;
  eventDateLabel?: string;
  aspectOrientation?: ShowcaseAspectOrientation;
  linkedTalkId?: string;
  featured: boolean;
  displayOrder: number;
  publicationStatus: 'published' | 'draft';
  /** Task 5.2c: team members send items for review; only a Podcast admin publishes. */
  reviewStatus?: PodcastReviewStatus;
  reviewNote?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface SportechTalkMessage {
  id: string;
  talkId: string;
  userId: string;
  senderName: string;
  senderRole: 'learner' | 'educator' | 'admin';
  type: 'comment' | 'question' | 'highlight';
  text: string;
  isPinned?: boolean;
  isAnswered?: boolean;
  createdAt: string;
}

export type CertificateRecordStatus = 'active' | 'revoked';

export interface IssuedCertificate {
  id: string;
  verificationId: string;
  userId: string;
  recipientName: string;
  courseId: string;
  courseTitle: string;
  /** Only on the certificate of one module. The certificate of a course has none of these. */
  moduleId?: string;
  moduleTitle?: string;
  moduleCode?: string;
  /** "Year 1, Semester 1" */
  moduleTerm?: string;
  serviceId: ServiceId;
  category?: string;
  subcategory?: string;
  sportId?: string;
  level?: string;
  duration?: string;
  instructorName?: string;
  instructorRole?: string;
  completedUnitsCount?: number;
  totalUnitsCount?: number;
  approvedScorePercent?: number;
  approvedGradeLetter?: string;
  /** Only for a whole course: the grade points out of 5, and the class of the award. */
  cgpa?: number;
  awardClass?: string;
  status: CertificateRecordStatus;
  issuedAt: string;
  issuedBy: 'system_completion' | 'admin';
  issuedByUid?: string;
  /** Who signed it (certificate_signers). */
  signerIds?: string[];
  /** The learner lets anyone who checks the document see the marks. */
  showMarks?: boolean;
  securityFingerprint: string;
  revokedAt?: string;
  revokedByUid?: string;
  revokedByName?: string;
  revokedReason?: string;
  reinstatedAt?: string;
  updatedAt?: string;
}

export interface CertificateVerificationLog {
  id: string;
  certId: string;
  verifiedAt: string;
  outcome: 'active' | 'revoked';
  verifierType: 'qr_scan' | 'manual_id' | 'admin_audit';
}

/** What anyone learns with the number of a certificate or transcript. The marks only when the learner allows it. */
export interface CheckedDocument {
  kind: 'course' | 'module' | 'transcript' | 'training';
  number: string;
  status: CertificateRecordStatus;
  name: string;
  course: string;
  module?: string;
  moduleCode?: string;
  moduleTerm?: string;
  serviceId: ServiceId;
  issuedAt: string;
  /** The time of an industrial training. */
  startsOn?: string;
  endsOn?: string;
  revokedAt?: string;
  /** The grade of a module. A course and a transcript have a CGPA and a class instead. */
  letter?: string;
  gpa?: number;
  standing?: string;
  modules?: TranscriptModuleEntry[];
}

/** One line of a transcript: a module, or a part that stands in no module. */
export interface TranscriptModuleEntry {
  number: string;
  title: string;
  code?: string;
  /** "Year 1, Semester 1" */
  term?: string;
  percent?: number;
  letter: string;
  gradePoint?: number;
  hours?: number;
  /** The learner took the final assessment more than once. */
  retaken?: boolean;
  parts?: { number: string; title: string; percent?: number }[];
}

export type TranscriptType = 'partial' | 'full';

export interface TranscriptUnitGradeEntry {
  lessonId: string;
  unitNumber: number;
  /** "2.1", as in the course. */
  numberLabel?: string;
  /** "Module 2: Introduction to ICT", for the heading above its sub-modules. */
  moduleLabel?: string;
  unitTitle: string;
  termLabel?: string;
  isCompleted: boolean;
  completionLabel: string;
  completedAt?: string;
  assessmentsSubmitted?: number;
  assessmentsGraded?: number;
  scorePercent?: number;
  gradeLetter: string;
  gradePoint?: number;
}

export interface TranscriptCourseEntry {
  courseId: string;
  courseTitle: string;
  serviceId: ServiceId;
  category?: string;
  instructorName?: string;
  completedUnits: number;
  totalUnits: number;
  completionPercent: number;
  gradedUnitsCount: number;
  courseAveragePercent?: number;
  courseGradeLetter: string;
  courseGpa?: number;
  courseStanding?: string;
  units: TranscriptUnitGradeEntry[];
  modules?: TranscriptModuleEntry[];
  /** The GPA of each semester. */
  terms?: { term: string; gpa: number }[];
}

export interface IssuedTranscript {
  id: string;
  verificationId: string;
  userId: string;
  studentName: string;
  transcriptType: TranscriptType;
  scopeCourseId?: string;
  scopeLabel: string;
  courses: TranscriptCourseEntry[];
  totalCoursesCount: number;
  completedUnitsTotal: number;
  totalUnitsAcrossScope: number;
  gradedUnitsCount: number;
  overallAveragePercent?: number;
  overallGradeLetter: string;
  cgpa?: number;
  gpaScale: string;
  academicStanding: string;
  status: CertificateRecordStatus;
  issuedAt: string;
  issuedBy: 'system_transcript' | 'admin';
  issuedByUid?: string;
  /** Who signed it (certificate_signers). */
  signerIds?: string[];
  /** The learner lets anyone who checks the document see the marks. */
  showMarks?: boolean;
  securityFingerprint: string;
  revokedAt?: string;
  revokedByUid?: string;
  revokedByName?: string;
  revokedReason?: string;
  reinstatedAt?: string;
  updatedAt?: string;
}

export interface TranscriptVerificationLog {
  id: string;
  transcriptId: string;
  verifiedAt: string;
  outcome: 'active' | 'revoked';
  verifierType: 'qr_scan' | 'manual_id' | 'admin_audit';
}

// ==========================================
// SPORTECH NEWSROOM & EDITORIAL CMS TYPES
// ==========================================
export type NewsTemplateId =
  | 'press_release'
  | 'admissions_brief'
  | 'sports_tech_feature'
  | 'event_clinic_recap'
  | 'podcast_spotlight'
  | 'partnership_announcement';

export type NewsTargetPlatform =
  | 'innovations'
  | 'education'
  | 'code-academy'
  | 'athlete-education'
  | 'coach-education'
  | 'referees-academy'
  | 'podcast'
  | 'sportech-shop'
  | 'verify-certificate'
  | 'enquiry';

export type NewsPublicationStatus = 'published' | 'draft';

export interface NewsCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface NewsArticle {
  id: string;
  title: string;
  slug: string;
  templateType: NewsTemplateId;
  categoryId: string;
  categoryName: string;
  eyebrow?: string;
  summary: string;
  body: string;
  pullQuote?: string;
  highlights?: string[];
  coverImageUrl?: string;
  imageCaption?: string;
  authorName: string;
  authorRole?: string;
  readTimeMinutes: number;
  publishedAtLabel: string;
  targetPlatform?: NewsTargetPlatform;
  ctaLabel?: string;
  externalUrl?: string;
  isFeatured: boolean;
  isBreaking?: boolean;
  publicationStatus: NewsPublicationStatus;
  sortOrder: number;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

// ==========================================
// SPORTECH COMPANY PORTAL & SUPER ADMIN CMS TYPES
// ==========================================
export type CompanyEntryActionType =
  | 'none'
  | 'enquiry'
  | 'open_newsroom'
  | 'enter_education'
  | 'enter_podcast'
  | 'enter_shop'
  | 'external_url';

export interface CompanyCategory {
  id: string;
  name: string;
  slug: string;
  eyebrow?: string;
  headline?: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CompanyEntry {
  id: string;
  categoryId: string;
  categoryName: string;
  categorySlug: string;
  title: string;
  subtitle?: string;
  badgeLabel?: string;
  metaText?: string;
  summary: string;
  body: string;
  highlights?: string[];
  imageUrl?: string;
  contactEmail?: string;
  contactPhone?: string;
  locationLabel?: string;
  ctaLabel?: string;
  actionType?: CompanyEntryActionType;
  actionUrl?: string;
  isFeatured: boolean;
  publicationStatus: 'published' | 'draft';
  sortOrder: number;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

// ==========================================
// SPORTECH SHOP COMMERCE & FULFILLMENT TYPES
// ==========================================
export type Currency = 'UGX';

export type SportCategory =
  | 'football'
  | 'running'
  | 'basketball'
  | 'gym'
  | 'combat'
  | 'rugby'
  | 'tennis'
  | 'cycling'
  | 'other'
  /** A sport from "Our Sports Offer" without a Shop group of its own. */
  | (string & {});

export type ProductSegment =
  | 'training_gear'
  | 'match_equipment'
  | 'off_pitch_wear'
  | 'recovery_gear'
  | 'other';

export interface ShopProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  sport: SportCategory;
  sportName: string;
  segment: ProductSegment;
  segmentName: string;
  imageUrl: string;
  images?: string[];
  price: number;
  currency: Currency;
  stockQuantity: number;
  sku: string;
  isActive: boolean;
  featured?: boolean;
  brand: string;
  sizes?: string[];
  specs?: string[];
  createdAt?: string;
  updatedAt?: string;
  categoryId?: string;
  categoryName?: string;
  sportType?: string;
}

export interface SportDefinition {
  id: SportCategory;
  name: string;
  icon: string;
  description: string;
}

export interface SegmentDefinition {
  id: ProductSegment;
  name: string;
  description: string;
  badge: string;
}

export interface ShopCategory {
  id: string;
  name: string;
  slug: string;
  description?: string;
  sport?: SportCategory;
}

export interface CartItem {
  product: ShopProduct;
  quantity: number;
  selectedSize?: string;
}

export type OrderStatus = 'pending' | 'confirmed' | 'processing' | 'dispatched' | 'delivered' | 'cancelled';

export interface OrderItemSnapshot {
  productId: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  imageUrl: string;
  sport: SportCategory;
  segment?: ProductSegment;
  selectedSize?: string;
}

export type FulfillmentType = 'delivery' | 'pickup';

export interface PickupLocation {
  id: string;
  name: string;
  address: string;
  district: string;
  contactPhone: string;
  contactPerson?: string;
  operatingHours: string;
  instructions?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ShopOrder {
  id?: string;
  orderNumber: string;
  customerId: string;
  customerEmail: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  district: string;
  deliveryInstructions?: string;
  fulfillmentType?: FulfillmentType;
  pickupLocationId?: string;
  pickupLocationName?: string;
  pickupLocationAddress?: string;
  pickupContactPhone?: string;
  items: string; // JSON encoded OrderItemSnapshot[]
  subtotal: number;
  deliveryFee: number;
  totalAmount: number;
  currency: Currency;
  orderStatus: OrderStatus;
  /** Task 6.3: until online payments (Phase 8), customers pay on handover. Set by the database. */
  paymentMethod?: 'pay_on_handover' | 'pesapal';
  paymentStatus?: ShopPaymentStatus;
  paidAt?: string;
  paidBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type ShopPaymentStatus = 'unpaid' | 'paid' | 'refunded';

export type ShopActiveScreen =
  | 'home'
  | 'catalog'
  | 'dashboard'
  | 'schedule'
  | 'disciplines'
  | 'about'
  | 'contact'
  | 'help'
  | 'admin';

export type ShopHelpTab =
  | 'order'
  | 'track'
  | 'returns'
  | 'warranty'
  | 'faqs'
  | 'live_help'
  | 'whatsapp'
  | 'message';

export interface ShopPromoSlide {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  discountBadge: string;
  imageUrl: string;
  accentColor: string;
  ctaText: string;
  targetSport: string;
}

export interface ShopJumiaShowcaseCard {
  id: string;
  badgeText: string;
  badgeColor: string;
  title: string;
  subtitle: string;
  highlightLine: string;
  imageUrl: string;
  targetSport: string;
  bgColor: string;
}

export interface ShopJumiaCategoryHighlight {
  id: string;
  title: string;
  imageUrl: string;
  targetSport: string;
  tag: string;
}

export interface ShopHomePageContent {
  heroTitle: string;
  heroSubtitle: string;
  heroTagline: string;
  heroImageUrl: string;
  bannerStripText: string;
  bannerStripHighlight: string;
  promoSlides: ShopPromoSlide[];
  jumiaTopBannerTitle: string;
  jumiaTopBannerSubtitle: string;
  jumiaTopBannerButtonText: string;
  jumiaTopBannerDiscountText: string;
  jumiaTopBannerBgColor: string;
  jumiaShowcaseCards: ShopJumiaShowcaseCard[];
  jumiaCategories: ShopJumiaCategoryHighlight[];
  featuredHeadline: string;
  featuredSubtext: string;
  pickupPromoTitle: string;
  pickupPromoDescription: string;
}

export interface ShopAboutSection {
  title: string;
  subtitle: string;
  missionTitle: string;
  missionDescription: string;
  visionTitle: string;
  visionDescription: string;
  storyText: string;
  stats: { label: string; value: string }[];
}

export interface ShopContactSection {
  phonePrimary: string;
  phoneSecondary: string;
  whatsappNumber: string;
  email: string;
  address: string;
  operatingHours: string;
  supportNote: string;
}

export interface ShopHelpCenterFaq {
  id: string;
  category: 'buyers' | 'delivery';
  question: string;
  answer: string;
}

export interface ShopHelpCenterSection {
  title: string;
  subtitle: string;
  faqs: ShopHelpCenterFaq[];
  whatsappHelpMessage: string;
}

export interface ShopSiteContent {
  home: ShopHomePageContent;
  about: ShopAboutSection;
  contact: ShopContactSection;
  help: ShopHelpCenterSection;
  lastUpdated?: string;
}


