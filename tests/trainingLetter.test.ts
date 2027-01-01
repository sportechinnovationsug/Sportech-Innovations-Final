import { test } from 'node:test';
import assert from 'node:assert/strict';
import { trainingLetterPages, type TrainingLetter } from '../src/documents/trainingLetterLayout';
import { PT, type Measure } from '../src/documents/shapes';

const measure: Measure = (text, size) => text.length * size * PT * 0.58;
const letter: TrainingLetter = {
  number: 'SPT-COD-SAMPLE00-000000000000', issuedAt: '2027-04-02T08:00:00Z', status: 'active', studentName: 'Auma Grace Nakato', courseTitle: 'ICT', serviceId: 'code-academy',
  moduleTitle: 'Industrial Training I', moduleCode: 'NCITM134', workplace: 'Rwenzori Computer Centre', town: 'Kasese', from: '2027-06-07T08:00:00Z', until: '2027-07-16T08:00:00Z',
  weeks: 6, hours: 240, studied: ['Computer Literacy', 'Computer Networking'], email: 'office@example.com',
};
const pages = (change: Partial<TrainingLetter> = {}) => trainingLetterPages({ ...letter, ...change }, { measure, site: 'example.com', signers: [], logo: null, qr: 'data:image/png;base64,AAAA' });
const words = (p: ReturnType<typeof pages>[number]) => p.shapes.flatMap((s) => (s.kind === 'text' ? [s.text] : [])).join(' ');

test('the letter has two pages: what Sportech asks, and the answer of the workplace', () => {
  const [one, two] = pages().map(words);
  assert.match(one, /Rwenzori Computer Centre Kasese/);
  assert.match(one, /7 June 2027 to 16 July 2027/);
  assert.match(one, /40 of the 100 marks/);
  assert.match(two, /only when the learner is under 18/);
  for (const page of [one, two]) assert.match(page, /example\.com with the number SPT-COD-SAMPLE00/);
  assert.match(words(pages({ workplace: '', town: '' })[0]), /To the manager of the workplace/);
  assert.match(words(pages({ status: 'revoked' })[0]), /Cancelled, not valid/);
});

test('long names stay on the page', () => {
  for (const p of pages({ studentName: 'Nabukeera Nantongo Kyomuhendo Elizabeth Margaret Namubiru', workplace: 'Kabarole District Local Government Headquarters, Department of Information and Communication Technology' })) {
    for (const s of p.shapes) {
      if (s.kind !== 'text') continue;
      const w = measure(s.text, s.size, s.weight);
      const left = s.align === 'center' ? s.x - w / 2 : s.align === 'right' ? s.x - w : s.x;
      assert.ok(left > 5 && left + w < 206 && s.y < 294, `"${s.text}" sticks out`);
    }
  }
});
