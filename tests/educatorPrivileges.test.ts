/// <reference types="node" />
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  getEducatorCourseAssignmentRole,
  hasEducatorCourseAccess,
  hasEducatorServiceAccess,
  isCourseAssignedToEducator,
  type RbacContext,
} from '../src/utils/rbac';
import { buildCohortProgressReports } from '../src/utils/learnerProgressReporting';

const ROOT_DIR = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

describe('Educator Course Access & Role Privileges', () => {
  const codeAcademyEducator: RbacContext = {
    uid: 'edu_code_1',
    email: 'educator@sportech.test',
    emailVerified: true,
    role: 'educator',
    status: 'active',
    isEducatorFlag: true,
    assignedServices: ['code-academy'],
  };

  it('grants educators access to all existing courses in their assigned academy and denies unassigned academies unless explicitly assigned', () => {
    assert.equal(hasEducatorServiceAccess(codeAcademyEducator, 'code-academy'), true);
    assert.equal(hasEducatorServiceAccess(codeAcademyEducator, 'athlete-education'), false);

    assert.equal(
      hasEducatorCourseAccess(codeAcademyEducator, {
        serviceId: 'code-academy',
        instructorId: 'other_instructor',
      }),
      true
    );

    assert.equal(
      hasEducatorCourseAccess(codeAcademyEducator, {
        serviceId: 'athlete-education',
        instructorId: 'other_instructor',
      }),
      false
    );

    assert.equal(
      hasEducatorCourseAccess(codeAcademyEducator, {
        serviceId: 'athlete-education',
        instructorId: 'edu_code_1',
      }),
      true
    );

    const suspendedEducator: RbacContext = {
      ...codeAcademyEducator,
      status: 'suspended',
    };
    assert.equal(
      hasEducatorCourseAccess(suspendedEducator, { serviceId: 'code-academy' }),
      false
    );
  });

  it('lands educators on EducatorCoursesWorkspaceTab upon sign-in and blocks learner-dashboard access for staff', () => {
    const appSrc = readWorkspaceFile('src/App.tsx');
    assert.match(appSrc, /const \[selectedEducatorCourseId, setSelectedEducatorCourseId\] = useState/);
    assert.match(appSrc, /role === 'educator'\s*\?\s*isPodcastLogin\s*\?\s*'sportech-talks'\s*:\s*'educator-courses'/);
    assert.match(appSrc, /!allowedEducatorTabs\.includes\(adminActiveTab\)\)[\s\S]*setAdminActiveTab\('educator-courses'\)/);
    assert.match(appSrc, /currentView === 'learner-dashboard'[\s\S]*\(isAdmin \|\| isEducator\) \? \(/);

    const navbarSrc = readWorkspaceFile('src/components/Navbar.tsx');
    assert.match(navbarSrc, /\{!isAdmin && !isEducator && \([\s\S]*?navigateTo\('learner-dashboard'\)/);
    assert.match(navbarSrc, /\{user && !isAdmin && !isEducator && \([\s\S]*?navigateTo\('learner-dashboard'\)/);

    const topNavSrc = readWorkspaceFile('src/components/TopNavbar.tsx');
    assert.match(topNavSrc, /\{ tab: 'educator-courses' as AdminTab, label: 'Courses & Workspace'/);

    const homeSrc = readWorkspaceFile('src/pages/HomePage.tsx');
    assert.match(homeSrc, /setCurrentView\(isAdmin \|\| isEducator \? 'admin' : 'learner-dashboard'\)/);
  });

  it('eliminates learner enrolment, purchase, and study-room prompts for educators & admins on course views', () => {
    const detailSrc = readWorkspaceFile('src/pages/CourseDetailPage.tsx');
    assert.match(detailSrc, /\(isEducator \|\| isAdmin\) \? \(/);
    assert.match(detailSrc, /Educator Teaching Operations for This Course/);
    assert.match(detailSrc, /Outside Your Assigned Academy/);
    assert.match(detailSrc, /Course Tuition Reference/);
    assert.match(detailSrc, /!canViewContent && !isEducator && !isAdmin/);
    assert.match(detailSrc, /!canAccessThisUnit && !\(isEducator \|\| isAdmin\)/);
    assert.match(detailSrc, /isStaffView=\{Boolean\(isEducator \|\| isAdmin\)\}/);
    assert.match(detailSrc, /\{!isFreeCourse && user && !isEducator && !isAdmin && \(\s*<CourseUnitOrderModal/);
    assert.match(detailSrc, /\{orderModalOpen && isFreeCourse && user && !isEducator && !isAdmin && \(\s*<FreeEnrolDialog/);

    const viewerSrc = readWorkspaceFile('src/components/education/UnitRichContentViewer.tsx');
    assert.match(viewerSrc, /isStaffView\?: boolean/);
    assert.match(viewerSrc, /if \(isStaffView \|\| !currentUser\?\.uid \|\| !lesson\?\.id\) return;/);
    assert.match(viewerSrc, /Faculty preview/i);
    assert.match(viewerSrc, /!isStaffView && \(/);

    const catalogueSrc = readWorkspaceFile('src/pages/CoursesCataloguePage.tsx');
    assert.match(catalogueSrc, /isAdmin \|\| isEducator \? 'Open Course Workspace' : 'View course'/);

    const carouselSrc = readWorkspaceFile('src/components/courses/CourseHorizontalCarousel.tsx');
    assert.match(carouselSrc, /isStaffUser \? 'Open Course Workspace' : 'Quick View \/ Enroll'/);
  });

  it('wires EducatorCoursesWorkspaceTab, Active Course Selector Bar, and strictly assigned courses across all 6 educator sub-tabs', () => {
    const adminSrc = readWorkspaceFile('src/pages/AdminPage.tsx');
    assert.match(adminSrc, /'educator-courses'/);
    assert.match(adminSrc, /<EducatorCoursesWorkspaceTab/);
    // The course selector bar (labelled "Course:" since task 4.7).
    assert.match(adminSrc, /Course:\s*<\/span>\s*<select/);
    assert.match(adminSrc, /isCourseAssignedToEducator\(educatorIdentity,\s*c,\s*units\)/);
    assert.doesNotMatch(adminSrc, /const inAssignedAcademy = educatorAssignedServices\.includes\(c\.serviceId\)/);
    // All educator sub-tabs receive strictly filteredCourses / permitted datasets
    assert.match(adminSrc, /<CourseInteractionsTab[\s\S]*?interactions=\{permittedInteractions\}[\s\S]*?courses=\{educatorInteractionCourses\}/);
    assert.match(adminSrc, /<CourseSuggestionsTab[\s\S]*?courses=\{isAdmin \? academyCourses : filteredCourses\}[\s\S]*?materials=\{isAdmin \? academyMaterials : permittedMaterials\}[\s\S]*?suggestions=\{permittedSuggestions\}/);
    assert.match(adminSrc, /<LearnerProgressReportingTab[\s\S]*?enrolments=\{permittedEnrolments\}[\s\S]*?courses=\{isAdmin \? courses : filteredCourses\}/);
    assert.match(adminSrc, /<LiveLecturesTab[\s\S]*?courses=\{isAdmin \? courses : filteredCourses\}/);

    const workspaceSrc = readWorkspaceFile('src/components/educator/EducatorCoursesWorkspaceTab.tsx');
    assert.match(workspaceSrc, /isStaffView=\{true\}/);
    assert.match(workspaceSrc, /onNavigateTab\('materials'/);
    assert.match(workspaceSrc, /onNavigateTab\('live-lectures'/);
    assert.match(workspaceSrc, /onNavigateTab\('grading'/);
    assert.match(workspaceSrc, /onNavigateTab\('interactions'/);
    assert.match(workspaceSrc, /onNavigateTab\('progress-reports'/);
    assert.match(workspaceSrc, /onNavigateTab\('suggestions'/);
    assert.doesNotMatch(workspaceSrc, />\s*All Academy\s*</);

    const subTabFiles = [
      'src/components/educator/LearningMaterialsTab.tsx',
      'src/components/admin/LiveLecturesTab.tsx',
      'src/components/educator/GradingConsoleTab.tsx',
      'src/components/admin/CourseInteractionsTab.tsx',
      'src/components/admin/LearnerProgressReportingTab.tsx',
      'src/components/educator/CourseSuggestionsTab.tsx',
    ];
    for (const file of subTabFiles) {
      const src = readWorkspaceFile(file);
      assert.match(src, /preselectedCourseId\?: string/, `${file} should accept preselectedCourseId`);
    }

    const liveSrc = readWorkspaceFile('src/components/admin/LiveLecturesTab.tsx');
    assert.match(liveSrc, /permittedCourseIds\.has\(s\.courseId\)/);

    const interactionsSrc = readWorkspaceFile('src/components/admin/CourseInteractionsTab.tsx');
    assert.match(interactionsSrc, /if \(!permittedCourseIds\.has\(item\.courseId\)\) return false;/);

    const modalSrc = readWorkspaceFile('src/components/educator/LearningMaterialModal.tsx');
    assert.match(modalSrc, /defaultCourseId\?: string/);
  });

  it('strictly hides unassigned academy courses from educators and allows only course-lead or unit-assigned courses', () => {
    const identity = {
      uid: 'edu_uid_1',
      educatorRecordId: 'edu_doc_1',
      email: 'jane@sportech.test',
      displayName: 'Jane Coach',
    };

    // Unassigned course in same academy
    const unassignedSameAcademy = {
      instructorId: 'other_edu_uid',
      instructorEmail: 'other@sportech.test',
      instructorName: 'Other Coach',
    };
    assert.equal(isCourseAssignedToEducator(identity, unassignedSameAcademy, []), false);
    assert.equal(getEducatorCourseAssignmentRole(identity, unassignedSameAcademy, []), null);

    // Same display name but explicitly assigned to another educator ID/email -> MUST NOT leak
    const namesakeCourse = {
      instructorId: 'someone_else',
      instructorEmail: 'another.jane@sportech.test',
      instructorName: 'Jane Coach',
    };
    assert.equal(isCourseAssignedToEducator(identity, namesakeCourse, []), false);

    // Course lead matched by UID, educatorRecordId, or email
    assert.equal(
      getEducatorCourseAssignmentRole(identity, { instructorId: 'edu_uid_1' }, []),
      'lead'
    );
    assert.equal(
      getEducatorCourseAssignmentRole(identity, { instructorId: 'edu_doc_1' }, []),
      'lead'
    );
    assert.equal(
      getEducatorCourseAssignmentRole(identity, { instructorEmail: 'JANE@sportech.test' }, []),
      'lead'
    );

    // Course where another educator leads, but this educator is assigned to one syllabus unit
    assert.equal(
      getEducatorCourseAssignmentRole(identity, unassignedSameAcademy, [
        { instructorId: 'other_edu_uid', instructorEmail: 'other@sportech.test' },
        { instructorId: 'edu_uid_1', instructorEmail: 'jane@sportech.test' },
      ]),
      'unit'
    );
    assert.equal(
      isCourseAssignedToEducator(identity, unassignedSameAcademy, [
        { instructorEmail: 'jane@sportech.test' },
      ]),
      true
    );

    // Cohort reporting strictly omits enrolments for unassigned courses even in the same academy
    const { learnerReports, summary } = buildCohortProgressReports({
      users: [
        {
          uid: 'learner_1',
          email: 'learner1@test.com',
          displayName: 'Learner One',
          role: 'learner',
          createdAt: '2026-01-01T00:00:00.000Z',
        },
      ],
      enrolments: [
        {
          id: 'enr_assigned',
          userId: 'learner_1',
          courseId: 'course_assigned',
          courseTitle: 'Assigned Coaching Course',
          serviceId: 'coach-education',
          enrolledAt: '2026-01-02T00:00:00.000Z',
          status: 'active',
        },
        {
          id: 'enr_unassigned',
          userId: 'learner_1',
          courseId: 'course_unassigned',
          courseTitle: 'Unassigned Coaching Course',
          serviceId: 'coach-education',
          enrolledAt: '2026-01-03T00:00:00.000Z',
          status: 'active',
        },
      ],
      courses: [
        {
          id: 'course_assigned',
          slug: 'assigned-coaching-course',
          serviceId: 'coach-education',
          title: 'Assigned Coaching Course',
          category: 'Tactics',
          level: 'Intermediate',
          duration: '4 Weeks',
          description: 'Assigned course',
          deliveryMode: 'Online',
          thumbnail: 'https://example.com/thumb.jpg',
          publicationStatus: 'published',
          learningObjectives: [],
          prerequisites: 'None',
          instructorName: 'Jane Coach',
          instructorRole: 'Lead',
          instructorId: 'edu_uid_1',
          instructorEmail: 'jane@sportech.test',
        },
      ],
      lessonsMap: {},
      progressRecords: [],
      materials: [],
      submissions: [],
      allowedServices: 'all',
    });

    assert.equal(summary.totalEnrolments, 1);
    assert.equal(learnerReports.length, 1);
    assert.deepEqual(
      learnerReports[0].courses.map((c) => c.courseId),
      ['course_assigned']
    );
  });
});
