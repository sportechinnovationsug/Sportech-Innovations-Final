// A learner pays for a whole module, opens any module they have, and follows the order inside it (owner's wish, 30 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkRequest, lockedModules, moduleFee, payableModuleOf, payableModules, shownModules, wholeModules } from '../src/utils/modulePayment';
import { computeUnitOrderSummary, getEnrolmentUnitAccess, isOwnedUnitSequentiallyUnlocked, modulePriceError, readPrice, typedModulePrices } from '../src/utils/unitPricing';
import { groupUnitsByYearAndSemester, onlyShown } from '../src/utils/academicStructure';
import type { CourseModule, Enrolment, Lesson, Progress } from '../src/types';

const mod = (id: string, direct = false): CourseModule => ({ id, title: id, year: 'Year 1', semester: 'Semester 1', direct });
const course = { isFree: false, priceUgx: 100000, priceUsd: 0, modules: [mod('lit'), mod('math'), mod('project', true)] };
const unit = (id: string, moduleId?: string) => ({ id, title: id, moduleId, year: 'Year 1', semester: 'Semester 1' }) as Lesson;
const units = [unit('l1', 'lit'), unit('l2', 'lit'), unit('m1', 'math'), unit('m2', 'math'), unit('p', 'project')];
const enrolment = (paidUnitIds?: string[]) => ({ status: 'active', accessScope: paidUnitIds ? 'partial_units' : 'full', paidUnitIds }) as Enrolment;
const done = (...ids: string[]) => ids.map((lessonId) => ({ lessonId, completionStatus: 'completed' })) as Progress[];
const open = (list: Lesson[], progress: Progress[], e: Enrolment | null) =>
  list.filter((_, i) => { const r = isOwnedUnitSequentiallyUnlocked(i, list, progress, e); return r.isOwned && r.isSequentiallyUnlocked; }).map((u) => u.id);

test('every module of the course can be started, and only its sub-modules wait for each other', () => {
  assert.deepEqual(open(units, [], enrolment()), ['l1', 'm1', 'p']);
  assert.deepEqual(open(units, done('m1'), enrolment()), ['l1', 'm1', 'm2', 'p']);
  assert.equal(isOwnedUnitSequentiallyUnlocked(3, units, [], enrolment()).blockingUnitIndex, 2);
  assert.deepEqual(open(units, [], null), []);
  assert.deepEqual(open([unit('a'), unit('b')], [], enrolment()), ['a', 'b']);
});

test('a paid module opens, the other modules do not', () => {
  assert.deepEqual(open(units, done('m1'), enrolment(['m1', 'm2'])), ['m1', 'm2']);
  // A sub-module added to the module after paying belongs to the learner too.
  assert.ok(getEnrolmentUnitAccess(enrolment(['m1']), units).ownedUnitIds.has('m2'));
  assert.ok(!getEnrolmentUnitAccess(enrolment(['m1']), units).ownedUnitIds.has('l1'));
});

test('an order holds whole modules', () => {
  const modules = payableModules(units, course);
  assert.deepEqual(modules.map((m) => m.title), ['Module 1: lit', 'Module 2: math', 'Module 3: project']);
  assert.deepEqual(wholeModules(['l2'], modules, new Set()), ['l1', 'l2']);
  assert.deepEqual(wholeModules(['l2', 'p'], modules, new Set(['p'])), ['l1', 'l2']);
  assert.deepEqual(lockedModules(modules, new Set(['l1', 'l2'])).map((m) => m.id), ['math', 'project']);
  assert.equal(payableModuleOf('m2', modules)?.id, 'math');
  assert.deepEqual(payableModules([unit('a'), unit('b')], {}).map((m) => m.title), ['Module 1: a', 'Module 2: b']);
});

test('the module prices add up to the course price', () => {
  const modules = payableModules(units, course);
  const fees = modules.map((m) => moduleFee(m, course, units, new Set()).amountUgx);
  assert.deepEqual(fees, [40000, 40000, 20000]);
  // The last module costs what is left, and completes the course.
  const last = computeUnitOrderSummary(course, 'selected_units', ['p'], units, new Set(['l1', 'l2', 'm1', 'm2']));
  assert.deepEqual([last.amountUgx, last.willCompleteFullCourse], [20000, true]);
});

test('typed module prices are the prices, and the course costs their sum', () => {
  const typed = { ...course, priceUgx: 95000, modules: [{ ...mod('lit'), priceUgx: 50000 }, { ...mod('math'), priceUgx: 33000 }, { ...mod('project', true), priceUgx: 12000 }] };
  const order = (ids: string[], owned: string[] = [], mode: 'full' | 'selected_units' = 'selected_units') => computeUnitOrderSummary(typed, mode, ids, units, new Set(owned));
  assert.deepEqual(payableModules(units, typed).map((m) => moduleFee(m, typed, units, new Set()).amountUgx), [50000, 33000, 12000]);
  assert.equal(order(['m1', 'm2', 'p']).amountUgx, 45000);
  assert.deepEqual([order([], [], 'full').amountUgx, order([], [], 'full').percentageToPay], [95000, 100]);
  assert.deepEqual([order([], ['l1', 'l2'], 'full').amountUgx, order([], ['l1', 'l2'], 'full').willCompleteFullCourse], [45000, true]);
  assert.equal(order(units.map((u) => u.id)).amountUgx, 95000);
  assert.equal(computeUnitOrderSummary({ ...typed, isFree: true }, 'full', [], units, new Set()).amountUgx, 0);
  // One price missing: the shares of the course fee count until it is typed.
  assert.equal(typedModulePrices({ modules: [{ ...mod('a'), priceUgx: 5000 }, mod('b')] }), null);
});

test('a price is a whole number of shillings', () => {
  assert.deepEqual(['50,000', 'UGX 50 000', '50000', '1.5', '', 'abc'].map(readPrice), [50000, 50000, 50000, null, null, null]);
  assert.deepEqual(['999', '1000', '5,000,000', '5,000,001', ''].map(modulePriceError), [true, false, false, true, true]);
});

test('a payment is confirmed by the prices of the course, not by what the request says', () => {
  const typed = { ...course, priceUgx: 95000, modules: [{ ...mod('lit'), priceUgx: 50000 }, { ...mod('math'), priceUgx: 33000 }, { ...mod('project', true), priceUgx: 12000 }] };
  const asks = (order: object, more: object = {}) => ({ id: 'e', status: 'pending_payment', paymentOrders: [{ id: 'o', status: 'requested', scope: 'partial_units', unitIds: [], amountUgx: 0, ...order }], ...more }) as unknown as Enrolment;
  const fair = checkRequest(asks({ unitIds: ['l1', 'l2', 'p'], amountUgx: 62000 }), typed, units)!;
  assert.deepEqual([fair.amountUgx, fair.differs, fair.scope, fair.whole], [62000, false, 'partial_units', false]);
  assert.deepEqual(fair.modules, [{ title: 'Module 1: lit', priceUgx: 50000 }, { title: 'Module 3: project', priceUgx: 12000 }]);
  // Changed in the browser: another amount, or only one part of a module.
  const cheap = checkRequest(asks({ scope: 'full', unitIds: ['l1'], amountUgx: 1 }), typed, units)!;
  assert.deepEqual([cheap.amountUgx, cheap.requestedUgx, cheap.differs, cheap.whole, cheap.unitIds.length], [95000, 1, true, true, 5]);
  assert.deepEqual(checkRequest(asks({ unitIds: ['m1'], amountUgx: 33000 }), typed, units)!.unitIds, ['m1', 'm2']);
  // What the learner already has is not charged again; the last module completes the course.
  const last = checkRequest(asks({ scope: 'full', unitIds: ['p'], amountUgx: 12000 }, { status: 'active', accessScope: 'partial_units', paidUnitIds: ['l1', 'l2', 'm1', 'm2'] }), typed, units)!;
  assert.deepEqual([last.amountUgx, last.scope, last.whole, last.differs], [12000, 'full', false, false]);
  // Hidden drafts are not part of it, and nothing to open means nothing to confirm.
  const draft = { ...unit('l3', 'lit'), publicationStatus: 'draft' } as Lesson;
  assert.deepEqual(checkRequest(asks({ unitIds: ['l1', 'l3'], amountUgx: 50000 }), typed, [...units, draft])!.unitIds, ['l1', 'l2']);
  assert.equal(checkRequest(asks({ unitIds: ['gone'] }), typed, units), null);
  assert.equal(checkRequest(asks({ unitIds: ['l1'] }), typed, []), null);
  assert.equal(checkRequest({ id: 'e', status: 'active', paymentOrders: [] } as unknown as Enrolment, typed, units), null);
});

test('a paid course shows what is inside step by step (owner, 31 Dec 2026)', () => {
  const modules = payableModules(units, course);
  const see = (e: Enrolment | null, c = course, staff = false) =>
    shownModules(modules, c, e, getEnrolmentUnitAccess(e, units).ownedUnitIds, staff).map((m) => m.label);
  assert.deepEqual(see(null), []);
  assert.deepEqual(see({ ...enrolment(['l1']), status: 'pending_payment' } as Enrolment), []);
  assert.deepEqual(see(enrolment(['l1', 'l2'])), ['Module 1', 'Module 2']);
  assert.deepEqual(see(enrolment(['l1', 'l2', 'm1', 'm2'])), ['Module 1', 'Module 2', 'Module 3']);
  // Bought out of order in the past: the first one that is missing comes next.
  assert.deepEqual(see(enrolment(['p'])), ['Module 1', 'Module 3']);
  // The whole course, a free course and staff: everything.
  assert.equal(see(enrolment()).length, 3);
  assert.equal(see(null, { ...course, isFree: true }).length, 3);
  assert.equal(see(null, course, true).length, 3);
});

test('hiding parts keeps the numbers and drops empty semesters', () => {
  const late = { ...unit('z', 'late'), semester: 'Semester 2' } as Lesson;
  const c = { ...course, modules: [...course.modules, { ...mod('late'), semester: 'Semester 2' }] };
  const all = groupUnitsByYearAndSemester([...units, late], c);
  const left = onlyShown(all, new Set(['m1', 'm2']));
  assert.deepEqual(left.map((y) => y.semesters.map((s) => s.modules.map((m) => [m.number, m.units.map((u) => `${u.number}@${u.globalIndex}`)]))), [[[['2', ['2.1@2', '2.2@3']]]]]);
  assert.deepEqual(onlyShown(all, new Set()), []);
});
