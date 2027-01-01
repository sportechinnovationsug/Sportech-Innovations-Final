import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SUPERVISOR_MARKS, logbookPages, skillsListPages, supervisorFormPages, workingDays } from '../src/documents/trainingPapersLayout';
import type { TrainingLetter } from '../src/documents/trainingLetterLayout';
import { PT, type Measure, type PaperPage } from '../src/documents/shapes';
import { lastTrainingDay } from '../src/services/trainingLetterService';
import { TRAINING_MARKING } from '../src/utils/moduleProjects';

const measure: Measure = (text, size) => text.length * size * PT * 0.52;
const extras = { measure, site: 'example.com', signers: [], logo: null };
const letter: TrainingLetter = {
  id: 'SPT-COD-SAMPLE00-000000000000', number: 'SPT-COD-SAMPLE00-000000000000', issuedAt: '2027-04-02T08:00:00Z', status: 'active', studentName: 'Auma Grace Nakato', courseTitle: 'ICT', serviceId: 'code-academy',
  moduleTitle: 'Industrial Training I', workplace: 'Rwenzori Computer Centre', town: 'Kasese', from: '2027-06-07', until: '2027-07-16', weeks: 6, hours: 240, studied: [],
};
const words = (p: PaperPage) => p.shapes.flatMap((s) => (s.kind === 'text' ? [s.text] : [])).join(' ');

test('the form asks for the same marks as the marking sheet of the workplace', () => {
  const sheet = TRAINING_MARKING.filter((l) => l.by?.includes('workplace'));
  assert.deepEqual(SUPERVISOR_MARKS.map((g) => [g.name, g.rows.reduce((n, r) => n + r[1], 0)]), sheet.map((l) => [l.name, l.marks]));
});

test('the last of the thirty working days is the last day of the letter', () => {
  for (let d = 7; d <= 13; d += 1) {
    const from = `2027-06-${String(d).padStart(2, '0')}`;
    assert.equal(workingDays(from, 30).at(-1), lastTrainingDay(from), from);
  }
});

test('the logbook has a cover and a page for each week, with its dates', () => {
  const pages = logbookPages(letter, extras).map(words);
  assert.equal(pages.length, 7);
  assert.match(pages[1], /Monday 7 June .*Friday 11 June/);
  assert.match(pages[6], /week 6.*Friday 16 July/);
});

test('the list of skills fits the training', () => {
  assert.match(words(skillsListPages(letter, extras)[0]), /Clean and check a computer/);
  assert.match(words(skillsListPages({ ...letter, moduleTitle: 'Industrial Training II' }, extras)[0]), /Change or make a web page/);
});

test('long names stay on every page', () => {
  const long = { ...letter, studentName: 'Nabukeera Nantongo Kyomuhendo Elizabeth Margaret Namubiru Ssekandi', workplace: 'Kabarole District Local Government Headquarters, Department of Information and Communication Technology', town: 'Fort Portal Tourism City' };
  for (const p of [...supervisorFormPages(long, { email: 'office@example.com', phone: '0700 000000' }, extras), ...logbookPages(long, extras), ...skillsListPages(long, extras)]) {
    for (const s of p.shapes) {
      if (s.kind === 'text') {
        const w = measure(s.text, s.size, s.weight);
        const left = s.align === 'center' ? s.x - w / 2 : s.align === 'right' ? s.x - w : s.x;
        assert.ok(left > 5 && left + w < 206 && (s.y < 277.5 || s.y > 281), `"${s.text}" sticks out`);
      }
      if (s.kind === 'rect' && s.y > 20) assert.ok(s.y + s.h < 277.9, `a box ends at ${s.y + s.h}`);
    }
  }
});
