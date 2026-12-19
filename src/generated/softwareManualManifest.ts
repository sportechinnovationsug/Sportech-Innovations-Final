/* eslint-disable */
// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.
// Automatically updated by scripts/generate-manual.mjs and the Vite build/dev watcher
// whenever application pages, components, admin tabs, utilities, or Firestore schemas change.

export interface DetectedPageEntry {
  name: string;
  file: string;
  summary: string;
}

export interface DetectedComponentEntry {
  name: string;
  group: string;
  file: string;
  summary: string;
}

export interface DetectedAdminTabEntry {
  id: string;
  label: string;
  audience: string;
  summary: string;
}

export interface DetectedCollectionEntry {
  path: string;
  entity: string;
  description: string;
}

export interface DetectedChangeEntry {
  date: string;
  fingerprint: string;
  summary: string;
  addedItems: string[];
  removedItems: string[];
}

export interface SoftwareManualManifest {
  appName: string;
  appDescription: string;
  fingerprint: string;
  lastSyncedAt: string;
  pages: DetectedPageEntry[];
  components: DetectedComponentEntry[];
  adminTabs: DetectedAdminTabEntry[];
  collections: DetectedCollectionEntry[];
  ruleMatches: string[];
  utilCount: number;
  serviceCount: number;
  detectedChanges: DetectedChangeEntry[];
}

export const SOFTWARE_MANUAL_MANIFEST: SoftwareManualManifest = {
  "appName": "Sportech Education",
  "appDescription": "Empowering athletes, coaches, and digital innovators across Uganda and East Africa through Sportech Code Academy, Athlete Education, and Coach Education.",
  "fingerprint": "4e0eb092da4e",
  "lastSyncedAt": "2026-12-19T15:13:51.102Z",
  "pages": [
    {
      "name": "AboutUsPage",
      "file": "src/pages/AboutUsPage.tsx",
      "summary": "Institutional overview, mission, East Africa regional impact, and academy leadership context."
    },
    {
      "name": "AdminPage",
      "file": "src/pages/AdminPage.tsx",
      "summary": "Role-scoped Governance & Educator Console: Administrators manage approvals, courses/units, categories/subcategories, sports, educators, branding, logos, enquiries, enrolments, and live documentation; Educators manage staged materials, staged grading, directed student concerns, and course suggestions."
    },
    {
      "name": "AthleteEducationPage",
      "file": "src/pages/AthleteEducationPage.tsx",
      "summary": "Dedicated portal for Sportech Athlete Academy covering dual-career pathways, financial literacy, media readiness, and anti-doping education."
    },
    {
      "name": "CoachEducationPage",
      "file": "src/pages/CoachEducationPage.tsx",
      "summary": "Dedicated portal for Sportech Coaches Academy spanning sports disciplines, tactical periodisation, and safeguarding."
    },
    {
      "name": "CodeAcademyPage",
      "file": "src/pages/CodeAcademyPage.tsx",
      "summary": "Dedicated portal for Sportech Code Academy showcasing software engineering, sports analytics, AI, and digital skills courses."
    },
    {
      "name": "ContactUsPage",
      "file": "src/pages/ContactUsPage.tsx",
      "summary": "Public enquiry and institutional partnership contact page connected to Firestore."
    },
    {
      "name": "CourseDetailPage",
      "file": "src/pages/CourseDetailPage.tsx",
      "summary": "Individual course view displaying Year & Semester grouped syllabus units, prerequisites, enrolment actions, 30-day free trial status, and approved unit materials."
    },
    {
      "name": "CoursesCataloguePage",
      "file": "src/pages/CoursesCataloguePage.tsx",
      "summary": "Searchable and filterable course directory supporting vertical Category & Subcategory dropdowns, Academic Year/Semester context, Sport discipline filters, and enrolment navigation."
    },
    {
      "name": "HomePage",
      "file": "src/pages/HomePage.tsx",
      "summary": "Unified gateway landing page featuring dynamic academy welcome hero, in-page sign-in, continuously sliding course carousels, Partner & Benchmark Organization Logos marquee, and Our Sports Offer logo marquee."
    },
    {
      "name": "LearnerDashboardPage",
      "file": "src/pages/LearnerDashboardPage.tsx",
      "summary": "Student workspace for enrolled courses, sequential unit unlocking, study progress tracking, assessment submissions, approved gradebook analytics, certificates, and instructor Q&A threads."
    },
    {
      "name": "RefereesAcademyPage",
      "file": "src/pages/RefereesAcademyPage.tsx",
      "summary": "Dedicated portal for Sportech Referees Academy covering Laws of the Game, VAR protocols, fitness, and match officiating."
    },
    {
      "name": "SportechInnovationsPage",
      "file": "src/pages/SportechInnovationsPage.tsx",
      "summary": "Sportech Innovations Page page module detected in workspace."
    },
    {
      "name": "SportechShopPage",
      "file": "src/pages/SportechShopPage.tsx",
      "summary": "Sportech Shop Page page module detected in workspace."
    },
    {
      "name": "SportechTalksPage",
      "file": "src/pages/SportechTalksPage.tsx",
      "summary": "Sportech Talks Page page module detected in workspace."
    },
    {
      "name": "WelcomeGatewayPage",
      "file": "src/pages/WelcomeGatewayPage.tsx",
      "summary": "Multi-academy welcome gateway selector for switching across Sportech Code Academy, Athlete Academy, Coaches Academy, and Referees Academy."
    }
  ],
  "components": [
    {
      "name": "AccountSettingsModal",
      "group": "core",
      "file": "src/components/AccountSettingsModal.tsx",
      "summary": "User profile settings modal for editing account display details, bio, and preferences."
    },
    {
      "name": "AuthModal",
      "group": "core",
      "file": "src/components/AuthModal.tsx",
      "summary": "Unified email/password and profile sign-in/sign-up modal with Educator/Admin and Learner account handling."
    },
    {
      "name": "ConfirmDialogModal",
      "group": "core",
      "file": "src/components/ConfirmDialogModal.tsx",
      "summary": "Confirm Dialog Modal (core) interactive UI component."
    },
    {
      "name": "DocumentationModal",
      "group": "core",
      "file": "src/components/DocumentationModal.tsx",
      "summary": "Quick-reference platform guide modal accessible from the top navigation bar and footer."
    },
    {
      "name": "DraggableZoomableLogoFrame",
      "group": "core",
      "file": "src/components/DraggableZoomableLogoFrame.tsx",
      "summary": "Draggable Zoomable Logo Frame (core) interactive UI component."
    },
    {
      "name": "EnquiryModal",
      "group": "core",
      "file": "src/components/EnquiryModal.tsx",
      "summary": "Enquiry Modal (core) interactive UI component."
    },
    {
      "name": "ErrorBoundary",
      "group": "core",
      "file": "src/components/ErrorBoundary.tsx",
      "summary": "Error Boundary (core) interactive UI component."
    },
    {
      "name": "Footer",
      "group": "core",
      "file": "src/components/Footer.tsx",
      "summary": "Footer (core) interactive UI component."
    },
    {
      "name": "Navbar",
      "group": "core",
      "file": "src/components/Navbar.tsx",
      "summary": "Navbar (core) interactive UI component."
    },
    {
      "name": "PartnerLogosMarquee",
      "group": "core",
      "file": "src/components/PartnerLogosMarquee.tsx",
      "summary": "Continuous right-to-left seamless logo marquee with uniform icon sizing, pause-on-hover/focus, and tooltip labels."
    },
    {
      "name": "PasswordRecoveryModal",
      "group": "core",
      "file": "src/components/PasswordRecoveryModal.tsx",
      "summary": "Password Recovery Modal (core) interactive UI component."
    },
    {
      "name": "PopupMessageNotice",
      "group": "core",
      "file": "src/components/PopupMessageNotice.tsx",
      "summary": "Popup Message Notice (core) interactive UI component."
    },
    {
      "name": "RuntimeFeedbackModal",
      "group": "core",
      "file": "src/components/RuntimeFeedbackModal.tsx",
      "summary": "Runtime Feedback Modal (core) interactive UI component."
    },
    {
      "name": "ScheduleModal",
      "group": "core",
      "file": "src/components/ScheduleModal.tsx",
      "summary": "Schedule Modal (core) interactive UI component."
    },
    {
      "name": "SocialLinks",
      "group": "core",
      "file": "src/components/SocialLinks.tsx",
      "summary": "Social Links (core) interactive UI component."
    },
    {
      "name": "SportIcon",
      "group": "core",
      "file": "src/components/SportIcon.tsx",
      "summary": "Sport Icon (core) interactive UI component."
    },
    {
      "name": "SportechInnovationsLogo",
      "group": "core",
      "file": "src/components/SportechInnovationsLogo.tsx",
      "summary": "Sportech Innovations Logo (core) interactive UI component."
    },
    {
      "name": "SportechLogo",
      "group": "core",
      "file": "src/components/SportechLogo.tsx",
      "summary": "Sportech Logo (core) interactive UI component."
    },
    {
      "name": "SportechPodcastLogo",
      "group": "core",
      "file": "src/components/SportechPodcastLogo.tsx",
      "summary": "Sportech Podcast Logo (core) interactive UI component."
    },
    {
      "name": "SportechShopLogo",
      "group": "core",
      "file": "src/components/SportechShopLogo.tsx",
      "summary": "Sportech Shop Logo (core) interactive UI component."
    },
    {
      "name": "SportsVisualSlider",
      "group": "core",
      "file": "src/components/SportsVisualSlider.tsx",
      "summary": "Visual sports showcase slider linked to coach curricula."
    },
    {
      "name": "TopNavbar",
      "group": "core",
      "file": "src/components/TopNavbar.tsx",
      "summary": "Primary top navigation bar with live course search, academy context, account menu, schedule, and quick documentation access."
    },
    {
      "name": "AdminAccountsTab",
      "group": "admin",
      "file": "src/components/admin/AdminAccountsTab.tsx",
      "summary": "Admin Accounts Tab (admin) interactive UI component."
    },
    {
      "name": "AdminApprovalsTab",
      "group": "admin",
      "file": "src/components/admin/AdminApprovalsTab.tsx",
      "summary": "Administrator Approval Gate reviewing staged Educator learning materials, learner grades, student-concern replies, and course suggestions before they take effect."
    },
    {
      "name": "AdminDocumentationTab",
      "group": "admin",
      "file": "src/components/admin/AdminDocumentationTab.tsx",
      "summary": "Administrator documentation workspace rendering the auto-updated software user guide, live catalog inventory, changelog, Markdown source, and downloadable PDF manual."
    },
    {
      "name": "CategoriesAdminTab",
      "group": "admin",
      "file": "src/components/admin/CategoriesAdminTab.tsx",
      "summary": "Categories Admin Tab (admin) interactive UI component."
    },
    {
      "name": "CertificateRegistryAdminTab",
      "group": "admin",
      "file": "src/components/admin/CertificateRegistryAdminTab.tsx",
      "summary": "Certificate Registry Admin Tab (admin) interactive UI component."
    },
    {
      "name": "CompanyAdminTab",
      "group": "admin",
      "file": "src/components/admin/CompanyAdminTab.tsx",
      "summary": "Company Admin Tab (admin) interactive UI component."
    },
    {
      "name": "CourseInteractionsTab",
      "group": "admin",
      "file": "src/components/admin/CourseInteractionsTab.tsx",
      "summary": "Student-Instructor Q&A, enquiry, and topic praise console; strictly scoped to directed messages for Educators and full oversight for Administrators."
    },
    {
      "name": "CoursePricingForexField",
      "group": "admin",
      "file": "src/components/admin/CoursePricingForexField.tsx",
      "summary": "Administrator Course Tuition Pricing & Live FOREX USD Conversion counter starting with a Free Course option and syncing Ugandan Shillings (UGX) with live USD exchange rates."
    },
    {
      "name": "CourseUnitContentModal",
      "group": "admin",
      "file": "src/components/admin/CourseUnitContentModal.tsx",
      "summary": "8-tab Course Unit Rich Content Builder (overview text, topics, videos, PDFs/resources, recommended books, web links, exercises, and interactive MCQ quizzes) with Year & Semester assignment."
    },
    {
      "name": "ErrorReportsTab",
      "group": "admin",
      "file": "src/components/admin/ErrorReportsTab.tsx",
      "summary": "Administrator Runtime Error Reports & Developer Queue providing automatic error/warning registration, technical diagnosis, fix guidance, Mark-as-Done workflow, and full CRUD."
    },
    {
      "name": "InnovationsAdminTab",
      "group": "admin",
      "file": "src/components/admin/InnovationsAdminTab.tsx",
      "summary": "Innovations Admin Tab (admin) interactive UI component."
    },
    {
      "name": "InnovationsLogoCrudSection",
      "group": "admin",
      "file": "src/components/admin/InnovationsLogoCrudSection.tsx",
      "summary": "Innovations Logo Crud Section (admin) interactive UI component."
    },
    {
      "name": "LearnerProgressReportingTab",
      "group": "admin",
      "file": "src/components/admin/LearnerProgressReportingTab.tsx",
      "summary": "Learner Progress Reporting Tab (admin) interactive UI component."
    },
    {
      "name": "LiveLecturesTab",
      "group": "admin",
      "file": "src/components/admin/LiveLecturesTab.tsx",
      "summary": "Live Lectures Tab (admin) interactive UI component."
    },
    {
      "name": "LogosSlogansAdminTab",
      "group": "admin",
      "file": "src/components/admin/LogosSlogansAdminTab.tsx",
      "summary": "Administrator brand manager for customizing academy titles, taglines, slogans, and logo presets across all portals."
    },
    {
      "name": "NewsAdminTab",
      "group": "admin",
      "file": "src/components/admin/NewsAdminTab.tsx",
      "summary": "News Admin Tab (admin) interactive UI component."
    },
    {
      "name": "PartnerLogosAdminTab",
      "group": "admin",
      "file": "src/components/admin/PartnerLogosAdminTab.tsx",
      "summary": "CRUD manager for Partner & Benchmark Organization logos displayed with uniform sizing and hover tooltips on the homepage marquee."
    },
    {
      "name": "PlatformServiceAdminTab",
      "group": "admin",
      "file": "src/components/admin/PlatformServiceAdminTab.tsx",
      "summary": "Platform Service Admin Tab (admin) interactive UI component."
    },
    {
      "name": "PodcastAdminTab",
      "group": "admin",
      "file": "src/components/admin/PodcastAdminTab.tsx",
      "summary": "Podcast Admin Tab (admin) interactive UI component."
    },
    {
      "name": "PodcastLogoCrudSection",
      "group": "admin",
      "file": "src/components/admin/PodcastLogoCrudSection.tsx",
      "summary": "Podcast Logo Crud Section (admin) interactive UI component."
    },
    {
      "name": "PodcastTeamSection",
      "group": "admin",
      "file": "src/components/admin/PodcastTeamSection.tsx",
      "summary": "Podcast Team Section (admin) interactive UI component."
    },
    {
      "name": "SendAdminCredentialsModal",
      "group": "admin",
      "file": "src/components/admin/SendAdminCredentialsModal.tsx",
      "summary": "Send Admin Credentials Modal (admin) interactive UI component."
    },
    {
      "name": "SendEducatorCredentialsModal",
      "group": "admin",
      "file": "src/components/admin/SendEducatorCredentialsModal.tsx",
      "summary": "In-app Administrator credentials dispatch modal to send official Firebase login emails or compose pre-filled credential invites to Educators with delivery tracking."
    },
    {
      "name": "ServiceCarouselsAdminTab",
      "group": "admin",
      "file": "src/components/admin/ServiceCarouselsAdminTab.tsx",
      "summary": "Service Carousels Admin Tab (admin) interactive UI component."
    },
    {
      "name": "SitePagesEditorTab",
      "group": "admin",
      "file": "src/components/admin/SitePagesEditorTab.tsx",
      "summary": "Site Pages Editor Tab (admin) interactive UI component."
    },
    {
      "name": "SportLogosAdminTab",
      "group": "admin",
      "file": "src/components/admin/SportLogosAdminTab.tsx",
      "summary": "CRUD manager for Our Sports Offer discipline logos displayed on the homepage marquee."
    },
    {
      "name": "SportechTalksAdminTab",
      "group": "admin",
      "file": "src/components/admin/SportechTalksAdminTab.tsx",
      "summary": "Sportech Talks Admin Tab (admin) interactive UI component."
    },
    {
      "name": "TalkShowcaseAdminSection",
      "group": "admin",
      "file": "src/components/admin/TalkShowcaseAdminSection.tsx",
      "summary": "Talk Showcase Admin Section (admin) interactive UI component."
    },
    {
      "name": "CourseAdvertisementBillboard",
      "group": "ads",
      "file": "src/components/ads/CourseAdvertisementBillboard.tsx",
      "summary": "Course Advertisement Billboard (ads) interactive UI component."
    },
    {
      "name": "EmptyState",
      "group": "common",
      "file": "src/components/common/EmptyState.tsx",
      "summary": "Empty State (common) interactive UI component."
    },
    {
      "name": "FooterPrimitives",
      "group": "common",
      "file": "src/components/common/FooterPrimitives.tsx",
      "summary": "Footer Primitives (common) interactive UI component."
    },
    {
      "name": "PageHeroBanner",
      "group": "common",
      "file": "src/components/common/PageHeroBanner.tsx",
      "summary": "Page Hero Banner (common) interactive UI component."
    },
    {
      "name": "ShareButton",
      "group": "common",
      "file": "src/components/common/ShareButton.tsx",
      "summary": "Share Button (common) interactive UI component."
    },
    {
      "name": "ShareContentModal",
      "group": "common",
      "file": "src/components/common/ShareContentModal.tsx",
      "summary": "Share Content Modal (common) interactive UI component."
    },
    {
      "name": "cardStyles",
      "group": "common",
      "file": "src/components/common/cardStyles.ts",
      "summary": "card Styles (common) interactive UI component."
    },
    {
      "name": "formStyles",
      "group": "common",
      "file": "src/components/common/formStyles.ts",
      "summary": "form Styles (common) interactive UI component."
    },
    {
      "name": "topBarStyles",
      "group": "common",
      "file": "src/components/common/topBarStyles.ts",
      "summary": "top Bar Styles (common) interactive UI component."
    },
    {
      "name": "AcademyCourseCard",
      "group": "courses",
      "file": "src/components/courses/AcademyCourseCard.tsx",
      "summary": "Academy Course Card (courses) interactive UI component."
    },
    {
      "name": "CourseCategoriesCarousel",
      "group": "courses",
      "file": "src/components/courses/CourseCategoriesCarousel.tsx",
      "summary": "Course Categories Carousel (courses) interactive UI component."
    },
    {
      "name": "CourseHorizontalCarousel",
      "group": "courses",
      "file": "src/components/courses/CourseHorizontalCarousel.tsx",
      "summary": "Continuous right-to-left seamless course slider on the landing page with pause-on-hover/focus and direct course navigation."
    },
    {
      "name": "AssessmentHandInModal",
      "group": "education",
      "file": "src/components/education/AssessmentHandInModal.tsx",
      "summary": "Interactive assignment/test submission and auto-graded quiz modal supporting file upload, external links, and text deliverables."
    },
    {
      "name": "CertificateAwardModal",
      "group": "education",
      "file": "src/components/education/CertificateAwardModal.tsx",
      "summary": "Certificate Award Modal (education) interactive UI component."
    },
    {
      "name": "CertificateAwardView",
      "group": "education",
      "file": "src/components/education/CertificateAwardView.tsx",
      "summary": "Certificate Award View (education) interactive UI component."
    },
    {
      "name": "CertificateVerificationPage",
      "group": "education",
      "file": "src/components/education/CertificateVerificationPage.tsx",
      "summary": "Certificate Verification Page (education) interactive UI component."
    },
    {
      "name": "CourseUnitOrderModal",
      "group": "education",
      "file": "src/components/education/CourseUnitOrderModal.tsx",
      "summary": "Course Unit Order Modal (education) interactive UI component."
    },
    {
      "name": "CurriculumQualitySpecEditor",
      "group": "education",
      "file": "src/components/education/CurriculumQualitySpecEditor.tsx",
      "summary": "Curriculum Quality Spec Editor (education) interactive UI component."
    },
    {
      "name": "EducatorLectureQualityNotice",
      "group": "education",
      "file": "src/components/education/EducatorLectureQualityNotice.tsx",
      "summary": "Educator Lecture Quality Notice (education) interactive UI component."
    },
    {
      "name": "InAppMediaViewerModal",
      "group": "education",
      "file": "src/components/education/InAppMediaViewerModal.tsx",
      "summary": "In-app viewer for videos, audio, and documents featuring synchronized video/audio countdown timers, anti-skip watch verification, and direct instructor feedback."
    },
    {
      "name": "OnlineEducationHelpModal",
      "group": "education",
      "file": "src/components/education/OnlineEducationHelpModal.tsx",
      "summary": "Interactive help desk guide for navigating courses, assessments, and study tools."
    },
    {
      "name": "StudentInstructorFeedbackPanel",
      "group": "education",
      "file": "src/components/education/StudentInstructorFeedbackPanel.tsx",
      "summary": "Student feedback modal and unit Q&A panel for sending topic praise (thumbs up) or questions to the specific unit/material instructor."
    },
    {
      "name": "StudyMaterialModal",
      "group": "education",
      "file": "src/components/education/StudyMaterialModal.tsx",
      "summary": "Focused study reader with scroll/time pacing verification and completion tracking."
    },
    {
      "name": "TranscriptDocumentView",
      "group": "education",
      "file": "src/components/education/TranscriptDocumentView.tsx",
      "summary": "Transcript Document View (education) interactive UI component."
    },
    {
      "name": "TranscriptModal",
      "group": "education",
      "file": "src/components/education/TranscriptModal.tsx",
      "summary": "Transcript Modal (education) interactive UI component."
    },
    {
      "name": "UnitRichContentViewer",
      "group": "education",
      "file": "src/components/education/UnitRichContentViewer.tsx",
      "summary": "Learner unit classroom supporting 8 content tabs, sequential pacing, assessment hand-ins, and direct instructor Q&A/praise actions."
    },
    {
      "name": "CourseSuggestionsTab",
      "group": "educator",
      "file": "src/components/educator/CourseSuggestionsTab.tsx",
      "summary": "Educator-to-Admin proposal workflow for suggesting additions, corrections, or improvements to Admin-uploaded courses, units, and materials."
    },
    {
      "name": "EducatorCoursesWorkspaceTab",
      "group": "educator",
      "file": "src/components/educator/EducatorCoursesWorkspaceTab.tsx",
      "summary": "Educator Courses Workspace Tab (educator) interactive UI component."
    },
    {
      "name": "EducatorSectionNav",
      "group": "educator",
      "file": "src/components/educator/EducatorSectionNav.tsx",
      "summary": "Educator Section Nav (educator) interactive UI component."
    },
    {
      "name": "GradingConsoleTab",
      "group": "educator",
      "file": "src/components/educator/GradingConsoleTab.tsx",
      "summary": "Assessment grading queue for evaluating student uploads, links, text responses, and quizzes with Administrator approval staging for Educators."
    },
    {
      "name": "GradingModal",
      "group": "educator",
      "file": "src/components/educator/GradingModal.tsx",
      "summary": "Detailed rubric grading modal with score, automatic percentage/letter grade calculation, revision requests, and feedback."
    },
    {
      "name": "LearningMaterialModal",
      "group": "educator",
      "file": "src/components/educator/LearningMaterialModal.tsx",
      "summary": "Rich material editor for study notes, videos, audios, documents, tactical diagrams, assignments, tests, projects, and interactive quizzes (auto-staged for Educators)."
    },
    {
      "name": "LearningMaterialsTab",
      "group": "educator",
      "file": "src/components/educator/LearningMaterialsTab.tsx",
      "summary": "Learning materials list and status tracker showing approval badges (Approved, Pending Admin Approval, Rejected) and review notes."
    },
    {
      "name": "CompanyPortalView",
      "group": "innovations",
      "file": "src/components/innovations/CompanyPortalView.tsx",
      "summary": "Company Portal View (innovations) interactive UI component."
    },
    {
      "name": "JoinOurTeamPortalView",
      "group": "innovations",
      "file": "src/components/innovations/JoinOurTeamPortalView.tsx",
      "summary": "Join Our Team Portal View (innovations) interactive UI component."
    },
    {
      "name": "MembershipPortalView",
      "group": "innovations",
      "file": "src/components/innovations/MembershipPortalView.tsx",
      "summary": "Membership Portal View (innovations) interactive UI component."
    },
    {
      "name": "NewsPortalView",
      "group": "innovations",
      "file": "src/components/innovations/NewsPortalView.tsx",
      "summary": "News Portal View (innovations) interactive UI component."
    },
    {
      "name": "ServiceHighlightCarousel",
      "group": "innovations",
      "file": "src/components/innovations/ServiceHighlightCarousel.tsx",
      "summary": "Service Highlight Carousel (innovations) interactive UI component."
    },
    {
      "name": "VisualCarousel",
      "group": "innovations",
      "file": "src/components/innovations/VisualCarousel.tsx",
      "summary": "Visual Carousel (innovations) interactive UI component."
    },
    {
      "name": "LiveLectureClassroomModal",
      "group": "live",
      "file": "src/components/live/LiveLectureClassroomModal.tsx",
      "summary": "Live Lecture Classroom Modal (live) interactive UI component."
    },
    {
      "name": "AppAccessGateModal",
      "group": "modals",
      "file": "src/components/modals/AppAccessGateModal.tsx",
      "summary": "Academy access gateway prompt for signing in or registering before entering gated academy courses."
    },
    {
      "name": "BrandEditorModal",
      "group": "modals",
      "file": "src/components/modals/BrandEditorModal.tsx",
      "summary": "Quick modal editor for platform branding, custom academy names, and slogans."
    },
    {
      "name": "LegalPolicyModal",
      "group": "modals",
      "file": "src/components/modals/LegalPolicyModal.tsx",
      "summary": "Legal Policy Modal (modals) interactive UI component."
    },
    {
      "name": "PlatformChooserModal",
      "group": "modals",
      "file": "src/components/modals/PlatformChooserModal.tsx",
      "summary": "Platform Chooser Modal (modals) interactive UI component."
    },
    {
      "name": "LearnerProgressReportSection",
      "group": "progress",
      "file": "src/components/progress/LearnerProgressReportSection.tsx",
      "summary": "Learner Progress Report Section (progress) interactive UI component."
    },
    {
      "name": "ShopAboutUsView",
      "group": "shop",
      "file": "src/components/shop/ShopAboutUsView.tsx",
      "summary": "Shop About Us View (shop) interactive UI component."
    },
    {
      "name": "ShopAdminWorkspace",
      "group": "shop",
      "file": "src/components/shop/ShopAdminWorkspace.tsx",
      "summary": "Shop Admin Workspace (shop) interactive UI component."
    },
    {
      "name": "ShopAdvertsAndBannerCMS",
      "group": "shop",
      "file": "src/components/shop/ShopAdvertsAndBannerCMS.tsx",
      "summary": "Shop Adverts And Banner CMS (shop) interactive UI component."
    },
    {
      "name": "ShopAthleteDashboard",
      "group": "shop",
      "file": "src/components/shop/ShopAthleteDashboard.tsx",
      "summary": "Shop Athlete Dashboard (shop) interactive UI component."
    },
    {
      "name": "ShopCartDrawer",
      "group": "shop",
      "file": "src/components/shop/ShopCartDrawer.tsx",
      "summary": "Shop Cart Drawer (shop) interactive UI component."
    },
    {
      "name": "ShopCheckoutModal",
      "group": "shop",
      "file": "src/components/shop/ShopCheckoutModal.tsx",
      "summary": "Shop Checkout Modal (shop) interactive UI component."
    },
    {
      "name": "ShopContactUsView",
      "group": "shop",
      "file": "src/components/shop/ShopContactUsView.tsx",
      "summary": "Shop Contact Us View (shop) interactive UI component."
    },
    {
      "name": "ShopDealsSection",
      "group": "shop",
      "file": "src/components/shop/ShopDealsSection.tsx",
      "summary": "Shop Deals Section (shop) interactive UI component."
    },
    {
      "name": "ShopDisciplineExplorer",
      "group": "shop",
      "file": "src/components/shop/ShopDisciplineExplorer.tsx",
      "summary": "Shop Discipline Explorer (shop) interactive UI component."
    },
    {
      "name": "ShopFooter",
      "group": "shop",
      "file": "src/components/shop/ShopFooter.tsx",
      "summary": "Shop Footer (shop) interactive UI component."
    },
    {
      "name": "ShopHelpCenterCMS",
      "group": "shop",
      "file": "src/components/shop/ShopHelpCenterCMS.tsx",
      "summary": "Shop Help Center CMS (shop) interactive UI component."
    },
    {
      "name": "ShopHelpCenterView",
      "group": "shop",
      "file": "src/components/shop/ShopHelpCenterView.tsx",
      "summary": "Shop Help Center View (shop) interactive UI component."
    },
    {
      "name": "ShopHeroSlider",
      "group": "shop",
      "file": "src/components/shop/ShopHeroSlider.tsx",
      "summary": "Shop Hero Slider (shop) interactive UI component."
    },
    {
      "name": "ShopHomeLandingView",
      "group": "shop",
      "file": "src/components/shop/ShopHomeLandingView.tsx",
      "summary": "Shop Home Landing View (shop) interactive UI component."
    },
    {
      "name": "ShopHomePageCMS",
      "group": "shop",
      "file": "src/components/shop/ShopHomePageCMS.tsx",
      "summary": "Shop Home Page CMS (shop) interactive UI component."
    },
    {
      "name": "ShopOrderConfirmationModal",
      "group": "shop",
      "file": "src/components/shop/ShopOrderConfirmationModal.tsx",
      "summary": "Shop Order Confirmation Modal (shop) interactive UI component."
    },
    {
      "name": "ShopOrderScheduleView",
      "group": "shop",
      "file": "src/components/shop/ShopOrderScheduleView.tsx",
      "summary": "Shop Order Schedule View (shop) interactive UI component."
    },
    {
      "name": "ShopPickupLocationsManager",
      "group": "shop",
      "file": "src/components/shop/ShopPickupLocationsManager.tsx",
      "summary": "Shop Pickup Locations Manager (shop) interactive UI component."
    },
    {
      "name": "ShopProductCard",
      "group": "shop",
      "file": "src/components/shop/ShopProductCard.tsx",
      "summary": "Shop Product Card (shop) interactive UI component."
    },
    {
      "name": "ShopProductDetailModal",
      "group": "shop",
      "file": "src/components/shop/ShopProductDetailModal.tsx",
      "summary": "Shop Product Detail Modal (shop) interactive UI component."
    },
    {
      "name": "ShopProductImageManager",
      "group": "shop",
      "file": "src/components/shop/ShopProductImageManager.tsx",
      "summary": "Shop Product Image Manager (shop) interactive UI component."
    },
    {
      "name": "ShopSportIcon",
      "group": "shop",
      "file": "src/components/shop/ShopSportIcon.tsx",
      "summary": "Shop Sport Icon (shop) interactive UI component."
    },
    {
      "name": "ShopTopBanner",
      "group": "shop",
      "file": "src/components/shop/ShopTopBanner.tsx",
      "summary": "Shop Top Banner (shop) interactive UI component."
    },
    {
      "name": "ShopTopHeader",
      "group": "shop",
      "file": "src/components/shop/ShopTopHeader.tsx",
      "summary": "Shop Top Header (shop) interactive UI component."
    },
    {
      "name": "PodcastAudioPlayer",
      "group": "talks",
      "file": "src/components/talks/PodcastAudioPlayer.tsx",
      "summary": "Podcast Audio Player (talks) interactive UI component."
    },
    {
      "name": "PodcastMemberStudio",
      "group": "talks",
      "file": "src/components/talks/PodcastMemberStudio.tsx",
      "summary": "Podcast Member Studio (talks) interactive UI component."
    },
    {
      "name": "PodcastReviewQueue",
      "group": "talks",
      "file": "src/components/talks/PodcastReviewQueue.tsx",
      "summary": "Podcast Review Queue (talks) interactive UI component."
    },
    {
      "name": "PodcastTeamGate",
      "group": "talks",
      "file": "src/components/talks/PodcastTeamGate.tsx",
      "summary": "Podcast Team Gate (talks) interactive UI component."
    },
    {
      "name": "PodcastTopicProposalsSection",
      "group": "talks",
      "file": "src/components/talks/PodcastTopicProposalsSection.tsx",
      "summary": "Podcast Topic Proposals Section (talks) interactive UI component."
    },
    {
      "name": "SportechTalkPlayerModal",
      "group": "talks",
      "file": "src/components/talks/SportechTalkPlayerModal.tsx",
      "summary": "Sportech Talk Player Modal (talks) interactive UI component."
    },
    {
      "name": "SportechTalksSection",
      "group": "talks",
      "file": "src/components/talks/SportechTalksSection.tsx",
      "summary": "Sportech Talks Section (talks) interactive UI component."
    },
    {
      "name": "TalkShowcaseLightboxModal",
      "group": "talks",
      "file": "src/components/talks/TalkShowcaseLightboxModal.tsx",
      "summary": "Talk Showcase Lightbox Modal (talks) interactive UI component."
    },
    {
      "name": "TalkShowcaseOverlayEditorModal",
      "group": "talks",
      "file": "src/components/talks/TalkShowcaseOverlayEditorModal.tsx",
      "summary": "Talk Showcase Overlay Editor Modal (talks) interactive UI component."
    }
  ],
  "adminTabs": [
    {
      "id": "approvals",
      "label": "Approval Queue",
      "audience": "Administrator Only",
      "summary": "Approve or reject Educator-staged learning materials, grades, concern replies, and course suggestions."
    },
    {
      "id": "admin-accounts",
      "label": "Admin Accounts",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"admin-accounts\"."
    },
    {
      "id": "educator-courses",
      "label": "Educator Courses",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"educator-courses\"."
    },
    {
      "id": "materials",
      "label": "Learning Materials",
      "audience": "Admin & Educator",
      "summary": "Create and manage documents, videos, audios, assignments, quizzes, and projects (Educators submit for Admin approval)."
    },
    {
      "id": "grading",
      "label": "Grading Console",
      "audience": "Admin & Educator",
      "summary": "Evaluate learner submissions with scores, letter grades, and feedback (Educator grades require Admin approval)."
    },
    {
      "id": "courses",
      "label": "Courses & Units",
      "audience": "Administrator Only",
      "summary": "Full CRUD for courses, major categories & subcategories, academic years & semesters, and 8-part syllabus units."
    },
    {
      "id": "categories",
      "label": "Categories",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"categories\"."
    },
    {
      "id": "sports",
      "label": "Sports Methodology",
      "audience": "Administrator Only",
      "summary": "Manage sports disciplines, coaching topics, and competencies."
    },
    {
      "id": "educators",
      "label": "Educator Accounts",
      "audience": "Administrator Only",
      "summary": "Provision, send login credentials via app, assign academy scopes, and revoke Educator accounts."
    },
    {
      "id": "password-security",
      "label": "Password Security",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"password-security\"."
    },
    {
      "id": "logos-slogans",
      "label": "Logos & Slogans",
      "audience": "Administrator Only",
      "summary": "Customize portal titles, taglines, slogans, and logo presets."
    },
    {
      "id": "partner-logos",
      "label": "Partner Logos",
      "audience": "Administrator Only",
      "summary": "CRUD operations for Partner & Benchmark Organization logos displayed on the homepage."
    },
    {
      "id": "sport-logos",
      "label": "Our Sports Offer Logos",
      "audience": "Administrator Only",
      "summary": "CRUD operations for sport discipline logos displayed under Our Sports Offer."
    },
    {
      "id": "service-carousels",
      "label": "Service Carousels",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"service-carousels\"."
    },
    {
      "id": "page-editor",
      "label": "Page Editor",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"page-editor\"."
    },
    {
      "id": "innovations-cms",
      "label": "Innovations Cms",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"innovations-cms\"."
    },
    {
      "id": "company-cms",
      "label": "Company Cms",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"company-cms\"."
    },
    {
      "id": "news-cms",
      "label": "News Cms",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"news-cms\"."
    },
    {
      "id": "podcast-cms",
      "label": "Podcast Cms",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"podcast-cms\"."
    },
    {
      "id": "shop-admin",
      "label": "Shop Admin",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"shop-admin\"."
    },
    {
      "id": "platform-service-admin",
      "label": "Platform Service Admin",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"platform-service-admin\"."
    },
    {
      "id": "enquiries",
      "label": "Enquiries & Applications",
      "audience": "Administrator Only",
      "summary": "Inspect, update status, and respond to public admissions and partnership enquiries."
    },
    {
      "id": "interactions",
      "label": "Student Concerns & Praise",
      "audience": "Admin (All) / Educator (Directed Only)",
      "summary": "View and respond to student questions, enquiries, and thumbs-up praise. Educators see only items addressed to them."
    },
    {
      "id": "suggestions",
      "label": "Course Suggestions",
      "audience": "Educator & Administrator",
      "summary": "Educators submit additions, corrections, or suggestions on Admin courses/units/materials; Admins review and apply them."
    },
    {
      "id": "enrolments",
      "label": "Enrolments Audit",
      "audience": "Administrator Only",
      "summary": "Audit all learner course enrolments across academies."
    },
    {
      "id": "certificates",
      "label": "Certificates",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"certificates\"."
    },
    {
      "id": "progress-reports",
      "label": "Progress Reports",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"progress-reports\"."
    },
    {
      "id": "live-lectures",
      "label": "Live Lectures",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"live-lectures\"."
    },
    {
      "id": "sportech-talks",
      "label": "Sportech Talks",
      "audience": "Admin Console Module",
      "summary": "Detected Admin Console tab \"sportech-talks\"."
    },
    {
      "id": "error-reports",
      "label": "Runtime Error Reports",
      "audience": "Administrator Only",
      "summary": "Inspect automatically captured runtime errors, warnings, and exceptions with technical cause & fix steps, mark resolved items Done, copy packets for developers, and perform full CRUD."
    },
    {
      "id": "documentation",
      "label": "Documentation & User Guide",
      "audience": "Administrator Only",
      "summary": "Auto-synced full software user guide, live platform inventory, changelog, Markdown preview, and downloadable PDF."
    },
    {
      "id": "overview",
      "label": "Overview & Sync",
      "audience": "Administrator Only",
      "summary": "Database health overview and Firestore seed synchronization controls."
    }
  ],
  "collections": [
    {
      "path": "/users/{userId}",
      "entity": "User",
      "description": "Private profile document for each registered user"
    },
    {
      "path": "/educator_usernames/{username}",
      "entity": "EducatorUsername",
      "description": "Targeted username lookup documents for educator username sign-in"
    },
    {
      "path": "/admins/{adminId}",
      "entity": "Admin",
      "description": "Authorization document for verified administrators provisioned by the Overall Super Admin"
    },
    {
      "path": "/admin_credentials/{adminId}",
      "entity": "AdminCredential",
      "description": "Deprecated legacy password vault (reads, creates, and updates disabled by Firestore rules)"
    },
    {
      "path": "/services/{serviceId}",
      "entity": "Service",
      "description": "Core educational services offered by Sportech Education"
    },
    {
      "path": "/sports/{sportId}",
      "entity": "Sport",
      "description": "Ten sports covered in the Coach Education curriculum"
    },
    {
      "path": "/categories/{categoryId}",
      "entity": "CourseCategory",
      "description": "Major curriculum categories and nested subcategories"
    },
    {
      "path": "/courses/{courseId}",
      "entity": "Course",
      "description": "Courses offered across Code Academy, Athlete, Coach, and Referees academies"
    },
    {
      "path": "/courses/{courseId}/lessons/{lessonId}",
      "entity": "Lesson",
      "description": "Lessons and modules belonging to a course"
    },
    {
      "path": "/learning_materials/{materialId}",
      "entity": "LearningMaterial",
      "description": "Learning materials, assignments, quizzes, and questions managed by educators"
    },
    {
      "path": "/submissions/{submissionId}",
      "entity": "Submission",
      "description": "Learner assignment submissions and educator grading records"
    },
    {
      "path": "/enrolments/{enrolmentId}",
      "entity": "Enrolment",
      "description": "Course enrolments by learners"
    },
    {
      "path": "/progress/{progressId}",
      "entity": "Progress",
      "description": "Learner completion progress per lesson"
    },
    {
      "path": "/enquiries/{enquiryId}",
      "entity": "Enquiry",
      "description": "Contact form submissions from prospective learners and partners"
    },
    {
      "path": "/course_interactions/{interactionId}",
      "entity": "CourseInteraction",
      "description": "In-course student questions, enquiries, and praise/thumbs-up addressed to specific unit and material instructors"
    },
    {
      "path": "/partner_logos/{logoId}",
      "entity": "PartnerLogo",
      "description": "Benchmark and partner institution logos displayed on the landing page and managed in Admin Console"
    },
    {
      "path": "/sport_logos/{logoId}",
      "entity": "SportLogo",
      "description": "Sports discipline logos displayed under Our Sports Offer on the landing page and managed in Admin Console"
    },
    {
      "path": "/course_suggestions/{suggestionId}",
      "entity": "CourseSuggestion",
      "description": "Educator additions, corrections, and suggestions on courses, units, and materials awaiting Administrator approval"
    },
    {
      "path": "/live_sessions/{sessionId}",
      "entity": "LiveLectureSession",
      "description": "Scheduled and live-streaming lecture sessions hosted by instructors/administrators for courses"
    },
    {
      "path": "/live_sessions/{sessionId}/messages/{messageId}",
      "entity": "Document",
      "description": "Real-time live lecture chat messages, learner questions, and host announcements"
    },
    {
      "path": "/live_sessions/{sessionId}/participants/{participantId}",
      "entity": "Document",
      "description": "Real-time classroom presence and raised-hand status for joined learners and hosts"
    },
    {
      "path": "/live_sessions/{sessionId}/rtc_peers/{peerId}",
      "entity": "Document",
      "description": "WebRTC SDP offer/answer and ICE candidate signaling between host and each connected learner"
    },
    {
      "path": "/site_content/{pageId}",
      "entity": "SitePageContent",
      "description": "Publicly readable, Admin-editable CMS content for home, about, contact, innovations, and podcast pages"
    },
    {
      "path": "/site_branding/{brandId}",
      "entity": "SiteBrandingItem",
      "description": "Publicly readable, Admin-managed persistent branding (logos, names, slogans) for Sportech Innovations, Sportech Podcast, Sportech Education, and each Academy"
    },
    {
      "path": "/error_reports/{reportId}",
      "entity": "ErrorReport",
      "description": "Captured runtime error, warning, and exception logs with technical details and fix instructions managed by Administrators"
    },
    {
      "path": "/sportech_talks/{talkId}",
      "entity": "SportechTalk",
      "description": "Sportech Podcast episodes and live broadcasts across Sports, Technology, and Teenager Education"
    },
    {
      "path": "/sportech_talks/{talkId}/messages/{messageId}",
      "entity": "SportechTalkMessage",
      "description": "Audience questions, comments, and host highlights on Sportech Podcast"
    },
    {
      "path": "/sportech_talk_showcase/{itemId}",
      "entity": "SportechTalkShowcaseItem",
      "description": "Admin-uploaded video highlights and upcoming guest posters featured on the Sportech Podcast landing page"
    },
    {
      "path": "/certificates/{certId}",
      "entity": "IssuedCertificate",
      "description": "Authoritative, duplicate-proof registry of issued course completion certificates verified via QR code"
    },
    {
      "path": "/certificates/{certId}/verifications/{logId}",
      "entity": "CertificateVerificationLog",
      "description": "Append-only verification scan audit log for each certificate"
    },
    {
      "path": "/transcripts/{transcriptId}",
      "entity": "IssuedTranscript",
      "description": "Authoritative, tamper-evident registry of issued partial and full academic transcripts verified via QR code"
    },
    {
      "path": "/transcripts/{transcriptId}/verifications/{logId}",
      "entity": "TranscriptVerificationLog",
      "description": "Append-only verification scan audit log for each academic transcript"
    },
    {
      "path": "/innovations_nav/{itemId}",
      "entity": "InnovationsNavItem",
      "description": "Publicly readable, Admin-CRUD-managed navigation list items inside Sportech Innovations 3-line menu"
    },
    {
      "path": "/innovations_services/{serviceId}",
      "entity": "InnovationsServiceItem",
      "description": "Publicly readable, Admin-CRUD-managed services under Sportech Innovations"
    },
    {
      "path": "/news_categories/{categoryId}",
      "entity": "NewsCategory",
      "description": "Publicly readable, Admin-CRUD-managed newsroom categories"
    },
    {
      "path": "/news_articles/{articleId}",
      "entity": "NewsArticle",
      "description": "Published newsroom articles readable publicly; drafts and writes restricted to Administrators"
    },
    {
      "path": "/company_categories/{categoryId}",
      "entity": "CompanyCategory",
      "description": "Publicly readable Company page sub-tabs/categories, CRUD-managed strictly by Super Admin"
    },
    {
      "path": "/company_entries/{entryId}",
      "entity": "CompanyEntry",
      "description": "Published Company page entries readable publicly; drafts and CRUD writes restricted strictly to Super Admin"
    },
    {
      "path": "/products/{productId}",
      "entity": "ShopProduct",
      "description": "Publicly readable Sportech Shop product catalog; managed by Admin with stock decrement permitted during signed-in order placement"
    },
    {
      "path": "/orders/{orderId}",
      "entity": "ShopOrder",
      "description": "Customer Sportech Shop orders isolated per customer UID and Admin Console"
    },
    {
      "path": "/pickup_locations/{locationId}",
      "entity": "PickupLocation",
      "description": "Publicly readable Sportech Shop pickup stations managed by Admin"
    }
  ],
  "ruleMatches": [
    "/databases/",
    "/users/",
    "/educators/",
    "/educator_usernames/",
    "/admins/",
    "/admin_credentials/",
    "/services/",
    "/test/",
    "/sports/",
    "/categories/",
    "/courses/",
    "/lessons/",
    "/materials/",
    "/learning_materials/",
    "/submissions/",
    "/enrolments/",
    "/progress/",
    "/enquiries/",
    "/course_interactions/",
    "/course_suggestions/",
    "/partner_logos/",
    "/sport_logos/",
    "/live_sessions/",
    "/messages/",
    "/participants/",
    "/rtc_peers/",
    "/site_content/",
    "/site_branding/",
    "/error_reports/",
    "/sportech_talks/",
    "/messages/",
    "/sportech_talk_showcase/",
    "/certificates/",
    "/verifications/",
    "/transcripts/",
    "/verifications/",
    "/innovations_nav/",
    "/innovations_services/",
    "/news_categories/",
    "/news_articles/",
    "/company_categories/",
    "/company_entries/",
    "/products/",
    "/orders/",
    "/pickup_locations/"
  ],
  "utilCount": 41,
  "serviceCount": 11,
  "detectedChanges": [
    {
      "date": "2026-12-19",
      "fingerprint": "4e0eb092da4e",
      "summary": "Automatically detected 14 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Component: PasswordRecoveryModal",
        "Component: PodcastTeamSection",
        "Component: EmptyState",
        "Component: cardStyles",
        "Component: formStyles",
        "Component: topBarStyles",
        "Component: AcademyCourseCard",
        "Component: EducatorSectionNav",
        "Component: PodcastMemberStudio",
        "Component: PodcastReviewQueue",
        "Component: PodcastTeamGate",
        "Component: PodcastTopicProposalsSection",
        "Util: freeTrial",
        "Util: siteOrigin"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-16",
      "fingerprint": "526c29f75ae7",
      "summary": "Automatically detected 2 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Collection: /educator_usernames/{username}",
        "Rule: /educator_usernames/"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-15",
      "fingerprint": "d7c7ad34d4da",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-15",
      "fingerprint": "7ddb999a5d97",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-15",
      "fingerprint": "3384d67453e2",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-15",
      "fingerprint": "2fac89264987",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-15",
      "fingerprint": "667dad430524",
      "summary": "Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Tab: password-security"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-15",
      "fingerprint": "30bdfcc5e2a1",
      "summary": "Automatically detected 2 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Component: EducatorCoursesWorkspaceTab",
        "Tab: educator-courses"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-14",
      "fingerprint": "c16174071b34",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-14",
      "fingerprint": "b044cb4b8474",
      "summary": "Automatically detected 3 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Component: CurriculumQualitySpecEditor",
        "Component: EducatorLectureQualityNotice",
        "Util: curriculumQuality"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-14",
      "fingerprint": "1af34406f48d",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-14",
      "fingerprint": "9805df68a4f6",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-14",
      "fingerprint": "f310647c52b4",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-14",
      "fingerprint": "215fc1c86e64",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-14",
      "fingerprint": "1f279c4d1820",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-14",
      "fingerprint": "a0022ddc80fc",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-13",
      "fingerprint": "0fe4c3c1fe30",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-13",
      "fingerprint": "5ada96b55f84",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-12",
      "fingerprint": "7f88c22a769f",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-12",
      "fingerprint": "97ec1e851fd9",
      "summary": "Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Util: securityHeaders"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-12",
      "fingerprint": "bb836c7e2911",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-12",
      "fingerprint": "b80fb6910f84",
      "summary": "Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Util: backendSecurity"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-12",
      "fingerprint": "9094b3291bf3",
      "summary": "Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Util: fileSecurity"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-11",
      "fingerprint": "b50048fbd70f",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-11",
      "fingerprint": "278987a193d5",
      "summary": "Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Util: rbac"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-11",
      "fingerprint": "498ed75ff05e",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-11",
      "fingerprint": "b81c92a096b1",
      "summary": "Automatically detected 2 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Util: authSecurity",
        "Util: serverAuthGuard"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-07",
      "fingerprint": "616fff8816ca",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    },
    {
      "date": "2026-12-07",
      "fingerprint": "e588ac4258b2",
      "summary": "Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.",
      "addedItems": [
        "Util: securityReadinessPdf"
      ],
      "removedItems": []
    },
    {
      "date": "2026-12-07",
      "fingerprint": "d6984ddaf085",
      "summary": "Updated application source files, rules, or configuration detected.",
      "addedItems": [],
      "removedItems": []
    }
  ]
};
