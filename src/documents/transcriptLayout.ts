import type { IssuedTranscript, TranscriptModuleEntry } from '../types';
import { ACADEMY_CERTIFICATE_THEMES } from '../utils/certificateConfig';
import { AWARD_CLASSES, GRADES, gpaLabel } from '../utils/gradeScale';
import { OWN_DOCUMENT_NOTE, band, documentDate, logoDisc, signatures, wordmark, type DocumentExtras } from './certificateLayout';
import { INK, fitText, tinyLine, wrapText, type PaperPage, type Shape } from './shapes';

const LEFT = 12;
const WIDTH = 186;
const RIGHT = LEFT + WIDTH;
/** The table ends here at the latest: below it are the results, the grades, the signatures and the code. */
const TABLE_END = 211;
/** Where a column begins (number, code, title), has its middle (grade), or ends. */
const COL = { number: LEFT + 3, code: LEFT + 11, hours: 148, grade: 170, points: RIGHT - 4 };

/** One A4 page, standing, however long the course is: a line for each module, by semester. It shows grades and points, not the marks (owner's wish). The lines are lower when there are more of them. */
export function transcriptPages(tr: IssuedTranscript, extras: DocumentExtras): PaperPage[] {
  const { measure } = extras;
  const course = tr.courses[0];
  const theme = ACADEMY_CERTIFICATE_THEMES[course?.serviceId] || ACADEMY_CERTIFICATE_THEMES['coach-education'];
  const modules: TranscriptModuleEntry[] = course?.modules || [];
  const shapes: Shape[] = [{ kind: 'rect', x: 0, y: 0, w: 210, h: 297, fill: INK.white }];
  const text = (x: number, y: number, words: string, size: number, weight: 400 | 600 | 800, color: string, align?: 'center' | 'right') =>
    shapes.push({ kind: 'text', x, y, text: words, size, weight, color, ...(align ? { align } : {}) });

  // The head
  shapes.push(
    extras.textures?.head ? { kind: 'image', x: 8, y: 8, w: 194, h: 34, href: extras.textures.head } : { kind: 'rect', x: 8, y: 8, w: 194, h: 34, r: 6, fill: INK.milk },
    { kind: 'rect', x: 8, y: 8, w: 194, h: 34, r: 6, stroke: INK.border, line: 0.3 },
    { kind: 'rect', x: 10.5, y: 10.5, w: 189, h: 29, r: 4, stroke: INK.milkLine, line: 0.3 },
    { kind: 'circle', x: 183, y: 25, r: 13.6, stroke: INK.milkLine, line: 0.3 },
    wordmark(16, 20.5, 36, INK.black)
  );
  text(54.5, 20.5, 'Education', 8.5, 600, INK.black);
  text(16, 30, 'Academic transcript', 19, 800, INK.black);
  text(16, 35.6, theme.academyDefaultName, 8.5, 400, INK.black);
  shapes.push(...logoDisc(183, 25, 11.4, extras.logo, theme.shortCode), { kind: 'circle', x: 183, y: 25, r: 11.4, stroke: INK.blue, line: 0.5 });
  if (extras.isSample) shapes.push(...band(166, 20.5, 'Sample, not valid', INK.grey, measure));
  else if (tr.status === 'revoked') shapes.push(...band(166, 20.5, 'Cancelled, not valid', INK.red, measure));

  // Who and what
  let y = 51;
  const name = fitText(tr.studentName, WIDTH, 1, [17, 15, 13, 11], 800, measure);
  name.lines.forEach((line) => {
    text(LEFT, y, line, name.size, 800, INK.blue);
    y += 6;
  });
  const title = fitText(course?.courseTitle || tr.scopeLabel, WIDTH, 1, [12, 11, 10, 9], 800, measure);
  title.lines.forEach((line) => {
    text(LEFT, y, line, title.size, 800, INK.black);
    y += 4.8;
  });
  const hours = modules.reduce((sum, m) => sum + (m.hours || 0), 0);
  const allHours = modules.length > 0 && modules.every((m) => m.hours);
  const facts: [string, string][] = [
    ['Issued', documentDate(tr.issuedAt)],
    ['Number', tr.verificationId],
    ['Completed', [`${modules.length} ${modules.length === 1 ? 'module' : 'modules'}`, allHours && `${hours.toLocaleString('en-GB')} hours`].filter(Boolean).join(', ')],
  ];
  const factAt = [LEFT, LEFT + 42, LEFT + 130];
  facts.forEach(([label, value], i) => {
    text(factAt[i], y + 1.2, label, 6.8, 400, INK.grey);
    text(factAt[i], y + 5, value, 8.2, 600, INK.black);
  });
  y += 9;

  // The modules
  const hasCodes = modules.some((m) => m.code);
  const titleAt = hasCodes ? COL.code + 32 : COL.code;
  shapes.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: 7, r: 2.4, fill: INK.black });
  const head = (x: number, words: string, align?: 'center' | 'right') => text(x, y + 4.7, words, 7.4, 600, INK.white, align);
  if (hasCodes) head(COL.code, 'Code');
  head(titleAt, 'Module');
  if (hours) head(COL.hours, 'Hours', 'right');
  head(COL.grade, 'Grade', 'center');
  head(COL.points, 'Points', 'right');
  y += 8;

  const terms = modules.filter((m, i) => m.term && m.term !== modules[i - 1]?.term).length;
  const titles = (size: number) => modules.map((m) => fitText(m.retaken ? `${m.title} (retaken)` : m.title, (hours ? COL.hours - 10 : COL.grade - 10) - titleAt, 1, [size, size - 0.7, size - 1.4], 600, measure));
  const lineHeight = (size: number) => (TABLE_END - y) / (terms * 1.25 + titles(size).reduce((n, t) => n + t.lines.length, 0) || 1);
  // As large as the number of modules allows.
  const sizes = [9, 8.6, 8.2, 7.8, 7.4, 7, 6.6, 6.2, 5.8, 5.4, 5];
  const size = sizes.find((s) => lineHeight(s) >= s * 0.5) ?? 5;
  const step = Math.min(6.6, lineHeight(size));
  const drop = step / 2 + size * 0.125;
  const lines = titles(size);
  modules.forEach((m, i) => {
    if (m.term && m.term !== modules[i - 1]?.term) {
      const h = step * 1.25;
      shapes.push({ kind: 'rect', x: LEFT, y: y + 0.3, w: WIDTH, h: h - 0.6, r: 1.6, fill: INK.milk });
      text(COL.number, y + h / 2 + size * 0.125, m.term, size, 800, INK.blue);
      const gpa = course?.terms?.find((t) => t.term === m.term)?.gpa;
      if (typeof gpa === 'number') text(COL.points, y + h / 2 + size * 0.125, `Semester GPA ${gpa.toFixed(2)}`, size, 800, INK.black, 'right');
      y += h;
    } else if (i) shapes.push({ kind: 'line', x1: LEFT, y1: y, x2: RIGHT, y2: y, stroke: INK.border, line: 0.15 });
    const base = y + drop;
    text(COL.number, base, m.number, size, 400, INK.grey);
    if (m.code) {
      const code = fitText(m.code, 30, 1, [size - 0.8, size - 1.6, size - 2.4], 400, measure);
      text(COL.code, base, code.lines.join(' '), code.size, 400, INK.grey);
    }
    lines[i].lines.forEach((line, n) => text(titleAt, base + n * step, line, lines[i].size, 600, INK.black));
    if (m.hours) text(COL.hours, base, String(m.hours), size, 400, INK.black, 'right');
    // The letters stand exactly under each other; a plus comes after the letter.
    text(COL.grade - measure('B', size, 800) / 2, base, m.letter, size, 800, INK.black);
    text(COL.points, base, typeof m.gradePoint === 'number' ? m.gradePoint.toFixed(1) : '–', size, 600, INK.black, 'right');
    y += step * lines[i].lines.length;
  });

  // The result of the course
  y += 3;
  const results: [string, string, number][] = [
    ['Result of the course', typeof tr.overallAveragePercent === 'number' ? `Grade ${tr.overallGradeLetter}` : 'Completed', 48],
    ['Cumulative GPA (CGPA)', typeof tr.cgpa === 'number' ? gpaLabel(tr.cgpa) : 'No marks yet', 48],
    ['Class of the award', typeof tr.cgpa === 'number' ? tr.academicStanding : 'Completed', 90],
  ];
  shapes.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: 14, r: 3.5, fill: INK.milk, stroke: INK.border, line: 0.25 });
  let left = LEFT + 4;
  results.forEach(([label, value, width], i) => {
    if (i) shapes.push({ kind: 'line', x1: left - 4, y1: y + 3, x2: left - 4, y2: y + 11, stroke: INK.border, line: 0.25 });
    text(left, y + 5.4, label, 7, 400, INK.grey);
    const v = fitText(value, width - 6, 1, [11, 10, 9, 8, 7], 800, measure);
    text(left, y + 10.8, v.lines.join(' '), v.size, 800, INK.black);
    left += width;
  });

  // What the grades mean
  y = 231;
  const first = 18;
  const cell = (WIDTH - first) / GRADES.length;
  shapes.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: 13.6, r: 2.4, stroke: INK.border, line: 0.2 });
  ['Grade', 'Points', 'Range'].forEach((label, n) => text(LEFT + 3, y + 4.2 + n * 3.8, label, 6.8, 400, INK.grey));
  GRADES.forEach((g, i) => {
    const x = LEFT + first + cell * (i + 0.5);
    shapes.push({ kind: 'line', x1: x - cell / 2, y1: y + 1.8, x2: x - cell / 2, y2: y + 11.8, stroke: INK.border, line: 0.2 });
    text(x, y + 4.2, g.grade, 7.6, 800, INK.black, 'center');
    text(x, y + 8, g.points.toFixed(1), 7, 600, INK.black, 'center');
    text(x, y + 11.8, g.grade === 'F' ? 'below 50%' : `${g.from}–${g.to}%`, 6.6, 400, INK.grey, 'center');
  });
  y += 17.2;
  wrapText(
    `${modules.some((m) => m.letter === 'P') ? 'P: completed, without a mark. ' : ''}${course?.terms?.length ? 'The GPA is the average of the points; longer modules count more. ' : ''}Class by CGPA: ${AWARD_CLASSES.map((c) => `${c.name.replace(/ \(.*/, '')} from ${c.from.toFixed(2)}`).join('; ')}.`,
    WIDTH, 6.6, 400, measure
  ).forEach((line) => {
    text(LEFT, y, line, 6.6, 400, INK.grey);
    y += 3;
  });

  // Who signs, and the code
  shapes.push(...signatures(LEFT, 270.5, 138, extras));
  if (extras.qr) {
    shapes.push(
      { kind: 'rect', x: 174, y: 254, w: 24, h: 24, r: 2.6, fill: INK.white, stroke: INK.border, line: 0.25 },
      { kind: 'image', x: 175.2, y: 255.2, w: 21.6, h: 21.6, href: extras.qr }
    );
    text(171, 266.8, 'Scan to check', 7, 600, INK.black, 'right');
  }

  // The foot
  shapes.push({ kind: 'line', x1: LEFT, y1: 282.5, x2: RIGHT, y2: 282.5, stroke: INK.border, line: 0.25 });
  text(LEFT, 286.6, OWN_DOCUMENT_NOTE, 6.4, 400, INK.grey);
  text(LEFT, 289.8, `Check it at ${extras.site} with the number ${tr.verificationId}.`, 6.4, 600, INK.grey);
  shapes.push(tinyLine(tr.verificationId, LEFT, 292, WIDTH, INK.grey, measure));
  return [{ width: 210, height: 297, shapes }];
}
