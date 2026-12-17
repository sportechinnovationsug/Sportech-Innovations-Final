import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KNOWN_PAGE_DESCRIPTIONS = {
  HomePage: 'Unified gateway landing page featuring dynamic academy welcome hero, in-page sign-in, continuously sliding course carousels, Partner & Benchmark Organization Logos marquee, and Our Sports Offer logo marquee.',
  WelcomeGatewayPage: 'Multi-academy welcome gateway selector for switching across Sportech Code Academy, Athlete Academy, Coaches Academy, and Referees Academy.',
  CodeAcademyPage: 'Dedicated portal for Sportech Code Academy showcasing software engineering, sports analytics, AI, and digital skills courses.',
  AthleteEducationPage: 'Dedicated portal for Sportech Athlete Academy covering dual-career pathways, financial literacy, media readiness, and anti-doping education.',
  CoachEducationPage: 'Dedicated portal for Sportech Coaches Academy spanning sports disciplines, tactical periodisation, and safeguarding.',
  RefereesAcademyPage: 'Dedicated portal for Sportech Referees Academy covering Laws of the Game, VAR protocols, fitness, and match officiating.',
  CoursesCataloguePage: 'Searchable and filterable course directory supporting vertical Category & Subcategory dropdowns, Academic Year/Semester context, Sport discipline filters, and enrolment navigation.',
  CourseDetailPage: 'Individual course view displaying Year & Semester grouped syllabus units, prerequisites, enrolment actions, 30-day free trial status, and approved unit materials.',
  LearnerDashboardPage: 'Student workspace for enrolled courses, sequential unit unlocking, study progress tracking, assessment submissions, approved gradebook analytics, certificates, and instructor Q&A threads.',
  AdminPage: 'Role-scoped Governance & Educator Console: Administrators manage approvals, courses/units, categories/subcategories, sports, educators, branding, logos, enquiries, enrolments, and live documentation; Educators manage staged materials, staged grading, directed student concerns, and course suggestions.',
  AboutUsPage: 'Institutional overview, mission, East Africa regional impact, and academy leadership context.',
  ContactUsPage: 'Public enquiry and institutional partnership contact page connected to Firestore.',
};

const KNOWN_COMPONENT_DESCRIPTIONS = {
  AdminApprovalsTab: 'Administrator Approval Gate reviewing staged Educator learning materials, learner grades, student-concern replies, and course suggestions before they take effect.',
  CourseInteractionsTab: 'Student-Instructor Q&A, enquiry, and topic praise console; strictly scoped to directed messages for Educators and full oversight for Administrators.',
  CourseUnitContentModal: '8-tab Course Unit Rich Content Builder (overview text, topics, videos, PDFs/resources, recommended books, web links, exercises, and interactive MCQ quizzes) with Year & Semester assignment.',
  LogosSlogansAdminTab: 'Administrator brand manager for customizing academy titles, taglines, slogans, and logo presets across all portals.',
  PartnerLogosAdminTab: 'CRUD manager for Partner & Benchmark Organization logos displayed with uniform sizing and hover tooltips on the homepage marquee.',
  SportLogosAdminTab: 'CRUD manager for Our Sports Offer discipline logos displayed on the homepage marquee.',
  LearningMaterialsTab: 'Learning materials list and status tracker showing approval badges (Approved, Pending Admin Approval, Rejected) and review notes.',
  LearningMaterialModal: 'Rich material editor for study notes, videos, audios, documents, tactical diagrams, assignments, tests, projects, and interactive quizzes (auto-staged for Educators).',
  GradingConsoleTab: 'Assessment grading queue for evaluating student uploads, links, text responses, and quizzes with Administrator approval staging for Educators.',
  GradingModal: 'Detailed rubric grading modal with score, automatic percentage/letter grade calculation, revision requests, and feedback.',
  CourseSuggestionsTab: 'Educator-to-Admin proposal workflow for suggesting additions, corrections, or improvements to Admin-uploaded courses, units, and materials.',
  UnitRichContentViewer: 'Learner unit classroom supporting 8 content tabs, sequential pacing, assessment hand-ins, and direct instructor Q&A/praise actions.',
  InAppMediaViewerModal: 'In-app viewer for videos, audio, and documents featuring synchronized video/audio countdown timers, anti-skip watch verification, and direct instructor feedback.',
  AssessmentHandInModal: 'Interactive assignment/test submission and auto-graded quiz modal supporting file upload, external links, and text deliverables.',
  StudyMaterialModal: 'Focused study reader with scroll/time pacing verification and completion tracking.',
  StudentInstructorFeedbackPanel: 'Student feedback modal and unit Q&A panel for sending topic praise (thumbs up) or questions to the specific unit/material instructor.',
  OnlineEducationHelpModal: 'Interactive help desk guide for navigating courses, assessments, and study tools.',
  LeftSidebarNav: 'Collapsible and mouse-resizable left navigation drawer scoped dynamically to Guest, Learner, Educator, or Administrator permissions.',
  TopNavbar: 'Primary top navigation bar with live course search, academy context, account menu, schedule, and quick documentation access.',
  PartnerLogosMarquee: 'Continuous right-to-left seamless logo marquee with uniform icon sizing, pause-on-hover/focus, and tooltip labels.',
  SportsVisualSlider: 'Visual sports showcase slider linked to coach curricula.',
  BrandEditorModal: 'Quick modal editor for platform branding, custom academy names, and slogans.',
  CourseHorizontalCarousel: 'Continuous right-to-left seamless course slider on the landing page with pause-on-hover/focus and direct course navigation.',
  AdminDocumentationTab: 'Administrator documentation workspace rendering the auto-updated software user guide, live catalog inventory, changelog, Markdown source, and downloadable PDF manual.',
  AppAccessGateModal: 'Academy access gateway prompt for signing in or registering before entering gated academy courses.',
  AuthModal: 'Unified email/password and profile sign-in/sign-up modal with Educator/Admin and Learner account handling.',
  AccountSettingsModal: 'User profile settings modal for editing account display details, bio, and preferences.',
  DocumentationModal: 'Quick-reference platform guide modal accessible from the top navigation bar and footer.',
  SendEducatorCredentialsModal: 'In-app Administrator credentials dispatch modal to send official Firebase login emails or compose pre-filled credential invites to Educators with delivery tracking.',
  CoursePricingForexField: 'Administrator Course Tuition Pricing & Live FOREX USD Conversion counter starting with a Free Course option and syncing Ugandan Shillings (UGX) with live USD exchange rates.',
  ErrorReportsTab: 'Administrator Runtime Error Reports & Developer Queue providing automatic error/warning registration, technical diagnosis, fix guidance, Mark-as-Done workflow, and full CRUD.',
};

const KNOWN_ADMIN_TAB_META = {
  approvals: { label: 'Approval Queue', audience: 'Administrator Only', summary: 'Approve or reject Educator-staged learning materials, grades, concern replies, and course suggestions.' },
  materials: { label: 'Learning Materials', audience: 'Admin & Educator', summary: 'Create and manage documents, videos, audios, assignments, quizzes, and projects (Educators submit for Admin approval).' },
  grading: { label: 'Grading Console', audience: 'Admin & Educator', summary: 'Evaluate learner submissions with scores, letter grades, and feedback (Educator grades require Admin approval).' },
  courses: { label: 'Courses & Units', audience: 'Administrator Only', summary: 'Full CRUD for courses, major categories & subcategories, academic years & semesters, and 8-part syllabus units.' },
  sports: { label: 'Sports Methodology', audience: 'Administrator Only', summary: 'Manage sports disciplines, coaching topics, and competencies.' },
  educators: { label: 'Educator Accounts', audience: 'Administrator Only', summary: 'Provision, send login credentials via app, assign academy scopes, and revoke Educator accounts.' },
  'logos-slogans': { label: 'Logos & Slogans', audience: 'Administrator Only', summary: 'Customize portal titles, taglines, slogans, and logo presets.' },
  'partner-logos': { label: 'Partner Logos', audience: 'Administrator Only', summary: 'CRUD operations for Partner & Benchmark Organization logos displayed on the homepage.' },
  'sport-logos': { label: 'Our Sports Offer Logos', audience: 'Administrator Only', summary: 'CRUD operations for sport discipline logos displayed under Our Sports Offer.' },
  enquiries: { label: 'Enquiries & Applications', audience: 'Administrator Only', summary: 'Inspect, update status, and respond to public admissions and partnership enquiries.' },
  interactions: { label: 'Student Concerns & Praise', audience: 'Admin (All) / Educator (Directed Only)', summary: 'View and respond to student questions, enquiries, and thumbs-up praise. Educators see only items addressed to them.' },
  suggestions: { label: 'Course Suggestions', audience: 'Educator & Administrator', summary: 'Educators submit additions, corrections, or suggestions on Admin courses/units/materials; Admins review and apply them.' },
  enrolments: { label: 'Enrolments Audit', audience: 'Administrator Only', summary: 'Audit all learner course enrolments across academies.' },
  'error-reports': { label: 'Runtime Error Reports', audience: 'Administrator Only', summary: 'Inspect automatically captured runtime errors, warnings, and exceptions with technical cause & fix steps, mark resolved items Done, copy packets for developers, and perform full CRUD.' },
  documentation: { label: 'Documentation & User Guide', audience: 'Administrator Only', summary: 'Auto-synced full software user guide, live platform inventory, changelog, Markdown preview, and downloadable PDF.' },
  overview: { label: 'Overview & Sync', audience: 'Administrator Only', summary: 'Database health overview and Firestore seed synchronization controls.' },
};

const SEEDED_MILESTONES = [
  {
    date: '2026-11-14',
    fingerprint: 'role-approval-gate',
    summary: 'Strict Admin vs Educator Role Separation & Mandatory Administrator Approval Gate implemented across UI and Firestore rules, plus automated User Guide & PDF generator.',
    addedItems: [
      'Tab: approvals (Administrator Approval Queue)',
      'Tab: suggestions (Educator Course Suggestions)',
      'Component: AdminApprovalsTab',
      'Component: CourseSuggestionsTab',
      'Collection: /course_suggestions/{suggestionId}',
    ],
    removedItems: [],
  },
  {
    date: '2026-11-10',
    fingerprint: 'homepage-marquees-timers',
    summary: 'Added Partner & Benchmark Logos marquee, Our Sports Offer logo marquee with CRUD tabs, continuous right-to-left course carousels, and synchronized video/audio countdown timers.',
    addedItems: [
      'Tab: partner-logos',
      'Tab: sport-logos',
      'Component: PartnerLogosAdminTab',
      'Component: SportLogosAdminTab',
      'Component: PartnerLogosMarquee',
      'Collection: /partner_logos/{logoId}',
      'Collection: /sport_logos/{logoId}',
    ],
    removedItems: [],
  },
  {
    date: '2026-11-05',
    fingerprint: 'categories-years-semesters',
    summary: 'Added 7 core Academic Categories with dynamic Subcategory dropdowns and moved Academic Years & Semesters organization into Courses and Course Units.',
    addedItems: [
      'Util: academicStructure',
      'Collection: /categories/{categoryId}',
    ],
    removedItems: [],
  },
  {
    date: '2026-11-01',
    fingerprint: 'student-instructor-interactions',
    summary: 'Launched Student-to-Instructor Q&A, Enquiries, and Topic Praise (Thumbs Up) per specific course material, unit, and instructor.',
    addedItems: [
      'Component: StudentInstructorFeedbackPanel',
      'Component: CourseInteractionsTab',
      'Collection: /course_interactions/{interactionId}',
    ],
    removedItems: [],
  },
];

function safeReadJson(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

function listTsxFiles(dirPath, rootDir) {
  if (!fs.existsSync(dirPath)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...listTsxFiles(full, rootDir));
    } else if (entry.isFile() && /\.(tsx?|jsx?)$/.test(entry.name) && !full.includes(`${path.sep}generated${path.sep}`)) {
      results.push(path.relative(rootDir, full).replace(/\\/g, '/'));
    }
  }
  return results.sort();
}

function parseAdminTabs(adminPageContent) {
  const match = adminPageContent.match(/export\s+type\s+AdminTab\s*=([\s\S]*?);/);
  if (!match) return Object.keys(KNOWN_ADMIN_TAB_META);
  const raw = match[1];
  const tabs = [];
  const regex = /['"]([a-zA-Z0-9_-]+)['"]/g;
  let m;
  while ((m = regex.exec(raw)) !== null) {
    tabs.push(m[1]);
  }
  return tabs.length > 0 ? tabs : Object.keys(KNOWN_ADMIN_TAB_META);
}

function parseFirestoreRulesMatches(rulesContent) {
  const matches = [];
  const regex = /^\s*match\s+(\/[^\s{]+)\s*\{/gm;
  let m;
  while ((m = regex.exec(rulesContent)) !== null) {
    if (m[1] !== '/databases/$(database)/documents' && m[1] !== '/{document=**}') {
      matches.push(m[1]);
    }
  }
  return matches;
}

function inferTitleFromFilename(fileRelPath) {
  const base = path.basename(fileRelPath).replace(/\.(tsx?|jsx?)$/, '');
  return base.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
}

function computeContentDigest(filesToHash, extraStrings) {
  const hash = crypto.createHash('sha256');
  for (const relPath of filesToHash) {
    if (fs.existsSync(relPath)) {
      hash.update(relPath);
      hash.update(fs.readFileSync(relPath, 'utf8'));
    }
  }
  for (const str of extraStrings) {
    hash.update(str);
  }
  return hash.digest('hex').slice(0, 12);
}

export function syncSoftwareUserGuide(rootDir = process.cwd()) {
  const metadata = safeReadJson(path.join(rootDir, 'metadata.json'), {
    name: 'Sportech Education',
    description: 'Sportech Education Multi-Academy Learning Platform',
    majorCapabilities: [],
  });
  const blueprint = safeReadJson(path.join(rootDir, 'firebase-blueprint.json'), {
    entities: {},
    firestore: {},
  });
  const adminPagePath = path.join(rootDir, 'src/pages/AdminPage.tsx');
  const adminPageContent = fs.existsSync(adminPagePath) ? fs.readFileSync(adminPagePath, 'utf8') : '';
  const rulesPath = path.join(rootDir, 'firestore.rules');
  const rulesContent = fs.existsSync(rulesPath) ? fs.readFileSync(rulesPath, 'utf8') : '';

  const pageFiles = listTsxFiles(path.join(rootDir, 'src/pages'), rootDir);
  const componentFiles = listTsxFiles(path.join(rootDir, 'src/components'), rootDir);
  const utilFiles = listTsxFiles(path.join(rootDir, 'src/utils'), rootDir);
  const serviceFiles = listTsxFiles(path.join(rootDir, 'src/services'), rootDir);

  const adminTabIds = parseAdminTabs(adminPageContent);
  const ruleMatches = parseFirestoreRulesMatches(rulesContent);

  const pages = pageFiles.map((rel) => {
    const name = path.basename(rel, path.extname(rel));
    return {
      name,
      file: rel,
      summary: KNOWN_PAGE_DESCRIPTIONS[name] || `${inferTitleFromFilename(rel)} page module detected in workspace.`,
    };
  });

  const components = componentFiles.map((rel) => {
    const name = path.basename(rel, path.extname(rel));
    const parts = rel.split('/');
    const group = parts.length > 3 ? parts[2] : 'core';
    return {
      name,
      group,
      file: rel,
      summary: KNOWN_COMPONENT_DESCRIPTIONS[name] || `${inferTitleFromFilename(rel)} (${group}) interactive UI component.`,
    };
  });

  const adminTabs = adminTabIds.map((id) => {
    const known = KNOWN_ADMIN_TAB_META[id];
    return {
      id,
      label: known ? known.label : id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
      audience: known ? known.audience : 'Admin Console Module',
      summary: known ? known.summary : `Detected Admin Console tab "${id}".`,
    };
  });

  const collections = Object.entries(blueprint.firestore || {}).map(([colPath, def]) => ({
    path: colPath,
    entity: typeof def.schema === 'string' ? def.schema : def.schema?.$ref || 'Document',
    description: def.description || '',
  }));

  const structuralItems = [
    ...pages.map((p) => `Page: ${p.name}`),
    ...components.map((c) => `Component: ${c.name}`),
    ...adminTabs.map((t) => `Tab: ${t.id}`),
    ...utilFiles.map((u) => `Util: ${path.basename(u, path.extname(u))}`),
    ...collections.map((col) => `Collection: ${col.path}`),
    ...ruleMatches.map((r) => `Rule: ${r}`),
  ];

  const sourceFilesForDigest = [
    ...pageFiles,
    ...componentFiles,
    ...utilFiles,
    ...serviceFiles,
    'src/App.tsx',
    'src/types/index.ts',
    'src/firebase/seed.ts',
    'firebase-blueprint.json',
    'firestore.rules',
    'metadata.json',
  ].map((f) => path.join(rootDir, f));

  const fingerprint = computeContentDigest(sourceFilesForDigest, structuralItems);
  const snapshotPath = path.join(rootDir, '.manual-snapshot.json');
  const changelogPath = path.join(rootDir, '.manual-changelog.json');
  const mdOutPath = path.join(rootDir, 'SOFTWARE_USER_GUIDE.md');
  const tsOutDir = path.join(rootDir, 'src/generated');
  const tsOutPath = path.join(tsOutDir, 'softwareManualManifest.ts');

  const prevSnapshot = safeReadJson(snapshotPath, null);
  let changelog = safeReadJson(changelogPath, null);
  if (!Array.isArray(changelog) || changelog.length === 0) {
    changelog = [...SEEDED_MILESTONES];
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  let structuralChanged = false;
  if (!prevSnapshot) {
    structuralChanged = true;
  } else if (prevSnapshot.fingerprint !== fingerprint) {
    structuralChanged = true;
    const prevSet = new Set(prevSnapshot.structuralItems || []);
    const currSet = new Set(structuralItems);
    const addedItems = structuralItems.filter((item) => !prevSet.has(item));
    const removedItems = (prevSnapshot.structuralItems || []).filter((item) => !currSet.has(item));

    let gitMsg = '';
    try {
      gitMsg = execSync('git log -n 1 --pretty=format:%s', { cwd: rootDir, stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .trim();
    } catch {
      gitMsg = '';
    }

    const summary =
      addedItems.length > 0 || removedItems.length > 0
        ? `Automatically detected ${addedItems.length} addition(s) and ${removedItems.length} removal(s) in application modules/schema.`
        : gitMsg
        ? `Updated feature logic detected (${gitMsg}).`
        : 'Updated application source files, rules, or configuration detected.';

    const topEntry = changelog[0];
    if (!topEntry || topEntry.fingerprint !== fingerprint) {
      changelog.unshift({
        date: todayStr,
        fingerprint,
        summary,
        addedItems,
        removedItems,
      });
      changelog = changelog.slice(0, 30);
    }
  }

  const mdMissing = !fs.existsSync(mdOutPath);
  const tsMissing = !fs.existsSync(tsOutPath);

  if (!structuralChanged && !mdMissing && !tsMissing) {
    return { changed: false, fingerprint };
  }

  const lastSyncedAt = structuralChanged || !prevSnapshot?.lastSyncedAt ? nowIso : prevSnapshot.lastSyncedAt;

  fs.writeFileSync(
    snapshotPath,
    JSON.stringify({ fingerprint, lastSyncedAt, structuralItems }, null, 2) + '\n',
    'utf8'
  );
  fs.writeFileSync(changelogPath, JSON.stringify(changelog, null, 2) + '\n', 'utf8');

  const manifestObj = {
    appName: metadata.name || 'Sportech Education',
    appDescription: metadata.description || '',
    fingerprint,
    lastSyncedAt,
    pages,
    components,
    adminTabs,
    collections,
    ruleMatches,
    utilCount: utilFiles.length,
    serviceCount: serviceFiles.length,
    detectedChanges: changelog,
  };

  if (!fs.existsSync(tsOutDir)) {
    fs.mkdirSync(tsOutDir, { recursive: true });
  }

  const tsContent = `/* eslint-disable */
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

export const SOFTWARE_MANUAL_MANIFEST: SoftwareManualManifest = ${JSON.stringify(manifestObj, null, 2)};
`;

  fs.writeFileSync(tsOutPath, tsContent, 'utf8');

  const markdownContent = `# ${manifestObj.appName} — Complete Software User Guide

> **Auto-Synchronized Living Documentation**  
> **App Fingerprint:** \`${fingerprint}\` · **Last Code Sync:** \`${lastSyncedAt}\`  
> **Detected Coverage:** ${pages.length} Pages · ${components.length} UI Components · ${adminTabs.length} Console Modules · ${collections.length} Firestore Collections

${manifestObj.appDescription}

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

**${manifestObj.appName}** is a multi-academy online learning and sports-technology platform powered by React, TypeScript, Firebase Authentication, and Cloud Firestore. It unites four specialized educational portals under one gateway:

1. **Sportech Code Academy** (\`code-academy\`) — Full-stack software development, Python sports analytics, AI/ML, cybersecurity, and digital skills.
2. **Sportech Athlete Academy** (\`athlete-education\`) — Dual-career university alignment, financial literacy, media presence, mental resilience, and anti-doping education.
3. **Sportech Coaches Academy** (\`coach-education\`) — Tactical periodisation, pedagogy, injury prevention, safeguarding, and coaching across Admin-configured sports disciplines.
4. **Sportech Referees Academy** (\`referees-academy\`) — Laws of the Game, VAR protocols, match officiating fitness, and pitch management.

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
1. **Add & Stage Learning Materials (\`Materials\`)**:
   - Create study materials (documents, videos, audios, tactical diagrams) or gradable assessments (assignments, tests, projects, quizzes) assigned to specific courses, units, and topics.
   - All Educator-submitted materials are staged as \`draft\` with \`approvalStatus: pending_approval\` until an Administrator approves and publishes them. Educators cannot delete already-approved live materials.
2. **Grade Student Submissions (\`Grading\`)**:
   - Review student uploads, links, and text answers; enter numeric scores, letter grades, revision requests, and written feedback.
   - Submitted grades are staged (\`gradeApprovalStatus: pending_approval\`) until an Administrator approves and releases them to the student's gradebook.
3. **View Directed Student Concerns ONLY (\`My Student Concerns\`)**:
   - Educators can view **only** student questions, enquiries, and thumbs-up praise addressed directly to them (\`instructorId\` / \`instructorEmail\`). Concerns directed to other instructors are strictly hidden.
4. **Reply & Update Status on Directed Student Concerns**:
   - Write replies or acknowledge/resolve directed threads; replies are staged (\`replyApprovalStatus: pending_approval\`) until an Administrator approves them.
5. **Submit Course Additions, Corrections & Suggestions (\`Course Suggestions\`)**:
   - Propose an **Addition**, **Correction**, or **Suggestion** targeting an Admin-uploaded course, syllabus unit, or learning material so the Administrator can review and put the improvement into effect.

### Restricted Admin-Only Areas
- Educators cannot create/delete Courses, Categories/Subcategories, Sports, Educator accounts, Brand Logos/Slogans, Partner Logos, Sport Logos, Public Enquiries, Enrolments Audits, Database Seeding, or System Documentation.

---

## 6. Administrator Guide (Full Governance & Approval Queue)

Administrators have complete authority across all academies and oversee the Approval Gate:

| Console Module | Audience | Purpose & Actions |
| --- | --- | --- |
| ${adminTabs.map((t) => `**${t.label}** (\`${t.id}\`) | ${t.audience} | ${t.summary}`).join(' |\n| ')} |

### Key Administrator Workflows
1. **Reviewing the Approval Queue (\`approvals\`)**:
   - Inspect pending **Learning Materials**, **Student Grades**, **Concern Replies**, and **Course Suggestions**.
   - Click **Approve & Put Into Effect** (optionally adding notes) to publish materials, release grades to learners, deliver instructor replies, or accept course suggestions—or **Reject** with notes back to the educator.
2. **Managing Categories, Subcategories & Courses (\`courses\`)**:
   - Create and organize major categories directly in the Categories tab and add new custom categories anytime.
   - Create **Subcategories** inside any category; every newly added subcategory automatically joins the category's subcategory dropdown.
   - Create courses and assign **Academic Years** (Year 1–4+) and **Semesters** (Semester 1–3) directly on the course and its syllabus units.
   - Use the **Unit Content Builder** to populate 8 rich content modalities per unit and assign unit-specific instructors.
3. **Managing Logos & Visual Marquees**:
   - **Partner Logos (\`partner-logos\`)**: Add, edit, reorder, toggle active status, or delete Partner & Benchmark Organization logos (auto-resized uniformly for the homepage slider with tooltip names).
   - **Sport Logos (\`sport-logos\`)**: Add, edit, reorder, or delete sport discipline logos shown under **Our Sports Offer** on the landing page.
   - **Logos & Slogans (\`logos-slogans\`)**: Customize academy titles, taglines, and brand marks.
4. **Provisioning & Sending Credentials to Educators (\`educators\`)**:
   - Create Educator accounts with username, email, initial password, title, and assigned academies, then click **Send Credentials** (right after creation or on any educator card) to email login access directly from the app or compose a pre-filled invite with delivery tracking.
5. **Downloading Always-Updated Documentation & PDF (\`documentation\`)**:
   - Open **Documentation & User Guide** inside the Admin Console to browse the interactive user manual, view the live Markdown source, or click **Download User Guide (PDF)** / **Download Markdown (.md)**—every download dynamically merges detected codebase changes with live Firestore catalog & branding data.

---

## 7. Automatically Detected Application Modules & Schema

### Detected Pages (${pages.length})
${pages.map((p) => `- **${p.name}** (\`${p.file}\`): ${p.summary}`).join('\n')}

### Detected Feature Components (${components.length})
${components.map((c) => `- **${c.name}** [\`${c.group}\`]: ${c.summary}`).join('\n')}

### Detected Cloud Firestore Collections (${collections.length})
${collections.map((col) => `- \`${col.path}\` (**${col.entity}**): ${col.description}`).join('\n')}

---

## 8. Automatically Tracked Features & Change History

Whenever features, pages, admin tabs, components, or Firestore collections are added or updated, the documentation generator automatically detects the structural delta and appends a new entry below.

${changelog
  .map(
    (entry) =>
      `### ${entry.date} — Fingerprint \`${entry.fingerprint}\`\n` +
      `${entry.summary}\n` +
      (entry.addedItems?.length
        ? `- **Added:** ${entry.addedItems.join(', ')}\n`
        : '') +
      (entry.removedItems?.length
        ? `- **Removed:** ${entry.removedItems.join(', ')}\n`
        : '')
  )
  .join('\n')}
`;

  fs.writeFileSync(mdOutPath, markdownContent, 'utf8');
  return { changed: true, fingerprint, mdOutPath, tsOutPath };
}

// Allow direct CLI execution: `node scripts/generate-manual.mjs`
const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isDirectRun) {
  const result = syncSoftwareUserGuide(process.cwd());
  console.log(
    result.changed
      ? `Synced SOFTWARE_USER_GUIDE.md & manifest (fingerprint: ${result.fingerprint})`
      : `SOFTWARE_USER_GUIDE.md already up to date (fingerprint: ${result.fingerprint})`
  );
}
