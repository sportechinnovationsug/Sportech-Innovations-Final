// The search of all course search bars (owner, 2 Jan 2027).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { Course, CourseCategory } from '../src/types';
import { buildCourseIndex, searchCategories, searchCourses } from '../src/utils/courseSearch';
import { letterDistance, markWords, searchFields, smartFilter } from '../src/utils/smartSearch';

const course = (title: string, more: Partial<Course> = {}): Course =>
  ({ id: title, title, serviceId: 'code-academy', category: 'Technology', subcategory: 'Certificate', level: 'Beginner', description: '', isFree: true, sportId: 'no-sport', ...more }) as Course;
const mod = (title: string) => ({ id: title, title, year: 'Year 1', semester: 'Semester 1' });

const COURSES = [
  course('Information and Communication Technology', { isFree: false, priceUgx: 1000, modules: [mod('Basic Kiswahili'), mod('Programming Language Fundamentals C++')] }),
  course('Information and Communication Technology: Diploma level', { subcategory: 'Diploma', modules: [mod('Kiswahili'), mod('Data Communications and Networks')] }),
  course('Computer Networking', { subcategory: 'Diploma', description: 'Connect and secure computer networks.' }),
  course('Computer Maintenance and Repair', { description: 'Find faults and replace parts.' }),
  course('Motor Vehicle Mechanics', { category: 'Engineering' }),
  course('Biomedical Engineering', { category: 'Engineering', description: 'Care for, test and repair medical equipment.' }),
  course('Plumbing and Pipe Fitting', { category: 'Engineering' }),
  course('Cyber Security, Digital Forensics and Governance'),
  course('Multimedia Design and Production'),
  course('Human Resource Management: Certificate level', { category: 'Management' }),
  course('Accounting and Finance: Certificate level', { category: 'Mathematics', description: 'Report money, with the skills behind it.' }),
  course('Accounting and Finance: Diploma level', { category: 'Mathematics', subcategory: 'Diploma' }),
  course('Marketing', { category: 'Entrepreneurship', description: 'Understand customers.' }),
  course('Business Administration', { category: 'Entrepreneurship', description: 'Customers, marketing and money.', instructorName: 'Nakato Ruth' }),
  course('Football Coaching', { serviceId: 'coach-education', category: 'Sport', sportId: 'football' }),
];
const index = buildCourseIndex(COURSES, [{ id: 'football', name: 'Football' } as never]);
const find = (q: string) => searchCourses(index, q);
const titles = (q: string) => find(q).hits.map((h) => h.course.title);

test('the best course is first', () => {
  assert.equal(titles('marketing')[0], 'Marketing');
  assert.equal(titles('marketing')[1], 'Business Administration');
  assert.equal(titles('networking')[0], 'Computer Networking');
  assert.equal(titles('accounting diploma')[0], 'Accounting and Finance: Diploma level');
  assert.equal(titles('finance certificate')[0], 'Accounting and Finance: Certificate level');
});

test('typing mistakes are understood, and the right words are shown', () => {
  assert.equal(titles('compter netwrok')[0], 'Computer Networking');
  assert.equal(find('compter').corrected, 'computer');
  assert.equal(titles('acounting')[0]?.startsWith('Accounting'), true);
  assert.deepEqual(titles('plumer'), ['Plumbing and Pipe Fitting']);
  assert.equal(titles('mantainance')[0], 'Computer Maintenance and Repair');
  assert.equal(find('computer').corrected, undefined);
  assert.equal(letterDistance('netwrok', 'network'), 1);
});

test('everyday words and short names find the course', () => {
  assert.deepEqual(titles('IT').every((t) => t.startsWith('Information')), true, 'the small word "it" in a text is not the subject IT');
  assert.equal(titles('car repair')[0], 'Motor Vehicle Mechanics');
  assert.ok(!titles('car').includes('Biomedical Engineering'), '"care" is not "car"');
  assert.equal(titles('hrm')[0], 'Human Resource Management: Certificate level');
  assert.equal(titles('HR')[0], 'Human Resource Management: Certificate level');
  assert.equal(titles('cybersecurity')[0], 'Cyber Security, Digital Forensics and Governance');
  assert.equal(titles('multi media')[0], 'Multimedia Design and Production');
  assert.equal(titles('how can I become a plumber')[0], 'Plumbing and Pipe Fitting');
  assert.equal(titles('C++')[0], 'Information and Communication Technology');
});

test('modules, educators and sports are searched too', () => {
  assert.equal(find('networks').hits.find((h) => h.course.title.endsWith('Diploma level'))?.reason, 'Module: Data Communications and Networks');
  assert.equal(find('nakato').hits[0].reason, 'Taught by Nakato Ruth');
  assert.deepEqual(titles('soccer'), ['Football Coaching']);
});

test('the modules of a paid course are never named', () => {
  const hit = find('kiswahili').hits.find((h) => !h.course.isFree);
  assert.equal(hit?.reason, 'Taught in this course');
});

test('unfinished words, strange input and empty answers', () => {
  assert.ok(titles('mark').includes('Marketing'));
  assert.equal(titles('').length, COURSES.length);
  assert.equal(titles('courses').length, COURSES.length);
  assert.deepEqual(titles('xyzqq'), []);
  for (const q of ['***', '(', '\\', '<script>', '%_', '😀', 'a'.repeat(500), '1']) assert.doesNotThrow(() => find(q));
  const partly = find('computer zebra');
  assert.equal(partly.closest, true);
  assert.ok(partly.hits.length > 0);
});

test('fast enough for thousands of courses', () => {
  const many = buildCourseIndex(Array.from({ length: 3000 }, (_, i) => ({ ...COURSES[i % COURSES.length], id: String(i), title: `${COURSES[i % COURSES.length].title} ${i}` })));
  const start = performance.now();
  for (const q of ['compter netwrok', 'car repair', 'accounting diploma']) searchCourses(many, q);
  assert.ok((performance.now() - start) / 3 < 400);
});

test('the words are marked, and the text stays the same', () => {
  const parts = markWords('Computer Networking: Diploma level', 'networks dip');
  assert.equal(parts.map((p) => p.text).join(''), 'Computer Networking: Diploma level');
  assert.deepEqual(parts.filter((p) => p.marked).map((p) => p.text), ['Networking', 'Diploma']);
});

test('categories are suggested', () => {
  const list = [{ id: '1', name: 'Technology' }, { id: '2', name: 'Health' }] as CourseCategory[];
  assert.deepEqual(searchCategories(list, 'tech').map((c) => c.name), ['Technology']);
  assert.deepEqual(searchCategories(list, ''), []);
});

test('it adapts by itself to a course that is added, changed or taken away', () => {
  const before = [course('Marketing')];
  assert.deepEqual(searchCourses(buildCourseIndex(before), 'tailoring').hits, []);
  // Words that are written nowhere in the code of the search.
  const after = [...before, course('Tailoring, Garment Cutting and Beadwork', { description: 'Sew dresses and school gowns.', modules: [mod('Crochet and Knitting')] })];
  const now = (q: string) => searchCourses(buildCourseIndex(after), q).hits.map((h) => h.course.title)[0]?.slice(0, 9);
  for (const q of ['tailoring', 'taylorin', 'garmet', 'bead work', 'sewing gowns', 'knit', 'croshet', 'cutting garments']) {
    assert.equal(now(q), 'Tailoring', q);
  }
  assert.deepEqual(searchCourses(buildCourseIndex(before), 'tailoring').hits, []);
  // First letters of a new name.
  const hotel = buildCourseIndex([...after, course('Hotel Front Office Operations')]);
  assert.equal(searchCourses(hotel, 'HFOO').hits[0].course.title, 'Hotel Front Office Operations');
});

test('the same search works for every other list', () => {
  const FIELDS = searchFields<{ name: string; mail: string; ref: string }>([10, (p) => p.name], [6, (p) => p.mail], [8, (p) => p.ref]);
  const people = [
    { name: 'Okello James', mail: 'james.okello@example.com', ref: 'ORD-2027-004512' },
    { name: 'Nakato Ruth', mail: 'ruth22@example.com', ref: 'ORD-2027-004513' },
  ];
  const who = (q: string) => smartFilter(people, q, FIELDS).map((p) => p.name);
  assert.deepEqual(who(''), ['Okello James', 'Nakato Ruth']);
  assert.deepEqual(who('okelo'), ['Okello James']);
  assert.deepEqual(who('ruth22@ex'), ['Nakato Ruth']);
  assert.deepEqual(who('4513'), ['Nakato Ruth'], 'the last digits of a number');
  assert.deepEqual(who('ORD-2027-004512'), ['Okello James'], 'a number is never guessed');
  assert.deepEqual(who('004519'), []);
  // Nothing that the old search found is lost: the exact letters, anywhere in the text.
  for (const p of people) for (const t of [p.name, p.mail, p.ref]) for (let i = 0; i + 4 <= t.length; i++) assert.ok(who(t.slice(i, i + 4)).includes(p.name), t.slice(i, i + 4));
  // A list that grows is read again.
  people.push({ name: 'Mirembe Joy', mail: 'joy@example.com', ref: 'ORD-2027-004514' });
  assert.deepEqual(who('mirembe'), ['Mirembe Joy']);
});

test('every search bar of the application uses this search', () => {
  for (const f of ['pages/CoursesCataloguePage', 'components/courses/CourseSearchBox', 'components/educator/EducatorCoursesWorkspaceTab']) assert.match(readFileSync(`src/${f}.tsx`, 'utf8'), /searchCourses\(/, f);
  assert.equal(readFileSync('src/components/TopNavbar.tsx', 'utf8').match(/<CourseSearchBox/g)?.length, 3);
  assert.match(readFileSync('src/pages/HomePage.tsx', 'utf8'), /<CourseSearchBox/);
  const lists = [
    'pages/SportechShopPage.tsx', 'pages/SportechTalksPage.tsx', 'services/fitness/fitnessListService.ts', 'services/fitness/fitnessExercisesService.ts',
    ...['CompanyPortalView', 'NewsPortalView', 'JoinOurTeamPortalView'].map((f) => `components/innovations/${f}.tsx`),
    ...['GradingConsoleTab', 'LearningMaterialsTab'].map((f) => `components/educator/${f}.tsx`),
    ...['ShopAdminWorkspace', 'ShopHelpCenterCMS'].map((f) => `components/shop/${f}.tsx`),
    ...['CourseInteractionsTab', 'AdminDocumentationTab', 'CompanyAdminTab', 'LearnerProgressReportingTab', 'CategoriesAdminTab', 'CertificateRegistryAdminTab', 'ErrorReportsTab', 'NewsAdminTab', 'TrainingLettersPanel'].map((f) => `components/admin/${f}.tsx`),
  ];
  for (const f of lists) assert.match(readFileSync(`src/${f}`, 'utf8'), /smartFilter\(/, f);
});
