import { SOFTWARE_MANUAL_MANIFEST, SoftwareManualManifest } from '../generated/softwareManualManifest';
import {
  Course,
  CourseCategory,
  CourseInteraction,
  CourseSuggestion,
  EducatorAccount,
  Enrolment,
  Enquiry,
  LearningMaterial,
  Lesson,
  PartnerLogo,
  ServiceId,
  Sport,
  SportLogo,
  Submission,
} from '../types';
import { getCustomBranding } from './branding';

export interface LivePlatformSnapshot {
  courses: Course[];
  categories: CourseCategory[];
  sports: Sport[];
  educators: EducatorAccount[];
  materials: LearningMaterial[];
  submissions: Submission[];
  interactions: CourseInteraction[];
  suggestions: CourseSuggestion[];
  partnerLogos: PartnerLogo[];
  sportLogos: SportLogo[];
  enrolments: Enrolment[];
  enquiries: Enquiry[];
  courseLessonsMap: Record<string, Lesson[]>;
  pendingApprovalsCount: number;
}

export interface RuntimeCatalogEvent {
  timestamp: string;
  summary: string;
}

export interface RolePermissionRow {
  capability: string;
  learner: string;
  educator: string;
  admin: string;
}

export interface GuideSection {
  id: string;
  number: string;
  title: string;
  audience: string;
  summary: string;
  steps: {
    heading: string;
    details: string[];
  }[];
}

export interface LiveManualDocument {
  manifest: SoftwareManualManifest;
  generatedAtIso: string;
  generatedAtReadable: string;
  globalBrandName: string;
  globalBrandSlogan: string;
  academyBrands: {
    serviceId: ServiceId;
    name: string;
    slogan: string;
    courseCount: number;
  }[];
  totalUnits: number;
  totalSubcategories: number;
  activePartnerLogosCount: number;
  activeSportLogosCount: number;
  runtimeEvents: RuntimeCatalogEvent[];
  roleMatrix: RolePermissionRow[];
  sections: GuideSection[];
}

const RUNTIME_LOG_KEY = 'sportech_manual_runtime_events_v1';
const RUNTIME_SIG_KEY = 'sportech_manual_runtime_sig_v1';

const SERVICE_LIST: ServiceId[] = [
  'code-academy',
  'athlete-education',
  'coach-education',
  'referees-academy',
];

function recordRuntimeChangesIfDetected(snapshot: LivePlatformSnapshot): RuntimeCatalogEvent[] {
  const categoryNames = snapshot.categories.map((c) => `${c.name}(${c.subcategories?.length || 0})`).sort();
  const partnerNames = snapshot.partnerLogos.map((p) => p.name).sort();
  const sportLogoNames = snapshot.sportLogos.map((s) => s.name).sort();
  const courseIds = snapshot.courses.map((c) => c.id).sort();
  const currentSig = JSON.stringify({
    cCount: snapshot.courses.length,
    catNames: categoryNames,
    pNames: partnerNames,
    sNames: sportLogoNames,
    spCount: snapshot.sports.length,
    eduCount: snapshot.educators.length,
  });

  let events: RuntimeCatalogEvent[] = [];
  try {
    const rawEvents = localStorage.getItem(RUNTIME_LOG_KEY);
    if (rawEvents) {
      const parsed = JSON.parse(rawEvents);
      if (Array.isArray(parsed)) events = parsed;
    }

    const prevRawSig = localStorage.getItem(RUNTIME_SIG_KEY);
    if (prevRawSig && prevRawSig !== currentSig) {
      const prev = JSON.parse(prevRawSig);
      const notes: string[] = [];
      if (typeof prev.cCount === 'number' && prev.cCount !== snapshot.courses.length) {
        notes.push(`Courses count updated (${prev.cCount} -> ${snapshot.courses.length})`);
      }
      if (JSON.stringify(prev.catNames) !== JSON.stringify(categoryNames)) {
        notes.push(`Categories/Subcategories updated (${snapshot.categories.length} categories)`);
      }
      if (JSON.stringify(prev.pNames) !== JSON.stringify(partnerNames)) {
        notes.push(`Partner logos updated (${snapshot.partnerLogos.length} partners)`);
      }
      if (JSON.stringify(prev.sNames) !== JSON.stringify(sportLogoNames)) {
        notes.push(`Sport logos updated (${snapshot.sportLogos.length} sport logos)`);
      }
      if (typeof prev.eduCount === 'number' && prev.eduCount !== snapshot.educators.length) {
        notes.push(`Educator accounts updated (${prev.eduCount} -> ${snapshot.educators.length})`);
      }
      if (notes.length > 0) {
        events.unshift({
          timestamp: new Date().toISOString(),
          summary: notes.join('; '),
        });
        events = events.slice(0, 15);
        localStorage.setItem(RUNTIME_LOG_KEY, JSON.stringify(events));
      }
    }
    if (courseIds.length > 0 || snapshot.categories.length > 0) {
      localStorage.setItem(RUNTIME_SIG_KEY, currentSig);
    }
  } catch {
    // Ignore localStorage quota/privacy issues
  }
  return events;
}

export function buildLiveManualData(snapshot: LivePlatformSnapshot): LiveManualDocument {
  const now = new Date();
  const brandingMap = getCustomBranding();
  const globalBrand = brandingMap.global || {
    logoUrl: '/assets/sportech_coach_logo.svg',
    mainTitle: 'SPORTECH',
    serviceText: 'EDUCATION',
    slogan: '“Lets Transform Players Together”',
  };
  const globalBrandDisplayName = `${globalBrand.mainTitle} ${globalBrand.serviceText}`.trim();

  const academyBrands = SERVICE_LIST.map((serviceId) => {
    const b = brandingMap[serviceId];
    const courseCount = snapshot.courses.filter((c) => c.serviceId === serviceId).length;
    const displayName = b ? `${b.mainTitle} ${b.serviceText}`.trim() : serviceId;
    return {
      serviceId,
      name: displayName,
      slogan: b?.slogan || '',
      courseCount,
    };
  });

  const totalUnits = Object.values(snapshot.courseLessonsMap).reduce(
    (sum, list) => sum + (Array.isArray(list) ? list.length : 0),
    0
  );
  const totalSubcategories = snapshot.categories.reduce(
    (sum, cat) => sum + (cat.subcategories?.length || 0),
    0
  );
  const activePartnerLogosCount = snapshot.partnerLogos.filter((l) => l.isActive).length;
  const activeSportLogosCount = snapshot.sportLogos.filter((l) => l.isActive).length;
  const runtimeEvents = recordRuntimeChangesIfDetected(snapshot);

  const roleMatrix: RolePermissionRow[] = [
    {
      capability: 'Browse Courses, Categories & Marquees',
      learner: 'Yes (Approved & Published only)',
      educator: 'Yes (Assigned Academies)',
      admin: 'Full Access (Published & Drafts)',
    },
    {
      capability: 'Enrol, Watch/Listen Timers & Submit Tasks',
      learner: 'Yes (Sequential Module Unlock)',
      educator: 'Preview Own Teaching Materials',
      admin: 'Full Oversight & Audit',
    },
    {
      capability: 'Create / Edit Learning Materials',
      learner: 'No',
      educator: 'Staged for Admin Approval (Draft)',
      admin: 'Immediate Publish or Approve',
    },
    {
      capability: 'Evaluate & Grade Student Submissions',
      learner: 'View Own Approved Grades Only',
      educator: 'Staged for Admin Approval',
      admin: 'Immediate Release & Approval Gate',
    },
    {
      capability: 'Student-Instructor Q&A & Topic Praise',
      learner: 'Send & View Approved Replies',
      educator: 'View/Reply ONLY Addressed to Self (Staged)',
      admin: 'View All & Approve Replies',
    },
    {
      capability: 'Course Additions / Corrections / Suggestions',
      learner: 'No',
      educator: 'Submit Suggestions for Admin Approval',
      admin: 'Review, Approve & Apply',
    },
    {
      capability: 'Courses, Categories, Sports & Logos CRUD',
      learner: 'No',
      educator: 'Hidden / Blocked',
      admin: 'Full CRUD',
    },
    {
      capability: 'Learner Progress Tracking & PDF/CSV Reports',
      learner: 'Personal Analytics & PDF/CSV Export',
      educator: 'Assigned Academy Cohort Reports & PDF/CSV',
      admin: 'Full Platform Cohort Reports & PDF/CSV',
    },
    {
      capability: 'Educators, Enquiries, Enrolments & Docs PDF',
      learner: 'No',
      educator: 'Hidden / Blocked',
      admin: 'Full Governance',
    },
  ];

  const categorySummary = snapshot.categories.map((c) => c.name).slice(0, 10).join(', ') ||
    'Math, Technology and Engineering, Sports, Science, Business, Management, Humanities and Arts';

  const sections: GuideSection[] = [
    {
      id: 'overview',
      number: '01',
      title: 'Platform Overview & Four Academies',
      audience: 'All Users',
      summary: `${globalBrandDisplayName} unifies four specialized educational tracks backed by Supabase sign-in and secure cloud storage with real-time synchronization.`,
      steps: [
        {
          heading: 'Four Integrated Educational Portals',
          details: academyBrands.map(
            (a) => `${a.name} (${a.courseCount} live course${a.courseCount === 1 ? '' : 's'}): ${a.slogan}`
          ),
        },
        {
          heading: 'Automatic Feature & Change Sync',
          details: [
            `Codebase scanner tracks ${SOFTWARE_MANUAL_MANIFEST.pages.length} pages, ${SOFTWARE_MANUAL_MANIFEST.components.length} components, ${SOFTWARE_MANUAL_MANIFEST.adminTabs.length} console modules, and ${SOFTWARE_MANUAL_MANIFEST.collections.length} data tables.`,
            'Every build, server restart, or live catalog update automatically refreshes both the Markdown user manual and this downloadable PDF.',
          ],
        },
      ],
    },
    {
      id: 'navigation',
      number: '02',
      title: 'Gateway, Navigation & Landing Page Features',
      audience: 'Visitors & Registered Members',
      summary: 'How to navigate academies, switch workspaces securely, and discover offerings from the landing page.',
      steps: [
        {
          heading: 'Dynamic Welcome Gateway, Email Verification & App Access Gate',
          details: [
            'Unauthenticated visitors see the "Welcome to Sportech Education" gateway hero with in-page sign-in and a "Register & Verify Email" flow for new learners.',
            'Newly registered email/password learners receive an email verification link and must verify their address (with Resend Link and I\'ve Verified refresh controls) before entering the Learner Dashboard.',
            'Switching to a different academy while signed into an active workspace prompts the App Access Gate unless already registered for that academy (Administrators switch freely).',
          ],
        },
        {
          heading: 'Full-Width Workspace & Top Explore Mega-Menu',
          details: [
            'Click the "Explore" button in the top navigation bar to open the organized multi-column directory covering Platform Navigation, Specialized Academies, Sports Disciplines, Student Tools, and Role Workspaces (Educator / Admin).',
            'Use the top search bar to search across courses, or open the Help Centre, Enquiries, Term Schedule, and Profile & Settings directly from the top bar.',
          ],
        },
        {
          heading: 'Continuous Carousels & Logo Marquees',
          details: [
            'Blue academy showcase cards show the academy title, "See all" button, and courses sliding continuously right-to-left (pausing on hover/focus).',
            `Partner & Benchmark Organizations white marquee (${activePartnerLogosCount} active logos) and Our Sports Offer marquee (${activeSportLogosCount} active logos) slide right-to-left seamlessly with hover tooltips.`,
          ],
        },
      ],
    },
    {
      id: 'learner',
      number: '03',
      title: 'Learner Guide: Studying, Timers, Assessments & Instructor Q&A',
      audience: 'Students, Athletes, Coaches & Referees',
      summary: 'Complete end-to-end study workflow from discovering a course to earning approved grades and certificates.',
      steps: [
        {
          heading: '1. Discover Courses by Category, Subcategory & Sport',
          details: [
            `Filter courses vertically using Major Categories (${categorySummary}), Subcategory dropdowns, Academy Track, or Sport discipline.`,
            'Open any course to view syllabus modules organized by Academic Year (e.g., Year 1–3) and Semester (Semester 1–2), plus which modules you have unlocked.',
          ],
        },
        {
          heading: '2. Sequential Module Unlocking & 8 Content Modalities',
          details: [
            'Inside Learner Dashboard, a learner can open any module they have. Sub-modules inside a module open in order (complete 1.1 before 1.2 opens). Paid courses are paid as a whole or per whole module.',
            'Each module provides 8 rich tabs: Overview Text & Key Takeaways, Topics (Sub-modules), Video Lectures, PDFs/Workbooks, Recommended Books, Web Links, Practical Exercises, and Interactive MCQs.',
          ],
        },
        {
          heading: '3. Synchronized Video/Audio Countdown Timers & Anti-Skip Pacing',
          details: [
            'When watching videos or listening to audio inside the In-App Media Viewer, the countdown timer automatically equals the exact media duration so completion finishes together with the playback.',
            'Document readings track scroll depth and pacing time, and save resume timestamps automatically.',
          ],
        },
        {
          heading: '4. Hand In Assessments & View Approval-Gated Grades',
          details: [
            'Submit assignments, tests, or projects via File Upload (up to 8MB), External Link (Drive, Docs, GitHub), Text Response, or Interactive Quiz.',
            'Educator-evaluated grades show "Evaluated • Pending Admin Approval" until an Administrator reviews and releases the final score and feedback.',
          ],
        },
        {
          heading: '5. Praise (Thumbs Up) & Ask Specific Instructors',
          details: [
            'Use the "Praise" or "Ask Instructor" buttons on any module, topic, material, or media modal to send thumbs-up appreciation or questions directly to the instructor teaching that material.',
            'Track responses inside "My Instructor Q&A, Topic Praise & Replies" once approved by an Administrator.',
          ],
        },
        {
          heading: '6. Track Progress & Download Official Progress Reports (PDF / CSV)',
          details: [
            'Switch to the "Progress Tracking & Reports" view inside the Learner Dashboard to inspect overall module completion %, approved grade averages, verified study materials, and active study hours logged per module.',
            'Export your Official Academic Progress Report as a formatted PDF or CSV transcript at any time.',
          ],
        },
      ],
    },
    {
      id: 'educator',
      number: '04',
      title: 'Educator / Instructor Guide (Strictly Scoped + Approval Gate)',
      audience: 'Educators & Instructors',
      summary: 'Educators perform 5 focused teaching actions; every action requires Administrator approval before affecting learners.',
      steps: [
        {
          heading: 'Permitted Educator Actions (6 Capabilities)',
          details: [
            '1. Add & Stage Learning Materials: Create study notes, videos, audios, assignments, tests, projects, or quizzes. All items save as draft (pending_approval) until Admin approves.',
            '2. Grade Students: Score submissions and write feedback; grades stay staged (pending_approval) until Admin releases them.',
            '3. View Directed Student Concerns Only: See only questions, enquiries, and praise addressed directly to you (instructorId / instructorEmail).',
            '4. Reply & Acknowledge Concerns: Replies and status updates are staged for Admin approval before students see them.',
            '5. Propose Course Suggestions: Use the Course Suggestions tab to submit Additions, Corrections, or Suggestions on Admin-uploaded courses, modules, or materials.',
            '6. Monitor Learner Progress & Export Reports: Open the Progress & Reports tab to track learner completion, study hours, needs-attention flags, and export individual PDF or cohort CSV/PDF reports within assigned academies.',
          ],
        },
        {
          heading: 'Restricted Admin-Only Controls',
          details: [
            'Educators do not see or access Courses/Modules CRUD, Sports CRUD, Educator Provisioning, Logos & Slogans, Partner Logos, Sport Logos, Public Enquiries, Enrolments Audit, Data Sync, or System Documentation.',
          ],
        },
      ],
    },
    {
      id: 'admin',
      number: '05',
      title: 'Administrator Guide: Governance, Catalog & Approval Gate',
      audience: 'Platform Administrators',
      summary: 'Full governance over curriculum architecture, staff provisioning, homepage branding/logos, approvals, and live documentation.',
      steps: [
        {
          heading: '1. Administrator Approval Queue',
          details: [
            `Review all 4 pending queues (${snapshot.pendingApprovalsCount} total currently pending): Learning Materials, Student Grades, Instructor Concern Replies, and Course Suggestions.`,
            'Approve items to publish/release them immediately to learners, or Reject with constructive review notes.',
          ],
        },
        {
          heading: '2. Categories, Subcategories, Courses, Years, Semesters & FOREX Pricing',
          details: [
            'Manage Major Categories (7 core categories + unlimited custom categories) and build Subcategories that auto-populate into dropdown selectors.',
            'Create Courses and organize syllabus Modules by Academic Year and Semester; author 8 content modalities and assign lead or module-level instructors.',
            'Set Course Tuition starting with a "Free Course" option (UGX 0 / $0.00 USD) or a "Paid Course" UGX stepper counter that converts automatically into US Dollars using live FOREX exchange rates and displays both currencies everywhere courses appear.',
          ],
        },
        {
          heading: '3. Logos, Slogans & Homepage Marquees',
          details: [
            'Partner Logos tab: Full CRUD for partner/benchmark organization logos (auto-resized uniformly, sliding right-to-left with tooltip names).',
            'Sport Logos tab: Full CRUD for "Our Sports Offer" discipline logos on the landing page.',
            'Logos & Slogans tab: Customize academy display names, taglines, slogans, and logo icons.',
          ],
        },
        {
          heading: '4. Educators, Sending Credentials, Enquiries & Auto-Updated Docs PDF',
          details: [
            'Provision Educator accounts with username/email/password and assigned academy tracks, and click "Send Credentials" to email login access directly from the app or open a pre-filled email invite with delivery tracking.',
            'Audit all learner enrolments, respond to public enquiries, seed/sync default content, and download the live PDF or Markdown User Guide from Documentation.',
          ],
        },
      ],
    },
  ];

  return {
    manifest: SOFTWARE_MANUAL_MANIFEST,
    generatedAtIso: now.toISOString(),
    generatedAtReadable: now.toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
    globalBrandName: globalBrandDisplayName,
    globalBrandSlogan: globalBrand.slogan,
    academyBrands,
    totalUnits,
    totalSubcategories,
    activePartnerLogosCount,
    activeSportLogosCount,
    runtimeEvents,
    roleMatrix,
    sections,
  };
}

export function generateLiveUserGuideMarkdown(snapshot: LivePlatformSnapshot): string {
  const docData = buildLiveManualData(snapshot);
  const { manifest } = docData;

  const lines: string[] = [];
  lines.push(`# ${docData.globalBrandName} — Complete Software User Guide`);
  lines.push('');
  lines.push(`> **Auto-Updated Living Manual (Codebase + Live Data Sync)**  `);
  lines.push(`> **Generated:** \`${docData.generatedAtIso}\` · **Code Fingerprint:** \`${manifest.fingerprint}\`  `);
  lines.push(`> **Live Catalog:** ${snapshot.courses.length} Courses · ${docData.totalUnits} Syllabus Modules · ${snapshot.categories.length} Categories (${docData.totalSubcategories} Subcategories) · ${docData.activePartnerLogosCount} Partner Logos · ${docData.activeSportLogosCount} Sport Logos`);
  lines.push('');
  lines.push(`${docData.globalBrandSlogan}`);
  lines.push('');
  lines.push('---');
  lines.push('');

  lines.push('## Live Academy Configuration');
  lines.push('');
  lines.push('| Academy ID | Display Name | Active Courses | Tagline / Slogan |');
  lines.push('| --- | --- | ---: | --- |');
  for (const ab of docData.academyBrands) {
    lines.push(`| \`${ab.serviceId}\` | ${ab.name} | ${ab.courseCount} | ${ab.slogan} |`);
  }
  lines.push('');

  for (const section of docData.sections) {
    lines.push(`## ${section.number}. ${section.title}`);
    lines.push(`*Audience: ${section.audience}*`);
    lines.push('');
    lines.push(section.summary);
    lines.push('');
    for (const step of section.steps) {
      lines.push(`### ${step.heading}`);
      for (const detail of step.details) {
        lines.push(`- ${detail}`);
      }
      lines.push('');
    }
  }

  lines.push('## 06. Role-Based Access Control (RBAC) Matrix');
  lines.push('');
  lines.push('| Capability | Learner | Educator / Instructor | Administrator |');
  lines.push('| --- | --- | --- | --- |');
  for (const row of docData.roleMatrix) {
    lines.push(`| ${row.capability} | ${row.learner} | ${row.educator} | ${row.admin} |`);
  }
  lines.push('');

  lines.push('## 07. Live Platform Catalog & Governance Snapshot');
  lines.push('');
  lines.push(`- **Courses:** ${snapshot.courses.length} (${snapshot.courses.filter((c) => c.publicationStatus === 'published').length} published)`);
  lines.push(`- **Syllabus Modules:** ${docData.totalUnits}`);
  lines.push(`- **Academic Categories (${snapshot.categories.length}):** ${snapshot.categories.map((c) => `${c.name} (${c.subcategories?.length || 0} subcategories)`).join(', ') || 'None seeded'}`);
  lines.push(`- **Sports Methodologies:** ${snapshot.sports.length}`);
  lines.push(`- **Partner & Benchmark Logos:** ${snapshot.partnerLogos.length} (${docData.activePartnerLogosCount} active)`);
  lines.push(`- **Our Sports Offer Logos:** ${snapshot.sportLogos.length} (${docData.activeSportLogosCount} active)`);
  lines.push(`- **Provisioned Educators:** ${snapshot.educators.length}`);
  lines.push(`- **Pending Approval Queue Items:** ${snapshot.pendingApprovalsCount}`);
  lines.push(`- **Enrolments Tracked:** ${snapshot.enrolments.length} · **Public Enquiries:** ${snapshot.enquiries.length}`);
  lines.push('');

  if (snapshot.courses.length > 0) {
    lines.push('### Active Courses Directory');
    lines.push('');
    lines.push('| Course Title | Academy | Category / Subcategory | Year / Semester | Status |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (const c of snapshot.courses.slice(0, 50)) {
      const catLabel = c.subcategory ? `${c.category} / ${c.subcategory}` : c.category;
      const ys = [c.year || 'Year 1', c.semester || 'Semester 1'].join(' • ');
      lines.push(`| ${c.title} | \`${c.serviceId}\` | ${catLabel} | ${ys} | ${c.publicationStatus} |`);
    }
    lines.push('');
  }

  lines.push('## 08. Auto-Detected Software Modules & Cloud Collections');
  lines.push('');
  lines.push(`- **Pages Detected (${manifest.pages.length}):** ${manifest.pages.map((p) => p.name).join(', ')}`);
  lines.push(`- **Admin/Educator Tabs (${manifest.adminTabs.length}):** ${manifest.adminTabs.map((t) => `${t.label} (\`${t.id}\`)`).join(', ')}`);
  lines.push(`- **Data Tables (${manifest.collections.length}):** ${manifest.collections.map((col) => `\`${col.path}\``).join(', ')}`);
  lines.push('');

  lines.push('## 09. Automatically Tracked Features & Change History');
  lines.push('');
  if (docData.runtimeEvents.length > 0) {
    lines.push('### Recent Live Catalog & Configuration Changes Detected');
    for (const ev of docData.runtimeEvents) {
      lines.push(`- **${ev.timestamp.slice(0, 16).replace('T', ' ')}:** ${ev.summary}`);
    }
    lines.push('');
  }

  lines.push('### Codebase Feature & Architecture Change Log');
  for (const ch of manifest.detectedChanges) {
    lines.push(`- **${ch.date} (\`${ch.fingerprint}\`):** ${ch.summary}`);
    if (ch.addedItems.length > 0) {
      lines.push(`  - Added: ${ch.addedItems.join(', ')}`);
    }
    if (ch.removedItems.length > 0) {
      lines.push(`  - Removed: ${ch.removedItems.join(', ')}`);
    }
  }
  lines.push('');

  return lines.join('\n');
}
