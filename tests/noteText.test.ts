import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { isNumberTable, noteRuns, noteWords, readNote, runsText, studyMinutes } from '../src/utils/noteText';
import { NOTE_PAPERS, notePages, type NoteLook } from '../src/documents/notesLayout';
import { NOTE_PICTURES } from '../src/data/notePictures';
import { PT, type Measure, type PaperPage } from '../src/documents/shapes';

const measure: Measure = (text, size) => text.length * size * PT * 0.58;
const NOTE = `A **ball**, a *net* and \`2 * 3\`.

### What you need

| Item | Number | Why it is there | Who brings it |
|---|---|---|---|
| Ball | 1 | To play with | The coach |
| Uncharacteristically-long-name | 22 | | The team |

1. Warm up.
2. Play.
   Then rest.

⚠️ **Warning.** Stop when it hurts.

**Example.** Two teams play.

> Dear coach,
>
> Thank you.`;
const LOOKS: NoteLook[] = (['normal', 'large'] as const).flatMap((size) => (['white', 'cream', 'black'] as const).map((paper) => ({ size, paper })));
const words = (pages: PaperPage[]) => pages.flatMap((p) => p.shapes.flatMap((s) => (s.kind === 'text' ? [s.text] : []))).join(' ');

test('a note is read in headings, lists, tables and boxes', () => {
  assert.deepEqual(readNote(NOTE).map((b) => b.kind), ['text', 'heading', 'table', 'list', 'box', 'box', 'quote']);
  const list = readNote(NOTE)[3];
  assert.ok(list.kind === 'list' && list.ordered && runsText(list.items[1]) === 'Play. Then rest.');
  assert.deepEqual(noteRuns('A **ball**, 2 * 3 * 4'), [{ text: 'A ' }, { text: 'ball', strong: true }, { text: ', 2 * 3 * 4' }]);
  assert.equal(noteRuns('`*.docx` and `?`').filter((r) => r.strong).length, 2);
});

test('a text without marks stays as it was typed', () => {
  assert.deepEqual(readNote('First line\nsecond line\n\nNext'), [{ kind: 'text', runs: [{ text: 'First line\nsecond line' }] }, { kind: 'text', runs: [{ text: 'Next' }] }]);
});

test('the time counts words, not marks, and is never nothing', () => {
  assert.equal(noteWords('### One two\n\n| three | four |\n|---|---|\n- **five**'), 5);
  assert.equal(studyMinutes('One'), 1);
  assert.equal(studyMinutes('word '.repeat(301)), 3);
});

test('every word of a note is in its PDF, inside the page, in every size and colour', () => {
  const long = `${NOTE}\n\n${'A sentence that goes on for a while. '.repeat(120)}\n\n${NOTE}`;
  for (const look of LOOKS) {
    const pages = notePages({ course: 'C', module: 'M', subModule: '1.1 Sub', topic: 'T', cover: { number: '1.1.1', title: 'A long name of a topic that needs more lines' }, parts: [{ number: '1.1.1.1', title: 'First', text: long }, { number: '1.1.1.2', title: 'Second', text: 'Short.' }] }, look, { measure });
    const all = words(pages);
    for (const w of ['ball', 'coach', 'hurts.', 'rest.', 'Short.', 'Number:', `${pages.length} of ${pages.length}`.slice(0, 3)]) assert.ok(all.includes(w), `${w} ${look.size}`);
    assert.equal((all.match(/while\./g) || []).length, 120);
    for (const p of pages) for (const s of p.shapes) {
      if (s.kind !== 'text') continue;
      const w = measure(s.text, s.size, s.weight);
      const left = s.align === 'center' ? s.x - w / 2 : s.align === 'right' ? s.x - w : s.x;
      assert.ok(left > 8 && left + w < p.width - 8, `"${s.text}" ${left} ${left + w} ${look.size}`);
      assert.ok(s.y > 8 && s.y < 202, `"${s.text}" at ${s.y}`);
      assert.ok(s.size >= 8, s.text);
    }
  }
});

test('the letters stand out well from every page colour', () => {
  const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  const contrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
  for (const [name, c] of Object.entries(NOTE_PAPERS)) {
    for (const back of [c.paper, c.box]) {
      assert.ok(contrast(c.ink, back) >= 12, name);
      assert.ok(contrast(c.soft, back) >= 7, name);
      assert.ok(contrast(c.accent, back) >= 5.5, `${name} ${contrast(c.accent, back)}`);
    }
    assert.ok(contrast(c.headInk, c.head) >= 12, name);
  }
});

test('every page has the logo of the academy behind the text, and both brands and the owner at the foot', () => {
  const pic = (href: string) => ({ href, width: 200, height: 200 });
  const logos = { watermark: pic('mark'), watermarkOnBlack: pic('mark-black'), innovations: { href: 'inn', width: 300, height: 150 }, education: pic('edu') };
  for (const look of LOOKS) {
    const pages = notePages({ course: 'C', module: 'M', subModule: '1.1 Sub', parts: [{ number: '1.1.1.1', title: 'First', text: 'A sentence that goes on. '.repeat(150) }] }, look, { measure, logos });
    assert.ok(pages.length > 2);
    for (const p of pages) {
      const mark = p.shapes[1];
      assert.ok(mark.kind === 'image' && mark.href === (look.paper === 'black' ? 'mark-black' : 'mark'), 'directly on the paper');
      const pictures = p.shapes.flatMap((s) => (s.kind === 'image' ? [s.href] : []));
      assert.deepEqual(pictures.slice(-2), ['inn', 'edu']);
      assert.match(words([p]), /© 20\d\d Sportech Innovations\. All rights reserved\./);
    }
  }
});

test('a table of short words and numbers stays a table, a wordy one becomes a list', () => {
  const doc = (text: string) => notePages({ course: 'C', module: 'M', subModule: 'S', parts: [{ number: '1', title: 'T', text }] }, { size: 'normal', paper: 'white' }, { measure });
  const prices = words(doc('| Item | Quantity | Price | Amount |\n|---|---|---|---|\n| Pens | 12 | 1,000 | 12,000 |\n| **Total** |  |  | **37,000** |'));
  assert.ok(!prices.includes('Quantity:') && prices.includes('37,000'));
  const long = 'many words that go on and on until the cell of the table is far too high to read';
  assert.ok(words(doc(`| Item | One | Two | Three |\n|---|---|---|---|\n| Pens | ${long} | ${long} | ${long} |`)).includes('One:'));
});

test('a piece of a worksheet keeps its columns and its lines, and no number is cut in two', () => {
  const sheet = '|  | A | B | C | D | E | F | G |\n|---|---|---|---|---|---|---|---|\n| 1 | Name | ICT | Maths | Comm. | Total | Average | Result |\n| 2 | Amina | 70 | 65 | 80 |  |  |  |';
  // Digits of ordinary letters can be wider than those of heavier letters.
  const real: Measure = (text, size, weight) => text.length * size * PT * (weight === 400 ? 0.6 : 0.54);
  for (const look of LOOKS) {
    const pages = notePages({ course: 'C', module: 'M', subModule: 'S', parts: [{ number: '1', title: 'T', text: `${sheet}\n\n| price list |  |  |\n|---|---|---|\n| item | qty | price |\n| sugar | 20 | 50000 |` }] }, look, { measure: real });
    const all = words(pages);
    assert.ok(!all.includes('Name:') && all.includes('Average') && all.includes('50000'), look.size);
    const upright = pages.flatMap((p) => p.shapes.filter((s) => s.kind === 'line' && s.x1 === s.x2));
    assert.equal(upright.length, 2 * 9 + pages.length, 'and one in the foot of every page');
    for (const p of pages) for (const s of p.shapes) if (s.kind === 'text') assert.ok(s.x + (s.align ? 0 : real(s.text, s.size, s.weight)) < p.width - 8, s.text);
  }
});

test('a table of records with many short columns stays a table', () => {
  const narrow: Measure = (text, size) => text.length * size * PT * 0.5;
  const text = '| StudentID | Name | CourseID | Course | TeacherID | Teacher | Phone |\n|---|---|---|---|---|---|---|\n| S001 | Amina | C1 | Word | T1 | Mr Kato | 0700000011 |';
  const pages = notePages({ course: 'C', module: 'M', subModule: 'S', parts: [{ number: '1', title: 'T', text }] }, { size: 'normal', paper: 'white' }, { measure: narrow });
  assert.ok(!words(pages).includes('CourseID:') && words(pages).includes('0700000011'));
  for (const p of pages) for (const s of p.shapes) if (s.kind === 'text' && s.y < 180) assert.ok(s.size >= 9 && s.x + (s.align ? 0 : narrow(s.text, s.size, s.weight)) < p.width - 8, s.text);
});

test('code stays as it was typed, line by line, on the screen and in the PDF', () => {
  const code = 'SELECT *\nFROM Students\n\n  WHERE Name LIKE "*D*" OR a|b = `x`;';
  const note = `**All:** the students\n\`\`\`\n${code}\n\`\`\`\nAfter.`;
  const blocks = readNote(note);
  assert.deepEqual(blocks.map((b) => b.kind), ['text', 'code', 'text']);
  assert.ok(blocks[1].kind === 'code' && blocks[1].lines.join('\n') === code);
  assert.deepEqual(readNote('```\nSELECT 1').map((b) => b.kind), ['code'], 'a forgotten end loses nothing');
  for (const look of LOOKS) {
    const pages = notePages({ course: 'C', module: 'M', subModule: 'S', parts: [{ number: '1', title: 'T', text: note }] }, look, { measure });
    const at = (word: string) => pages.flatMap((p) => p.shapes.flatMap((s) => (s.kind === 'text' && s.text.split(' ').includes(word) ? [s] : [])))[0];
    assert.ok(at('SELECT').y < at('FROM').y && at('FROM').y < at('WHERE').y && at('SELECT').x === at('FROM').x && at('WHERE').x > at('FROM').x);
    assert.ok(words(pages).includes('"*D*"'));
  }
});

test('the letters of the PDF have the signs that lessons use', () => {
  for (const name of ['regular', 'semibold', 'extrabold']) {
    const file = readFileSync(new URL(`../public/fonts/document-${name}.ttf`, import.meta.url));
    const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
    const table = (tag: string) => {
      for (let i = 0; i < view.getUint16(4); i += 1) if (file.toString('latin1', 12 + i * 16, 16 + i * 16) === tag) return view.getUint32(20 + i * 16);
      throw new Error(tag);
    };
    const cmap = table('cmap');
    const has = (code: number) => {
      for (let t = 0; t < view.getUint16(cmap + 2); t += 1) {
        const at = cmap + view.getUint32(cmap + 8 + t * 8);
        if (view.getUint16(at) !== 4) continue;
        const n = view.getUint16(at + 6) / 2;
        for (let s = 0; s < n; s += 1) if (code <= view.getUint16(at + 14 + s * 2)) return code >= view.getUint16(at + 16 + n * 2 + s * 2);
      }
      return false;
    };
    for (const c of '÷×−π✓₂²√≤≥→Ω«»½ᵐⁿˣʸᵖₐ⁻∝∈∉⊂∪∩∅′₁₆∧∨¬↔∫ᵀᵏᵗ∞') assert.ok(has(c.codePointAt(0)!), `${c} in ${name}`);
  }
});

test('a table of numbers stays a table on a phone, and a table of words does not', () => {
  const isNumbers = (text: string) => {
    const t = readNote(text)[0];
    return t.kind === 'table' && isNumberTable(t.head, t.rows);
  };
  assert.ok(isNumbers('| p | q | r | (p ∨ q) ∧ r |\n|---|---|---|---|\n| 0 | 0 | 1 | 0 |\n| 1 | 0 | 1 | 1 |'));
  assert.ok(isNumbers('| Test | count ≤ 4? | total after the body | count after the change |\n|---|---|---|---|\n| Start |  | 0 | 1 |\n| 1 | Yes | 1 | 2 |'));
  assert.ok(!isNumbers('| Type | Full name | Example |\n|---|---|---|\n| LAN | Local area network | A laboratory |'));
  assert.ok(!isNumbers('| Work | Pay |\n|---|---|\n| 1 | 2 |'));
  assert.ok(!isNumbers('| Organisation | Administration | Communication |\n|---|---|---|\n| 1 | 2 | 3 |'));
});

test('a picture is a block of its own, with its words counted and its file in the app', () => {
  const text = 'Look at this.\n![The **parts** of a motherboard](motherboard)\nNext line.';
  const blocks = readNote(text);
  assert.deepEqual(blocks.map((b) => b.kind), ['text', 'picture', 'text']);
  assert.ok(blocks[1].kind === 'picture' && blocks[1].name === 'motherboard' && runsText(blocks[1].caption) === 'The parts of a motherboard');
  assert.equal(noteWords(text), 10);
  for (const [name, p] of Object.entries(NOTE_PICTURES)) {
    assert.ok(/^[a-z0-9-]+$/.test(name) && existsSync(`public/note-pictures/${p.file}`), name);
    assert.ok(p.alt.length > 20, name);
    // Photos only without conditions; the drawings are ours.
    assert.ok(p.file.endsWith('.png') ? !p.source : p.source!.licence.split(' and ').every((l) => ['CC0', 'Public domain'].includes(l)), name);
  }
  assert.equal(readdirSync('public/note-pictures').length, Object.keys(NOTE_PICTURES).length);
});

test('a picture stands whole on a page of the PDF, with its words and the names of its numbers', () => {
  const filler = 'Some words to fill the page. '.repeat(40);
  for (const look of LOOKS) for (const [name, p] of Object.entries(NOTE_PICTURES)) {
    const pages = notePages({ course: 'C', module: 'M', subModule: 'S', parts: [{ number: '1', title: 'T', text: `${filler}\n\n![Caption under it](${name})\n\nAfter.` }] }, look, { measure });
    const page = pages.find((x) => x.shapes.some((s) => s.kind === 'image'))!;
    const s = page.shapes.find((x) => x.kind === 'image');
    assert.ok(s?.kind === 'image' && s.x >= 13 && s.x + s.w <= 135 && s.y > 8 && s.y + s.h < 186, `${name} ${look.size}`);
    assert.ok(Math.abs(s.w / s.h - p.width / p.height) < 0.01, name);
    assert.ok(words([page]).includes('Caption under it'), name);
    for (const t of p.parts || []) assert.ok(words([page]).includes(t.split(' ')[0]), `${t} ${look.size}`);
  }
  assert.ok(words(notePages({ course: 'C', module: 'M', subModule: 'S', parts: [{ number: '1', title: 'T', text: '![Only words](no-such-picture)' }] }, LOOKS[0], { measure })).includes('Only words'));
});
