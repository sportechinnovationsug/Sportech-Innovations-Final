import type { IssuedTranscript, TranscriptModuleEntry } from '../types';
import { ACADEMY_CERTIFICATE_THEMES } from '../utils/certificateConfig';
import { TRANSCRIPT_GRADING_LEGEND } from '../utils/transcriptConfig';
import { OWN_DOCUMENT_NOTE, band, documentDate, logoDisc, signatures, wordmark, type DocumentExtras } from './certificateLayout';
import { INK, fitText, tinyLine, wrapText, type PaperPage, type Shape } from './shapes';
import { gpaLabel } from '../utils/gradeScale';

const LEFT = 12;
const WIDTH = 186;
const BOTTOM = 278;
/** Where the columns end or begin. */
const COL = { title: LEFT + 12, percent: 160, grade: 176, points: 194 };

/** A4 pages, standing. The modules by semester, each with its parts, its mark, grade and grade points. */
export function transcriptPages(tr: IssuedTranscript, extras: DocumentExtras): PaperPage[] {
  const { measure } = extras;
  const course = tr.courses[0];
  const theme = ACADEMY_CERTIFICATE_THEMES[course?.serviceId] || ACADEMY_CERTIFICATE_THEMES['coach-education'];
  const pages: Shape[][] = [];
  let shapes: Shape[] = [];
  let y = 0;

  const tableHead = () => {
    shapes.push(
      { kind: 'rect', x: LEFT, y, w: WIDTH, h: 8, r: 3, fill: INK.black },
      { kind: 'text', x: LEFT + 4, y: y + 5.4, text: 'Module', size: 8, weight: 600, color: INK.white },
      { kind: 'text', x: COL.percent, y: y + 5.4, text: 'Mark', size: 8, weight: 600, color: INK.white, align: 'right' },
      { kind: 'text', x: COL.grade, y: y + 5.4, text: 'Grade', size: 8, weight: 600, color: INK.white, align: 'right' },
      { kind: 'text', x: COL.points, y: y + 5.4, text: 'Points', size: 8, weight: 600, color: INK.white, align: 'right' }
    );
    y += 11;
  };
  const newPage = () => {
    shapes = [{ kind: 'rect', x: 0, y: 0, w: 210, h: 297, fill: INK.white }];
    pages.push(shapes);
    if (pages.length > 1) {
      shapes.push(
        wordmark(LEFT, 16.5, 32, INK.black),
        { kind: 'text', x: LEFT + WIDTH, y: 16.5, text: `Academic transcript of ${tr.studentName}`, size: 8, weight: 600, color: INK.grey, align: 'right' }
      );
      y = 22;
    }
  };
  /** Goes on a new page when this height does not fit any more. */
  const room = (height: number, head = false) => {
    if (y + height <= BOTTOM) return;
    newPage();
    if (head) tableHead();
  };

  newPage();
  // The head
  shapes.push(
    extras.textures?.head ? { kind: 'image', x: 8, y: 8, w: 194, h: 47, href: extras.textures.head } : { kind: 'rect', x: 8, y: 8, w: 194, h: 47, r: 7, fill: INK.milk },
    { kind: 'rect', x: 8, y: 8, w: 194, h: 47, r: 7, stroke: INK.border, line: 0.3 },
    { kind: 'rect', x: 11, y: 11, w: 188, h: 41, r: 4.5, stroke: INK.milkLine, line: 0.3 },
    { kind: 'circle', x: 181, y: 31.5, r: 17, stroke: INK.milkLine, line: 0.3 },
    wordmark(18, 23.5, 42, INK.black),
    { kind: 'text', x: 62.5, y: 23.5, text: 'Education', size: 9.5, weight: 600, color: INK.black },
    { kind: 'text', x: 18, y: 36.5, text: 'Academic transcript', size: 23, weight: 800, color: INK.black },
    { kind: 'text', x: 18, y: 43.5, text: theme.academyDefaultName, size: 9.5, weight: 400, color: INK.black },
    ...logoDisc(181, 31.5, 14, extras.logo, theme.shortCode),
    { kind: 'circle', x: 181, y: 31.5, r: 14, stroke: INK.blue, line: 0.6 }
  );
  if (extras.isSample) shapes.push(...band(160, 27, 'Sample, not valid', INK.grey, measure));
  else if (tr.status === 'revoked') shapes.push(...band(160, 27, 'Cancelled, not valid', INK.red, measure));

  // Who and what
  y = 67;
  const name = fitText(tr.studentName, WIDTH, 1, [21, 19, 17, 15], 800, measure);
  name.lines.forEach((text) => {
    shapes.push({ kind: 'text', x: LEFT, y, text, size: name.size, weight: 800, color: INK.blue });
    y += 7.5;
  });
  const title = fitText(course?.courseTitle || tr.scopeLabel, WIDTH, 2, [13, 12, 11], 800, measure);
  title.lines.forEach((text) => {
    shapes.push({ kind: 'text', x: LEFT, y, text, size: title.size, weight: 800, color: INK.black });
    y += 5.6;
  });
  shapes.push({ kind: 'text', x: LEFT, y: y + 0.4, text: `Issued ${documentDate(tr.issuedAt)}. Number ${tr.verificationId}`, size: 8.5, weight: 400, color: INK.grey });
  y += 5;

  const modules: TranscriptModuleEntry[] = course?.modules || [];
  const facts: [string, string][] = [
    ['Result of the course', typeof tr.overallAveragePercent === 'number' ? `${tr.overallAveragePercent}%, grade ${tr.overallGradeLetter}` : 'Completed'],
    ['Grade point average', typeof tr.cgpa === 'number' ? gpaLabel(tr.cgpa) : 'No marks yet'],
    ['Class', typeof tr.cgpa === 'number' ? tr.academicStanding : 'Completed'],
    ['Completed', `${modules.length} ${modules.length === 1 ? 'module' : 'modules'}, ${tr.completedUnitsTotal} parts`],
  ];
  shapes.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: 17, r: 4.5, fill: INK.milk, stroke: INK.border, line: 0.25 });
  const cell = WIDTH / facts.length;
  facts.forEach(([label, value], i) => {
    const left = LEFT + 4.5 + i * cell;
    if (i) shapes.push({ kind: 'line', x1: left - 4.5, y1: y + 4, x2: left - 4.5, y2: y + 13, stroke: INK.border, line: 0.25 });
    shapes.push({ kind: 'text', x: left, y: y + 6.6, text: label, size: 7.4, weight: 400, color: INK.grey });
    const v = fitText(value, cell - 7, 1, [10, 9, 8, 7.2, 6.6], 800, measure);
    shapes.push({ kind: 'text', x: left, y: y + 12.2, text: v.lines.join(' '), size: v.size, weight: 800, color: INK.black });
  });
  y += 22;

  // The modules
  tableHead();
  let term = '';
  modules.forEach((m, index) => {
    const titleLines = wrapText(m.title, COL.percent - 14 - COL.title, 9.5, 800, measure);
    // A project has one part with the same name: that says nothing new.
    const parts = (m.parts || []).filter((p, _i, all) => all.length > 1 || p.title !== m.title);
    const partText = parts.map((p) => `${p.number}\u00A0${p.title}${typeof p.percent === 'number' ? ` (${p.percent}%)` : ''}`).join(', ');
    const partLines = partText ? wrapText(partText, COL.percent - 14 - COL.title, 7.4, 400, measure) : [];
    const height = 2 + titleLines.length * 4.2 + (m.code ? 3.4 : 0) + partLines.length * 3.3 + 2.4;
    const newTerm = Boolean(m.term && m.term !== term);
    room(height + (newTerm ? 9 : 0), true);
    if (newTerm) {
      term = m.term!;
      shapes.push({ kind: 'text', x: LEFT, y: y + 4.4, text: term, size: 9, weight: 800, color: INK.blue });
      y += 7;
    }
    const base = y + 4.2;
    shapes.push({ kind: 'text', x: LEFT, y: base, text: m.number, size: 9.5, weight: 800, color: INK.grey });
    let line = base;
    titleLines.forEach((text) => {
      shapes.push({ kind: 'text', x: COL.title, y: line, text, size: 9.5, weight: 800, color: INK.black });
      line += 4.2;
    });
    if (m.code) {
      shapes.push({ kind: 'text', x: COL.title, y: line - 0.3, text: m.code, size: 7.4, weight: 600, color: INK.grey });
      line += 3.4;
    }
    partLines.forEach((text) => {
      shapes.push({ kind: 'text', x: COL.title, y: line - 0.3, text, size: 7.4, weight: 400, color: INK.grey });
      line += 3.3;
    });
    const right = (at: number, text: string) => shapes.push({ kind: 'text', x: at, y: base, text, size: 9.5, weight: 800, color: INK.black, align: 'right' });
    right(COL.percent, typeof m.percent === 'number' ? `${m.percent}%` : '–');
    right(COL.grade, m.letter);
    right(COL.points, typeof m.gradePoint === 'number' ? m.gradePoint.toFixed(2) : '–');
    y += height;
    if (index < modules.length - 1) shapes.push({ kind: 'line', x1: LEFT, y1: y - 0.6, x2: LEFT + WIDTH, y2: y - 0.6, stroke: INK.border, line: 0.2 });
  });

  // The end: the grades, the signatures and the code stay together
  room(51);
  y += 5;
  shapes.push({ kind: 'text', x: LEFT, y, text: 'Grades', size: 8.5, weight: 800, color: INK.black });
  y += 4;
  wrapText(
    `${TRANSCRIPT_GRADING_LEGEND.map((g) => (g.grade === 'P' ? 'P: completed, without a mark' : `${g.grade}: ${g.range}, ${g.points} points`)).join('. ')}. In the result and the grade point average, longer modules count more.`,
    WIDTH, 7.4, 400, measure
  ).forEach((text) => {
    shapes.push({ kind: 'text', x: LEFT, y, text, size: 7.4, weight: 400, color: INK.grey });
    y += 3.4;
  });
  const signY = y + 24;
  shapes.push(...signatures(LEFT, signY, 138, extras));
  if (extras.qr) {
    shapes.push(
      { kind: 'rect', x: 170, y: y + 3, w: 28, h: 28, r: 3, fill: INK.white, stroke: INK.border, line: 0.25 },
      { kind: 'image', x: 171.5, y: y + 4.5, w: 25, h: 25, href: extras.qr },
      { kind: 'text', x: 184, y: y + 35, text: 'Scan to check', size: 7.4, weight: 600, color: INK.black, align: 'center' }
    );
  }

  pages.forEach((page, i) => {
    page.push(
      { kind: 'line', x1: LEFT, y1: 282.5, x2: LEFT + WIDTH, y2: 282.5, stroke: INK.border, line: 0.25 },
      { kind: 'text', x: LEFT, y: 286.6, text: OWN_DOCUMENT_NOTE, size: 6.4, weight: 400, color: INK.grey },
      { kind: 'text', x: LEFT, y: 289.8, text: `Check it at ${extras.site} with the number ${tr.verificationId}.`, size: 6.4, weight: 600, color: INK.grey },
      { kind: 'text', x: LEFT + WIDTH, y: 289.8, text: `Page ${i + 1} of ${pages.length}`, size: 7, weight: 600, color: INK.black, align: 'right' },
      tinyLine(tr.verificationId, LEFT, 292, WIDTH, INK.grey, measure)
    );
  });
  return pages.map((list) => ({ width: 210, height: 297, shapes: list }));
}
