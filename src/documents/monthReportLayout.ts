import { dayName, difference, groupsFor, monthName, reportValue, type MonthReport } from '../utils/reports';
import { wordmark } from './certificateLayout';
import { NOTE_PAPERS } from './notesLayout';
import { INK, PT, wrapText, type FontWeight, type Measure, type PaperPage, type Picture, type Shape, type Textures } from './shapes';

const LEFT = 16;
const RIGHT = 194;
/** The right edges of the two columns of numbers and of the difference. */
const COLUMNS = [122, 152, RIGHT];
const BOTTOM = 270;

/** The month report on A4, with the head and the foot of the other Sportech papers. */
export function monthReportPages(r: MonthReport, extras: { measure: Measure; logo?: Picture | null; textures?: Textures; madeOn: string; site: string }): PaperPage[] {
  const pages: PaperPage[] = [];
  const title = `Report for ${monthName(r.month)}`;
  const soft = NOTE_PAPERS.white.soft;
  let shapes: Shape[] = [];
  let y = 0;
  const text = (x: number, at: number, words: string, size: number, weight: FontWeight, color: string, align?: 'center' | 'right') => shapes.push({ kind: 'text', x, y: at, text: words, size, weight, color, ...(align ? { align } : {}) });
  const startPage = () => {
    shapes = [{ kind: 'rect', x: 0, y: 0, w: 210, h: 297, fill: INK.white }];
    shapes.push(
      extras.textures?.head ? { kind: 'image', x: 8, y: 8, w: 194, h: 34, href: extras.textures.head } : { kind: 'rect', x: 8, y: 8, w: 194, h: 34, r: 6, fill: INK.milk },
      { kind: 'rect', x: 8, y: 8, w: 194, h: 34, r: 6, stroke: NOTE_PAPERS.white.line, line: 0.35 },
      wordmark(LEFT, 17.4, 34, INK.black)
    );
    text(LEFT + 36.5, 17.4, 'Innovations', 9.5, 600, INK.black);
    text(LEFT, 30, title, 18, 800, INK.black);
    text(LEFT, 36.6, r.running ? `This month is not over. Numbers until ${dayName(r.until)}.` : r.before ? 'Compared with the month before' : 'The first month with numbers', 9, 400, soft);
    shapes.push({ kind: 'line', x1: LEFT, y1: 278, x2: RIGHT, y2: 278, stroke: NOTE_PAPERS.white.accent, line: 0.5 });
    if (extras.logo) { const k = Math.min(18 / extras.logo.width, 8 / extras.logo.height); shapes.push({ kind: 'image', x: LEFT, y: 285 - (extras.logo.height * k) / 2, w: extras.logo.width * k, h: extras.logo.height * k, href: extras.logo.href }); }
    text(RIGHT, 283, `Made on ${dayName(extras.madeOn)} in the Monitoring Centre. For Sportech only.`, 8, 400, soft, 'right');
    text(RIGHT, 287.4, `${extras.site}   © ${extras.madeOn.slice(0, 4)} Sportech Innovations. All rights reserved.`, 8, 400, soft, 'right');
    y = 52;
    pages.push({ width: 210, height: 297, shapes, name: title });
  };
  const room = (needed: number) => { if (y + needed > BOTTOM) startPage(); };
  startPage();

  // Who reads the numbers needs the names of the columns once.
  text(COLUMNS[0], y, r.running ? 'So far' : 'This month', 8.5, 600, soft, 'right');
  if (r.before) { text(COLUMNS[1], y, 'Month before', 8.5, 600, soft, 'right'); text(COLUMNS[2], y, 'Difference', 8.5, 600, soft, 'right'); }
  groupsFor(r.now).forEach((g, i) => {
    y += i ? 4.4 : 0;
    room(8 + g.lines.length * 6.5);
    text(LEFT, y, g.title, 12.5, 800, INK.black);
    y += 2.6;
    g.lines.forEach((l) => {
      shapes.push({ kind: 'line', x1: LEFT, y1: y, x2: RIGHT, y2: y, stroke: INK.border, line: 0.2 });
      y += 4.6;
      text(LEFT, y, l.label, 10, 400, INK.black);
      text(COLUMNS[0], y, reportValue(l.id, r.now[l.id]), 10, 800, r.now[l.id] === undefined ? soft : INK.black, 'right');
      if (r.before) { text(COLUMNS[1], y, reportValue(l.id, r.before[l.id]), 10, 400, soft, 'right'); text(COLUMNS[2], y, difference(l.id, r.now[l.id], r.before[l.id]), 10, 600, INK.black, 'right'); }
      y += 1.9;
    });
    y += 2.6;
  });
  if (r.now.visitsSince) { y += 1; text(LEFT, y, `Visits are counted since ${dayName(r.now.visitsSince)}.`, 9, 400, soft); y += 5; }

  const parts: [string, MonthReport['diary']][] = [['Incidents', r.diary.filter((d) => d.kind === 'incident')], ['Changes', r.diary.filter((d) => d.kind === 'change')]];
  parts.forEach(([name, lines]) => {
    if (!lines.length) return;
    y += 4.4;
    room(14);
    text(LEFT, y, name, 12.5, 800, INK.black);
    y += 2.6;
    lines.forEach((d) => {
      const wrapped = wrapText(d.title, 100, 10, 400, extras.measure);
      const high = wrapped.length * 10 * PT * 1.4 + 1.9;
      room(high);
      shapes.push({ kind: 'line', x1: LEFT, y1: y, x2: RIGHT, y2: y, stroke: INK.border, line: 0.2 });
      text(LEFT, y + 4.9, dayName(d.day), 10, 600, INK.black);
      wrapped.forEach((line, n) => text(56, y + 4.9 + n * 10 * PT * 1.4, line, 10, 400, INK.black));
      if (d.kind === 'incident') text(RIGHT, y + 4.9, d.solvedOn ? 'Solved' : 'Not solved yet', 10, 600, d.solvedOn ? INK.green : INK.red, 'right');
      y += high;
    });
    y += 3;
  });
  if (pages.length > 1) pages.forEach((p, i) => p.shapes.push({ kind: 'text', x: RIGHT, y: 17.4, text: `Page ${i + 1} of ${pages.length}`, size: 8.5, weight: 600, color: soft, align: 'right' }));
  return pages;
}
