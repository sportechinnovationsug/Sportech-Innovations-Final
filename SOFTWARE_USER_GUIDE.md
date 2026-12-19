# Sportech Education — Complete Software User Guide

> **Auto-Synchronized Living Documentation**  
> **App Fingerprint:** `4e0eb092da4e` · **Last Code Sync:** `2026-12-19T15:13:51.102Z`  
> **Detected Coverage:** 15 Pages · 128 UI Components · 32 Console Modules · 41 Firestore Collections

Empowering athletes, coaches, and digital innovators across Uganda and East Africa through Sportech Code Academy, Athlete Education, and Coach Education.

---

## Table of Contents
1. [Software Overview & Four Academies](#1-software-overview--four-academies)
2. [Getting Started, Navigation & Account Access](#2-getting-started-navigation--account-access)
3. [Landing Page & Public Discovery Features](#3-landing-page--public-discovery-features)
4. [Learner Guide (End-to-End Study Workflow)](#4-learner-guide-end-to-end-study-workflow)
5. [Educator / Instructor Guide (Scoped Workspace & Approval Gate)](#5-educator--instructor-guide-scoped-workspace--approval-gate)
6. [Administrator Guide (Full Governance & Approval Queue)](#6-administrator-guide-full-governance--approval-queue)
7. [Automatically Detected Application Modules & Schema](#7-automatically-detected-application-modules--schema)
8. [Automatically Tracked Features & Change History](#8-automatically-tracked-features--change-history)

---

## 1. Software Overview & Four Academies

**Sportech Education** is a multi-academy online learning and sports-technology platform powered by React, TypeScript, Firebase Authentication, and Cloud Firestore. It unites four specialized educational portals under one gateway:

1. **Sportech Code Academy** (`code-academy`) — Full-stack software development, Python sports analytics, AI/ML, cybersecurity, and digital skills.
2. **Sportech Athlete Academy** (`athlete-education`) — Dual-career university alignment, financial literacy, media presence, mental resilience, and anti-doping education.
3. **Sportech Coaches Academy** (`coach-education`) — Tactical periodisation, pedagogy, injury prevention, safeguarding, and coaching across Admin-configured sports disciplines.
4. **Sportech Referees Academy** (`referees-academy`) — Laws of the Game, VAR protocols, match officiating fitness, and pitch management.

---

## 2. Getting Started, Navigation & Account Access

### Gateway & Academy Switching
- Visitors first land on the **Gateway / Home** page showing a dynamic greeting (*"Welcome to Sportech Education"* before sign-in, updating to the active academy once signed in).
- Clicking another academy link while inside an active academy triggers the **App Access Gate** if the user is not yet signed in or registered for that academy track (Administrators can switch freely across all academies).
- New learners automatically receive a **30-Day Free Platform Trial** badge upon registration and enrolment.

### Navigation Shell
- **Left Sidebar Drawer**: Collapsible to icon width or **dynamically resizable by dragging its right border**. Automatically adapts menu items to Guest, Learner, Educator, or Administrator privileges.
- **Top Navigation Bar**: Provides live course search, quick academy context, schedule access, account settings, and help desk access.
- **Authentication, Email Verification & Profile Settings**: Supports Google Sign-In and Email/Password authentication. Newly registered email/password learners automatically receive a **Firebase email verification link** and must verify their inbox before entering the Learner Dashboard (with Resend & Check Verification controls). Users can update display name, bio, and preferences inside **Account Settings**.

---

## 3. Landing Page & Public Discovery Features

- **In-Page Sign-In & Role Selector**: Sign in directly from the landing hero as a Learner, Educator, or Administrator for a chosen academy track.
- **Continuous Course Showcase Carousels**: Blue academy showcase cards display the academy title, a **See all** button, and continuously sliding course cards moving smoothly **right-to-left**, wrapping seamlessly back to the first course and pausing on hover/focus.
- **Partner & Benchmark Organization Logos Marquee**: A clean horizontal white card displaying uniformly sized partner/benchmark logos sliding continuously **right-to-left** with hover tooltip names (no cluttering text labels) and seamless wrap-around.
- **Our Sports Offer Logo Marquee**: Displays uniformly sized sport discipline logos sliding right-to-left with tooltip titles, managed directly by Administrators.
- **About Us, Contact Us & Schedule**: Prospective learners and institutions can browse institutional impact, view the academic schedule, or submit public enquiries stored in Firestore.

---

## 4. Learner Guide (End-to-End Study Workflow)

### Step 1: Browse & Filter Courses
- Open **Courses** or use the **Top Navbar Search** to filter courses by **Academy Track**, **Major Category**, **Subcategory**, and **Sport Discipline**.
- Click any course card to view its **Course Detail Page**, prerequisites, instructor details, and syllabus units grouped by **Academic Year** (e.g., Year 1, Year 2, Year 3) and **Semester** (Semester 1, Semester 2).

### Step 2: Enrol & Study Units Sequentially
- Click **Enrol in Course Now** to join the course and open **My Learner Dashboard**.
- Inside your dashboard, units are organized by **Year → Semester** and unlock **sequentially**: complete Unit 1 to unlock Unit 2, ensuring structured mastery.
- Open the **Unit Rich Content Viewer** to access up to 8 content modalities:
  1. **Core Instructional Text & Key Takeaways**
  2. **Structured Topics (Sub-units)**
  3. **Video Lectures**
  4. **PDFs, Slides & Workbooks**
  5. **Recommended Books**
  6. **Web Documentation & External Links** (open safely in new tabs)
  7. **Practical Exercises & Assignments**
  8. **Multiple-Choice Quizzes & Tests**

### Step 3: Synchronized Video/Audio Timers & Anti-Skip Pacing
- When studying videos or audio inside the **In-App Media Viewer**, the study countdown timer **matches the exact length of the video or audio** so completion finishes together with the media.
- Document readers verify minimum reading pacing and scroll completion before marking a material complete.
- Your exact resume point (course, unit, material, scroll %, and video timestamp) is saved so you can pick up right where you left off.

### Step 4: Submit Assignments, Tests & Interactive Quizzes
- Click **Hand In Assignment / Solution** or **Take Quiz Now** on any assessment.
- Submit via **File Upload** (PDF, Word, Excel, ZIP, etc.), **External Link** (Google Drive, Docs, GitHub, Figma), **Written Text Response**, or **Interactive Multiple-Choice Quiz**.
- **Approval-Gated Grades**: Interactive self-check quizzes score immediately; educator-evaluated grades and feedback remain marked **"Evaluated • Pending Admin Approval"** until reviewed and released by an Administrator.

### Step 5: Send Topic Praise (Thumbs Up) & Questions to Specific Instructors
- On any course unit, topic, or material (and inside the Media Viewer), click **Praise** (👍) or **Ask Instructor** to message the specific instructor teaching that unit or material.
- Track your threads in **My Instructor Q&A, Topic Praise & Replies** on your Learner Dashboard. Educator replies appear once approved by an Administrator.

---

## 5. Educator / Instructor Guide (Scoped Workspace & Approval Gate)

Educators sign in with Admin-provisioned credentials and enter the scoped **Educator Console**. Every Educator action goes through a **mandatory Administrator Approval Gate** before becoming visible to learners.

### Strictly Permitted Educator Actions (5 Capabilities)
1. **Add & Stage Learning Materials (`Materials`)**:
   - Create study materials (documents, videos, audios, tactical diagrams) or gradable assessments (assignments, tests, projects, quizzes) assigned to specific courses, units, and topics.
   - All Educator-submitted materials are staged as `draft` with `approvalStatus: pending_approval` until an Administrator approves and publishes them. Educators cannot delete already-approved live materials.
2. **Grade Student Submissions (`Grading`)**:
   - Review student uploads, links, and text answers; enter numeric scores, letter grades, revision requests, and written feedback.
   - Submitted grades are staged (`gradeApprovalStatus: pending_approval`) until an Administrator approves and releases them to the student's gradebook.
3. **View Directed Student Concerns ONLY (`My Student Concerns`)**:
   - Educators can view **only** student questions, enquiries, and thumbs-up praise addressed directly to them (`instructorId` / `instructorEmail`). Concerns directed to other instructors are strictly hidden.
4. **Reply & Update Status on Directed Student Concerns**:
   - Write replies or acknowledge/resolve directed threads; replies are staged (`replyApprovalStatus: pending_approval`) until an Administrator approves them.
5. **Submit Course Additions, Corrections & Suggestions (`Course Suggestions`)**:
   - Propose an **Addition**, **Correction**, or **Suggestion** targeting an Admin-uploaded course, syllabus unit, or learning material so the Administrator can review and put the improvement into effect.

### Restricted Admin-Only Areas
- Educators cannot create/delete Courses, Categories/Subcategories, Sports, Educator accounts, Brand Logos/Slogans, Partner Logos, Sport Logos, Public Enquiries, Enrolments Audits, Database Seeding, or System Documentation.

---

## 6. Administrator Guide (Full Governance & Approval Queue)

Administrators have complete authority across all academies and oversee the Approval Gate:

| Console Module | Audience | Purpose & Actions |
| --- | --- | --- |
| **Approval Queue** (`approvals`) | Administrator Only | Approve or reject Educator-staged learning materials, grades, concern replies, and course suggestions. |
| **Admin Accounts** (`admin-accounts`) | Admin Console Module | Detected Admin Console tab "admin-accounts". |
| **Educator Courses** (`educator-courses`) | Admin Console Module | Detected Admin Console tab "educator-courses". |
| **Learning Materials** (`materials`) | Admin & Educator | Create and manage documents, videos, audios, assignments, quizzes, and projects (Educators submit for Admin approval). |
| **Grading Console** (`grading`) | Admin & Educator | Evaluate learner submissions with scores, letter grades, and feedback (Educator grades require Admin approval). |
| **Courses & Units** (`courses`) | Administrator Only | Full CRUD for courses, major categories & subcategories, academic years & semesters, and 8-part syllabus units. |
| **Categories** (`categories`) | Admin Console Module | Detected Admin Console tab "categories". |
| **Sports Methodology** (`sports`) | Administrator Only | Manage sports disciplines, coaching topics, and competencies. |
| **Educator Accounts** (`educators`) | Administrator Only | Provision, send login credentials via app, assign academy scopes, and revoke Educator accounts. |
| **Password Security** (`password-security`) | Admin Console Module | Detected Admin Console tab "password-security". |
| **Logos & Slogans** (`logos-slogans`) | Administrator Only | Customize portal titles, taglines, slogans, and logo presets. |
| **Partner Logos** (`partner-logos`) | Administrator Only | CRUD operations for Partner & Benchmark Organization logos displayed on the homepage. |
| **Our Sports Offer Logos** (`sport-logos`) | Administrator Only | CRUD operations for sport discipline logos displayed under Our Sports Offer. |
| **Service Carousels** (`service-carousels`) | Admin Console Module | Detected Admin Console tab "service-carousels". |
| **Page Editor** (`page-editor`) | Admin Console Module | Detected Admin Console tab "page-editor". |
| **Innovations Cms** (`innovations-cms`) | Admin Console Module | Detected Admin Console tab "innovations-cms". |
| **Company Cms** (`company-cms`) | Admin Console Module | Detected Admin Console tab "company-cms". |
| **News Cms** (`news-cms`) | Admin Console Module | Detected Admin Console tab "news-cms". |
| **Podcast Cms** (`podcast-cms`) | Admin Console Module | Detected Admin Console tab "podcast-cms". |
| **Shop Admin** (`shop-admin`) | Admin Console Module | Detected Admin Console tab "shop-admin". |
| **Platform Service Admin** (`platform-service-admin`) | Admin Console Module | Detected Admin Console tab "platform-service-admin". |
| **Enquiries & Applications** (`enquiries`) | Administrator Only | Inspect, update status, and respond to public admissions and partnership enquiries. |
| **Student Concerns & Praise** (`interactions`) | Admin (All) / Educator (Directed Only) | View and respond to student questions, enquiries, and thumbs-up praise. Educators see only items addressed to them. |
| **Course Suggestions** (`suggestions`) | Educator & Administrator | Educators submit additions, corrections, or suggestions on Admin courses/units/materials; Admins review and apply them. |
| **Enrolments Audit** (`enrolments`) | Administrator Only | Audit all learner course enrolments across academies. |
| **Certificates** (`certificates`) | Admin Console Module | Detected Admin Console tab "certificates". |
| **Progress Reports** (`progress-reports`) | Admin Console Module | Detected Admin Console tab "progress-reports". |
| **Live Lectures** (`live-lectures`) | Admin Console Module | Detected Admin Console tab "live-lectures". |
| **Sportech Talks** (`sportech-talks`) | Admin Console Module | Detected Admin Console tab "sportech-talks". |
| **Runtime Error Reports** (`error-reports`) | Administrator Only | Inspect automatically captured runtime errors, warnings, and exceptions with technical cause & fix steps, mark resolved items Done, copy packets for developers, and perform full CRUD. |
| **Documentation & User Guide** (`documentation`) | Administrator Only | Auto-synced full software user guide, live platform inventory, changelog, Markdown preview, and downloadable PDF. |
| **Overview & Sync** (`overview`) | Administrator Only | Database health overview and Firestore seed synchronization controls. |

### Key Administrator Workflows
1. **Reviewing the Approval Queue (`approvals`)**:
   - Inspect pending **Learning Materials**, **Student Grades**, **Concern Replies**, and **Course Suggestions**.
   - Click **Approve & Put Into Effect** (optionally adding notes) to publish materials, release grades to learners, deliver instructor replies, or accept course suggestions—or **Reject** with notes back to the educator.
2. **Managing Categories, Subcategories & Courses (`courses`)**:
   - Create and organize major categories directly in the Categories tab and add new custom categories anytime.
   - Create **Subcategories** inside any category; every newly added subcategory automatically joins the category's subcategory dropdown.
   - Create courses and assign **Academic Years** (Year 1–4+) and **Semesters** (Semester 1–3) directly on the course and its syllabus units.
   - Use the **Unit Content Builder** to populate 8 rich content modalities per unit and assign unit-specific instructors.
3. **Managing Logos & Visual Marquees**:
   - **Partner Logos (`partner-logos`)**: Add, edit, reorder, toggle active status, or delete Partner & Benchmark Organization logos (auto-resized uniformly for the homepage slider with tooltip names).
   - **Sport Logos (`sport-logos`)**: Add, edit, reorder, or delete sport discipline logos shown under **Our Sports Offer** on the landing page.
   - **Logos & Slogans (`logos-slogans`)**: Customize academy titles, taglines, and brand marks.
4. **Provisioning & Sending Credentials to Educators (`educators`)**:
   - Create Educator accounts with username, email, initial password, title, and assigned academies, then click **Send Credentials** (right after creation or on any educator card) to email login access directly from the app or compose a pre-filled invite with delivery tracking.
5. **Downloading Always-Updated Documentation & PDF (`documentation`)**:
   - Open **Documentation & User Guide** inside the Admin Console to browse the interactive user manual, view the live Markdown source, or click **Download User Guide (PDF)** / **Download Markdown (.md)**—every download dynamically merges detected codebase changes with live Firestore catalog & branding data.

---

## 7. Automatically Detected Application Modules & Schema

### Detected Pages (15)
- **AboutUsPage** (`src/pages/AboutUsPage.tsx`): Institutional overview, mission, East Africa regional impact, and academy leadership context.
- **AdminPage** (`src/pages/AdminPage.tsx`): Role-scoped Governance & Educator Console: Administrators manage approvals, courses/units, categories/subcategories, sports, educators, branding, logos, enquiries, enrolments, and live documentation; Educators manage staged materials, staged grading, directed student concerns, and course suggestions.
- **AthleteEducationPage** (`src/pages/AthleteEducationPage.tsx`): Dedicated portal for Sportech Athlete Academy covering dual-career pathways, financial literacy, media readiness, and anti-doping education.
- **CoachEducationPage** (`src/pages/CoachEducationPage.tsx`): Dedicated portal for Sportech Coaches Academy spanning sports disciplines, tactical periodisation, and safeguarding.
- **CodeAcademyPage** (`src/pages/CodeAcademyPage.tsx`): Dedicated portal for Sportech Code Academy showcasing software engineering, sports analytics, AI, and digital skills courses.
- **ContactUsPage** (`src/pages/ContactUsPage.tsx`): Public enquiry and institutional partnership contact page connected to Firestore.
- **CourseDetailPage** (`src/pages/CourseDetailPage.tsx`): Individual course view displaying Year & Semester grouped syllabus units, prerequisites, enrolment actions, 30-day free trial status, and approved unit materials.
- **CoursesCataloguePage** (`src/pages/CoursesCataloguePage.tsx`): Searchable and filterable course directory supporting vertical Category & Subcategory dropdowns, Academic Year/Semester context, Sport discipline filters, and enrolment navigation.
- **HomePage** (`src/pages/HomePage.tsx`): Unified gateway landing page featuring dynamic academy welcome hero, in-page sign-in, continuously sliding course carousels, Partner & Benchmark Organization Logos marquee, and Our Sports Offer logo marquee.
- **LearnerDashboardPage** (`src/pages/LearnerDashboardPage.tsx`): Student workspace for enrolled courses, sequential unit unlocking, study progress tracking, assessment submissions, approved gradebook analytics, certificates, and instructor Q&A threads.
- **RefereesAcademyPage** (`src/pages/RefereesAcademyPage.tsx`): Dedicated portal for Sportech Referees Academy covering Laws of the Game, VAR protocols, fitness, and match officiating.
- **SportechInnovationsPage** (`src/pages/SportechInnovationsPage.tsx`): Sportech Innovations Page page module detected in workspace.
- **SportechShopPage** (`src/pages/SportechShopPage.tsx`): Sportech Shop Page page module detected in workspace.
- **SportechTalksPage** (`src/pages/SportechTalksPage.tsx`): Sportech Talks Page page module detected in workspace.
- **WelcomeGatewayPage** (`src/pages/WelcomeGatewayPage.tsx`): Multi-academy welcome gateway selector for switching across Sportech Code Academy, Athlete Academy, Coaches Academy, and Referees Academy.

### Detected Feature Components (128)
- **AccountSettingsModal** [`core`]: User profile settings modal for editing account display details, bio, and preferences.
- **AuthModal** [`core`]: Unified email/password and profile sign-in/sign-up modal with Educator/Admin and Learner account handling.
- **ConfirmDialogModal** [`core`]: Confirm Dialog Modal (core) interactive UI component.
- **DocumentationModal** [`core`]: Quick-reference platform guide modal accessible from the top navigation bar and footer.
- **DraggableZoomableLogoFrame** [`core`]: Draggable Zoomable Logo Frame (core) interactive UI component.
- **EnquiryModal** [`core`]: Enquiry Modal (core) interactive UI component.
- **ErrorBoundary** [`core`]: Error Boundary (core) interactive UI component.
- **Footer** [`core`]: Footer (core) interactive UI component.
- **Navbar** [`core`]: Navbar (core) interactive UI component.
- **PartnerLogosMarquee** [`core`]: Continuous right-to-left seamless logo marquee with uniform icon sizing, pause-on-hover/focus, and tooltip labels.
- **PasswordRecoveryModal** [`core`]: Password Recovery Modal (core) interactive UI component.
- **PopupMessageNotice** [`core`]: Popup Message Notice (core) interactive UI component.
- **RuntimeFeedbackModal** [`core`]: Runtime Feedback Modal (core) interactive UI component.
- **ScheduleModal** [`core`]: Schedule Modal (core) interactive UI component.
- **SocialLinks** [`core`]: Social Links (core) interactive UI component.
- **SportIcon** [`core`]: Sport Icon (core) interactive UI component.
- **SportechInnovationsLogo** [`core`]: Sportech Innovations Logo (core) interactive UI component.
- **SportechLogo** [`core`]: Sportech Logo (core) interactive UI component.
- **SportechPodcastLogo** [`core`]: Sportech Podcast Logo (core) interactive UI component.
- **SportechShopLogo** [`core`]: Sportech Shop Logo (core) interactive UI component.
- **SportsVisualSlider** [`core`]: Visual sports showcase slider linked to coach curricula.
- **TopNavbar** [`core`]: Primary top navigation bar with live course search, academy context, account menu, schedule, and quick documentation access.
- **AdminAccountsTab** [`admin`]: Admin Accounts Tab (admin) interactive UI component.
- **AdminApprovalsTab** [`admin`]: Administrator Approval Gate reviewing staged Educator learning materials, learner grades, student-concern replies, and course suggestions before they take effect.
- **AdminDocumentationTab** [`admin`]: Administrator documentation workspace rendering the auto-updated software user guide, live catalog inventory, changelog, Markdown source, and downloadable PDF manual.
- **CategoriesAdminTab** [`admin`]: Categories Admin Tab (admin) interactive UI component.
- **CertificateRegistryAdminTab** [`admin`]: Certificate Registry Admin Tab (admin) interactive UI component.
- **CompanyAdminTab** [`admin`]: Company Admin Tab (admin) interactive UI component.
- **CourseInteractionsTab** [`admin`]: Student-Instructor Q&A, enquiry, and topic praise console; strictly scoped to directed messages for Educators and full oversight for Administrators.
- **CoursePricingForexField** [`admin`]: Administrator Course Tuition Pricing & Live FOREX USD Conversion counter starting with a Free Course option and syncing Ugandan Shillings (UGX) with live USD exchange rates.
- **CourseUnitContentModal** [`admin`]: 8-tab Course Unit Rich Content Builder (overview text, topics, videos, PDFs/resources, recommended books, web links, exercises, and interactive MCQ quizzes) with Year & Semester assignment.
- **ErrorReportsTab** [`admin`]: Administrator Runtime Error Reports & Developer Queue providing automatic error/warning registration, technical diagnosis, fix guidance, Mark-as-Done workflow, and full CRUD.
- **InnovationsAdminTab** [`admin`]: Innovations Admin Tab (admin) interactive UI component.
- **InnovationsLogoCrudSection** [`admin`]: Innovations Logo Crud Section (admin) interactive UI component.
- **LearnerProgressReportingTab** [`admin`]: Learner Progress Reporting Tab (admin) interactive UI component.
- **LiveLecturesTab** [`admin`]: Live Lectures Tab (admin) interactive UI component.
- **LogosSlogansAdminTab** [`admin`]: Administrator brand manager for customizing academy titles, taglines, slogans, and logo presets across all portals.
- **NewsAdminTab** [`admin`]: News Admin Tab (admin) interactive UI component.
- **PartnerLogosAdminTab** [`admin`]: CRUD manager for Partner & Benchmark Organization logos displayed with uniform sizing and hover tooltips on the homepage marquee.
- **PlatformServiceAdminTab** [`admin`]: Platform Service Admin Tab (admin) interactive UI component.
- **PodcastAdminTab** [`admin`]: Podcast Admin Tab (admin) interactive UI component.
- **PodcastLogoCrudSection** [`admin`]: Podcast Logo Crud Section (admin) interactive UI component.
- **PodcastTeamSection** [`admin`]: Podcast Team Section (admin) interactive UI component.
- **SendAdminCredentialsModal** [`admin`]: Send Admin Credentials Modal (admin) interactive UI component.
- **SendEducatorCredentialsModal** [`admin`]: In-app Administrator credentials dispatch modal to send official Firebase login emails or compose pre-filled credential invites to Educators with delivery tracking.
- **ServiceCarouselsAdminTab** [`admin`]: Service Carousels Admin Tab (admin) interactive UI component.
- **SitePagesEditorTab** [`admin`]: Site Pages Editor Tab (admin) interactive UI component.
- **SportLogosAdminTab** [`admin`]: CRUD manager for Our Sports Offer discipline logos displayed on the homepage marquee.
- **SportechTalksAdminTab** [`admin`]: Sportech Talks Admin Tab (admin) interactive UI component.
- **TalkShowcaseAdminSection** [`admin`]: Talk Showcase Admin Section (admin) interactive UI component.
- **CourseAdvertisementBillboard** [`ads`]: Course Advertisement Billboard (ads) interactive UI component.
- **EmptyState** [`common`]: Empty State (common) interactive UI component.
- **FooterPrimitives** [`common`]: Footer Primitives (common) interactive UI component.
- **PageHeroBanner** [`common`]: Page Hero Banner (common) interactive UI component.
- **ShareButton** [`common`]: Share Button (common) interactive UI component.
- **ShareContentModal** [`common`]: Share Content Modal (common) interactive UI component.
- **cardStyles** [`common`]: card Styles (common) interactive UI component.
- **formStyles** [`common`]: form Styles (common) interactive UI component.
- **topBarStyles** [`common`]: top Bar Styles (common) interactive UI component.
- **AcademyCourseCard** [`courses`]: Academy Course Card (courses) interactive UI component.
- **CourseCategoriesCarousel** [`courses`]: Course Categories Carousel (courses) interactive UI component.
- **CourseHorizontalCarousel** [`courses`]: Continuous right-to-left seamless course slider on the landing page with pause-on-hover/focus and direct course navigation.
- **AssessmentHandInModal** [`education`]: Interactive assignment/test submission and auto-graded quiz modal supporting file upload, external links, and text deliverables.
- **CertificateAwardModal** [`education`]: Certificate Award Modal (education) interactive UI component.
- **CertificateAwardView** [`education`]: Certificate Award View (education) interactive UI component.
- **CertificateVerificationPage** [`education`]: Certificate Verification Page (education) interactive UI component.
- **CourseUnitOrderModal** [`education`]: Course Unit Order Modal (education) interactive UI component.
- **CurriculumQualitySpecEditor** [`education`]: Curriculum Quality Spec Editor (education) interactive UI component.
- **EducatorLectureQualityNotice** [`education`]: Educator Lecture Quality Notice (education) interactive UI component.
- **InAppMediaViewerModal** [`education`]: In-app viewer for videos, audio, and documents featuring synchronized video/audio countdown timers, anti-skip watch verification, and direct instructor feedback.
- **OnlineEducationHelpModal** [`education`]: Interactive help desk guide for navigating courses, assessments, and study tools.
- **StudentInstructorFeedbackPanel** [`education`]: Student feedback modal and unit Q&A panel for sending topic praise (thumbs up) or questions to the specific unit/material instructor.
- **StudyMaterialModal** [`education`]: Focused study reader with scroll/time pacing verification and completion tracking.
- **TranscriptDocumentView** [`education`]: Transcript Document View (education) interactive UI component.
- **TranscriptModal** [`education`]: Transcript Modal (education) interactive UI component.
- **UnitRichContentViewer** [`education`]: Learner unit classroom supporting 8 content tabs, sequential pacing, assessment hand-ins, and direct instructor Q&A/praise actions.
- **CourseSuggestionsTab** [`educator`]: Educator-to-Admin proposal workflow for suggesting additions, corrections, or improvements to Admin-uploaded courses, units, and materials.
- **EducatorCoursesWorkspaceTab** [`educator`]: Educator Courses Workspace Tab (educator) interactive UI component.
- **EducatorSectionNav** [`educator`]: Educator Section Nav (educator) interactive UI component.
- **GradingConsoleTab** [`educator`]: Assessment grading queue for evaluating student uploads, links, text responses, and quizzes with Administrator approval staging for Educators.
- **GradingModal** [`educator`]: Detailed rubric grading modal with score, automatic percentage/letter grade calculation, revision requests, and feedback.
- **LearningMaterialModal** [`educator`]: Rich material editor for study notes, videos, audios, documents, tactical diagrams, assignments, tests, projects, and interactive quizzes (auto-staged for Educators).
- **LearningMaterialsTab** [`educator`]: Learning materials list and status tracker showing approval badges (Approved, Pending Admin Approval, Rejected) and review notes.
- **CompanyPortalView** [`innovations`]: Company Portal View (innovations) interactive UI component.
- **JoinOurTeamPortalView** [`innovations`]: Join Our Team Portal View (innovations) interactive UI component.
- **MembershipPortalView** [`innovations`]: Membership Portal View (innovations) interactive UI component.
- **NewsPortalView** [`innovations`]: News Portal View (innovations) interactive UI component.
- **ServiceHighlightCarousel** [`innovations`]: Service Highlight Carousel (innovations) interactive UI component.
- **VisualCarousel** [`innovations`]: Visual Carousel (innovations) interactive UI component.
- **LiveLectureClassroomModal** [`live`]: Live Lecture Classroom Modal (live) interactive UI component.
- **AppAccessGateModal** [`modals`]: Academy access gateway prompt for signing in or registering before entering gated academy courses.
- **BrandEditorModal** [`modals`]: Quick modal editor for platform branding, custom academy names, and slogans.
- **LegalPolicyModal** [`modals`]: Legal Policy Modal (modals) interactive UI component.
- **PlatformChooserModal** [`modals`]: Platform Chooser Modal (modals) interactive UI component.
- **LearnerProgressReportSection** [`progress`]: Learner Progress Report Section (progress) interactive UI component.
- **ShopAboutUsView** [`shop`]: Shop About Us View (shop) interactive UI component.
- **ShopAdminWorkspace** [`shop`]: Shop Admin Workspace (shop) interactive UI component.
- **ShopAdvertsAndBannerCMS** [`shop`]: Shop Adverts And Banner CMS (shop) interactive UI component.
- **ShopAthleteDashboard** [`shop`]: Shop Athlete Dashboard (shop) interactive UI component.
- **ShopCartDrawer** [`shop`]: Shop Cart Drawer (shop) interactive UI component.
- **ShopCheckoutModal** [`shop`]: Shop Checkout Modal (shop) interactive UI component.
- **ShopContactUsView** [`shop`]: Shop Contact Us View (shop) interactive UI component.
- **ShopDealsSection** [`shop`]: Shop Deals Section (shop) interactive UI component.
- **ShopDisciplineExplorer** [`shop`]: Shop Discipline Explorer (shop) interactive UI component.
- **ShopFooter** [`shop`]: Shop Footer (shop) interactive UI component.
- **ShopHelpCenterCMS** [`shop`]: Shop Help Center CMS (shop) interactive UI component.
- **ShopHelpCenterView** [`shop`]: Shop Help Center View (shop) interactive UI component.
- **ShopHeroSlider** [`shop`]: Shop Hero Slider (shop) interactive UI component.
- **ShopHomeLandingView** [`shop`]: Shop Home Landing View (shop) interactive UI component.
- **ShopHomePageCMS** [`shop`]: Shop Home Page CMS (shop) interactive UI component.
- **ShopOrderConfirmationModal** [`shop`]: Shop Order Confirmation Modal (shop) interactive UI component.
- **ShopOrderScheduleView** [`shop`]: Shop Order Schedule View (shop) interactive UI component.
- **ShopPickupLocationsManager** [`shop`]: Shop Pickup Locations Manager (shop) interactive UI component.
- **ShopProductCard** [`shop`]: Shop Product Card (shop) interactive UI component.
- **ShopProductDetailModal** [`shop`]: Shop Product Detail Modal (shop) interactive UI component.
- **ShopProductImageManager** [`shop`]: Shop Product Image Manager (shop) interactive UI component.
- **ShopSportIcon** [`shop`]: Shop Sport Icon (shop) interactive UI component.
- **ShopTopBanner** [`shop`]: Shop Top Banner (shop) interactive UI component.
- **ShopTopHeader** [`shop`]: Shop Top Header (shop) interactive UI component.
- **PodcastAudioPlayer** [`talks`]: Podcast Audio Player (talks) interactive UI component.
- **PodcastMemberStudio** [`talks`]: Podcast Member Studio (talks) interactive UI component.
- **PodcastReviewQueue** [`talks`]: Podcast Review Queue (talks) interactive UI component.
- **PodcastTeamGate** [`talks`]: Podcast Team Gate (talks) interactive UI component.
- **PodcastTopicProposalsSection** [`talks`]: Podcast Topic Proposals Section (talks) interactive UI component.
- **SportechTalkPlayerModal** [`talks`]: Sportech Talk Player Modal (talks) interactive UI component.
- **SportechTalksSection** [`talks`]: Sportech Talks Section (talks) interactive UI component.
- **TalkShowcaseLightboxModal** [`talks`]: Talk Showcase Lightbox Modal (talks) interactive UI component.
- **TalkShowcaseOverlayEditorModal** [`talks`]: Talk Showcase Overlay Editor Modal (talks) interactive UI component.

### Detected Cloud Firestore Collections (41)
- `/users/{userId}` (**User**): Private profile document for each registered user
- `/educator_usernames/{username}` (**EducatorUsername**): Targeted username lookup documents for educator username sign-in
- `/admins/{adminId}` (**Admin**): Authorization document for verified administrators provisioned by the Overall Super Admin
- `/admin_credentials/{adminId}` (**AdminCredential**): Deprecated legacy password vault (reads, creates, and updates disabled by Firestore rules)
- `/services/{serviceId}` (**Service**): Core educational services offered by Sportech Education
- `/sports/{sportId}` (**Sport**): Ten sports covered in the Coach Education curriculum
- `/categories/{categoryId}` (**CourseCategory**): Major curriculum categories and nested subcategories
- `/courses/{courseId}` (**Course**): Courses offered across Code Academy, Athlete, Coach, and Referees academies
- `/courses/{courseId}/lessons/{lessonId}` (**Lesson**): Lessons and modules belonging to a course
- `/learning_materials/{materialId}` (**LearningMaterial**): Learning materials, assignments, quizzes, and questions managed by educators
- `/submissions/{submissionId}` (**Submission**): Learner assignment submissions and educator grading records
- `/enrolments/{enrolmentId}` (**Enrolment**): Course enrolments by learners
- `/progress/{progressId}` (**Progress**): Learner completion progress per lesson
- `/enquiries/{enquiryId}` (**Enquiry**): Contact form submissions from prospective learners and partners
- `/course_interactions/{interactionId}` (**CourseInteraction**): In-course student questions, enquiries, and praise/thumbs-up addressed to specific unit and material instructors
- `/partner_logos/{logoId}` (**PartnerLogo**): Benchmark and partner institution logos displayed on the landing page and managed in Admin Console
- `/sport_logos/{logoId}` (**SportLogo**): Sports discipline logos displayed under Our Sports Offer on the landing page and managed in Admin Console
- `/course_suggestions/{suggestionId}` (**CourseSuggestion**): Educator additions, corrections, and suggestions on courses, units, and materials awaiting Administrator approval
- `/live_sessions/{sessionId}` (**LiveLectureSession**): Scheduled and live-streaming lecture sessions hosted by instructors/administrators for courses
- `/live_sessions/{sessionId}/messages/{messageId}` (**Document**): Real-time live lecture chat messages, learner questions, and host announcements
- `/live_sessions/{sessionId}/participants/{participantId}` (**Document**): Real-time classroom presence and raised-hand status for joined learners and hosts
- `/live_sessions/{sessionId}/rtc_peers/{peerId}` (**Document**): WebRTC SDP offer/answer and ICE candidate signaling between host and each connected learner
- `/site_content/{pageId}` (**SitePageContent**): Publicly readable, Admin-editable CMS content for home, about, contact, innovations, and podcast pages
- `/site_branding/{brandId}` (**SiteBrandingItem**): Publicly readable, Admin-managed persistent branding (logos, names, slogans) for Sportech Innovations, Sportech Podcast, Sportech Education, and each Academy
- `/error_reports/{reportId}` (**ErrorReport**): Captured runtime error, warning, and exception logs with technical details and fix instructions managed by Administrators
- `/sportech_talks/{talkId}` (**SportechTalk**): Sportech Podcast episodes and live broadcasts across Sports, Technology, and Teenager Education
- `/sportech_talks/{talkId}/messages/{messageId}` (**SportechTalkMessage**): Audience questions, comments, and host highlights on Sportech Podcast
- `/sportech_talk_showcase/{itemId}` (**SportechTalkShowcaseItem**): Admin-uploaded video highlights and upcoming guest posters featured on the Sportech Podcast landing page
- `/certificates/{certId}` (**IssuedCertificate**): Authoritative, duplicate-proof registry of issued course completion certificates verified via QR code
- `/certificates/{certId}/verifications/{logId}` (**CertificateVerificationLog**): Append-only verification scan audit log for each certificate
- `/transcripts/{transcriptId}` (**IssuedTranscript**): Authoritative, tamper-evident registry of issued partial and full academic transcripts verified via QR code
- `/transcripts/{transcriptId}/verifications/{logId}` (**TranscriptVerificationLog**): Append-only verification scan audit log for each academic transcript
- `/innovations_nav/{itemId}` (**InnovationsNavItem**): Publicly readable, Admin-CRUD-managed navigation list items inside Sportech Innovations 3-line menu
- `/innovations_services/{serviceId}` (**InnovationsServiceItem**): Publicly readable, Admin-CRUD-managed services under Sportech Innovations
- `/news_categories/{categoryId}` (**NewsCategory**): Publicly readable, Admin-CRUD-managed newsroom categories
- `/news_articles/{articleId}` (**NewsArticle**): Published newsroom articles readable publicly; drafts and writes restricted to Administrators
- `/company_categories/{categoryId}` (**CompanyCategory**): Publicly readable Company page sub-tabs/categories, CRUD-managed strictly by Super Admin
- `/company_entries/{entryId}` (**CompanyEntry**): Published Company page entries readable publicly; drafts and CRUD writes restricted strictly to Super Admin
- `/products/{productId}` (**ShopProduct**): Publicly readable Sportech Shop product catalog; managed by Admin with stock decrement permitted during signed-in order placement
- `/orders/{orderId}` (**ShopOrder**): Customer Sportech Shop orders isolated per customer UID and Admin Console
- `/pickup_locations/{locationId}` (**PickupLocation**): Publicly readable Sportech Shop pickup stations managed by Admin

---

## 8. Automatically Tracked Features & Change History

Whenever features, pages, admin tabs, components, or Firestore collections are added or updated, the documentation generator automatically detects the structural delta and appends a new entry below.

### 2026-12-19 — Fingerprint `4e0eb092da4e`
Automatically detected 14 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Component: PasswordRecoveryModal, Component: PodcastTeamSection, Component: EmptyState, Component: cardStyles, Component: formStyles, Component: topBarStyles, Component: AcademyCourseCard, Component: EducatorSectionNav, Component: PodcastMemberStudio, Component: PodcastReviewQueue, Component: PodcastTeamGate, Component: PodcastTopicProposalsSection, Util: freeTrial, Util: siteOrigin

### 2026-12-16 — Fingerprint `526c29f75ae7`
Automatically detected 2 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Collection: /educator_usernames/{username}, Rule: /educator_usernames/

### 2026-12-15 — Fingerprint `d7c7ad34d4da`
Updated application source files, rules, or configuration detected.

### 2026-12-15 — Fingerprint `7ddb999a5d97`
Updated application source files, rules, or configuration detected.

### 2026-12-15 — Fingerprint `3384d67453e2`
Updated application source files, rules, or configuration detected.

### 2026-12-15 — Fingerprint `2fac89264987`
Updated application source files, rules, or configuration detected.

### 2026-12-15 — Fingerprint `667dad430524`
Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Tab: password-security

### 2026-12-15 — Fingerprint `30bdfcc5e2a1`
Automatically detected 2 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Component: EducatorCoursesWorkspaceTab, Tab: educator-courses

### 2026-12-14 — Fingerprint `c16174071b34`
Updated application source files, rules, or configuration detected.

### 2026-12-14 — Fingerprint `b044cb4b8474`
Automatically detected 3 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Component: CurriculumQualitySpecEditor, Component: EducatorLectureQualityNotice, Util: curriculumQuality

### 2026-12-14 — Fingerprint `1af34406f48d`
Updated application source files, rules, or configuration detected.

### 2026-12-14 — Fingerprint `9805df68a4f6`
Updated application source files, rules, or configuration detected.

### 2026-12-14 — Fingerprint `f310647c52b4`
Updated application source files, rules, or configuration detected.

### 2026-12-14 — Fingerprint `215fc1c86e64`
Updated application source files, rules, or configuration detected.

### 2026-12-14 — Fingerprint `1f279c4d1820`
Updated application source files, rules, or configuration detected.

### 2026-12-14 — Fingerprint `a0022ddc80fc`
Updated application source files, rules, or configuration detected.

### 2026-12-13 — Fingerprint `0fe4c3c1fe30`
Updated application source files, rules, or configuration detected.

### 2026-12-13 — Fingerprint `5ada96b55f84`
Updated application source files, rules, or configuration detected.

### 2026-12-12 — Fingerprint `7f88c22a769f`
Updated application source files, rules, or configuration detected.

### 2026-12-12 — Fingerprint `97ec1e851fd9`
Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Util: securityHeaders

### 2026-12-12 — Fingerprint `bb836c7e2911`
Updated application source files, rules, or configuration detected.

### 2026-12-12 — Fingerprint `b80fb6910f84`
Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Util: backendSecurity

### 2026-12-12 — Fingerprint `9094b3291bf3`
Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Util: fileSecurity

### 2026-12-11 — Fingerprint `b50048fbd70f`
Updated application source files, rules, or configuration detected.

### 2026-12-11 — Fingerprint `278987a193d5`
Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Util: rbac

### 2026-12-11 — Fingerprint `498ed75ff05e`
Updated application source files, rules, or configuration detected.

### 2026-12-11 — Fingerprint `b81c92a096b1`
Automatically detected 2 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Util: authSecurity, Util: serverAuthGuard

### 2026-12-07 — Fingerprint `616fff8816ca`
Updated application source files, rules, or configuration detected.

### 2026-12-07 — Fingerprint `e588ac4258b2`
Automatically detected 1 addition(s) and 0 removal(s) in application modules/schema.
- **Added:** Util: securityReadinessPdf

### 2026-12-07 — Fingerprint `d6984ddaf085`
Updated application source files, rules, or configuration detected.

