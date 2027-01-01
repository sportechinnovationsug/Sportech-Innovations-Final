import { notePicture, pictureUrl } from '../data/notePictures';
import { isSheetTable, minutesLabel, readNote, runsText, studyMinutes, type NoteBlock, type Run } from '../utils/noteText';
import type { NoteLogos } from './assets';
import { INK, PT, pitchLines, wrapText, type FontWeight, type Measure, type PaperPage, type Shape, type Textures } from './shapes';
import { WORDMARK } from './wordmark';

/**
 * The PDF notes of a course. The pages are A5, half of A4: on a phone the letters are large enough without zooming, and
 * two pages fit on one sheet of A4. For people who see less: large letters, wide lines, no slanted letters, no text in
 * a light colour, and never a colour as the only sign.
 */
export type NoteSize = 'normal' | 'large';
export type NotePaper = 'white' | 'cream' | 'black';
export interface NoteLook {
  size: NoteSize;
  paper: NotePaper;
}

export interface NoteDocPart {
  number: string;
  title: string;
  text: string;
}

export interface NoteDoc {
  course: string;
  module: string;
  subModule: string;
  topic?: string;
  /** "1.1.1 The computer and its parts", for a PDF with more than one note. It gets a page of its own with the list. */
  cover?: { number: string; title: string };
  parts: NoteDocPart[];
}

export const NOTE_PAPERS: Record<NotePaper, { paper: string; ink: string; soft: string; accent: string; box: string; line: string; head: string; headInk: string }> = {
  white: { paper: '#FFFFFF', ink: '#000000', soft: '#3A3D44', accent: '#1A46D6', box: '#F3F3EF', line: '#8A8D94', head: '#000000', headInk: '#FFFFFF' },
  cream: { paper: '#FBF3DC', ink: '#1A1A1A', soft: '#3A3D44', accent: '#1A3FB8', box: '#F2E6C4', line: '#7D7763', head: '#1A1A1A', headInk: '#FFFFFF' },
  black: { paper: '#000000', ink: '#FFFFFF', soft: '#E2E2DC', accent: '#9DB4FF', box: '#1E1F24', line: '#A5A8AF', head: '#FFFFFF', headInk: '#000000' },
};

const PAGE = { w: 148, h: 210 };
const LEFT = 13;
const WIDTH = PAGE.w - LEFT * 2;
const TOP = 14;
const BOTTOM = 184;

const SIZES: Record<NoteSize, { body: number; heading: number; title: number; small: number }> = {
  normal: { body: 13, heading: 15.5, title: 21, small: 10 },
  large: { body: 18, heading: 21, title: 25, small: 12 },
};

interface Word {
  text: string;
  weight: FontWeight;
  /** Stands directly against the word before it, as in **bold**, */
  tight: boolean;
}
type Line = Word[];

/** Breaks a text with bold words in lines. */
export function wrapRuns(runs: Run[], width: number, size: number, measure: Measure, base: FontWeight = 400): Line[] {
  const lines: Line[] = [];
  let line: Line = [];
  let used = 0;
  const space = size * PT * GAP;
  const end = () => {
    if (line.length) lines.push(line);
    line = [];
    used = 0;
  };
  // Words that touch (a bold word and its comma) stay together.
  let group: Word[] = [];
  const place = () => {
    if (!group.length) return;
    let w = group.reduce((n, x) => n + measure(x.text, size, x.weight), 0);
    if (line.length && used + space + w > width) end();
    // A word longer than a line, such as a web address, is broken.
    if (w > width) {
      for (const x of group) for (const piece of wrapText(x.text, width, size, x.weight, measure)) {
        end();
        line = [{ ...x, text: piece, tight: false }];
        used = measure(piece, size, x.weight);
      }
      group = [];
      return;
    }
    if (line.length) used += space;
    else group[0] = { ...group[0], tight: false };
    line.push(...group);
    used += w;
    w = 0;
    group = [];
  };
  let touching = false;
  for (const run of runs) {
    const weight: FontWeight = run.strong ? (base === 400 ? 600 : 800) : base;
    for (const part of run.text.split(/([ \t]+|\n)/)) {
      if (!part) continue;
      if (part === '\n') {
        place();
        end();
        touching = false;
      } else if (/^[ \t]+$/.test(part)) {
        place();
        touching = false;
      } else {
        group.push({ text: part, weight, tight: touching });
        touching = true;
      }
    }
  }
  place();
  end();
  return lines;
}

/** The space of our letters is narrow. In notes the words stand further apart: that helps people who see less or have dyslexia. */
const GAP = 0.27;

function lineShapes(line: Line, x: number, y: number, size: number, color: string, measure: Measure): Shape[] {
  let at = x;
  return line.map((w, i): Shape => {
    if (i && !w.tight) at += size * PT * GAP;
    const shape: Shape = { kind: 'text', x: at, y, text: w.text, size, weight: w.weight, color };
    at += measure(w.text, size, w.weight);
    return shape;
  });
}

/** A piece of a page that is never cut in two. */
interface Piece {
  h: number;
  gap: number;
  draw: (y: number) => Shape[];
  /** Stays on one page with the next piece. */
  withNext?: boolean;
  /** Pieces of one box or table: kept on one page when they fit on one. */
  group?: number;
  /** Drawn again at the top of a page when a table goes on there. */
  again?: Piece;
}

/** With a little less room between the paragraphs a note often needs one page less. The letters and the lines never change. */
export function notePages(doc: NoteDoc, look: NoteLook, extras: { measure: Measure; textures?: Textures; logos?: NoteLogos | null }): PaperPage[] {
  const cover = doc.cover ? layout({ ...doc, parts: [] }, look, extras, 1, doc.parts) : [];
  return numbered([...cover, ...doc.parts.flatMap((p) => best({ ...doc, cover: undefined, parts: [p] }, look, extras))], look, extras);
}

const best = (doc: NoteDoc, look: NoteLook, extras: Parameters<typeof notePages>[2]): PaperPage[] =>
  // A picture that is somewhat smaller can save a page too.
  [[1, 1], [0.8, 1], [0.62, 1], [0.48, 1], [0.8, 0.85], [0.62, 0.75]].map(([air, shrink]) => layout(doc, look, extras, air, doc.parts, shrink)).reduce((a, b) => (b.length < a.length ? b : a));

function layout(doc: NoteDoc, look: NoteLook, extras: Parameters<typeof notePages>[2], air: number, listed: NoteDocPart[] = doc.parts, shrink = 1): PaperPage[] {
  const { measure } = extras;
  const S = SIZES[look.size];
  const C = NOTE_PAPERS[look.paper];
  const lead = (size: number) => size * PT * 1.5;
  const base = (size: number) => size * PT * 1.08;
  const pages: { shapes: Shape[]; name: string }[] = [];
  let y = 0;
  let groups = 0;

  const newPage = (name: string) => {
    pages.push({ shapes: [{ kind: 'rect', x: 0, y: 0, w: PAGE.w, h: PAGE.h, fill: C.paper }], name });
    y = TOP;
  };
  const shapes = () => pages[pages.length - 1].shapes;

  /** The lines of a text as pieces. */
  const textPieces = (runs: Run[], o: { x?: number; width?: number; size?: number; weight?: FontWeight; color?: string; gap?: number } = {}): Piece[] => {
    const size = o.size ?? S.body;
    const weight = o.weight ?? 400;
    const lines = wrapRuns(runs, o.width ?? WIDTH, size, measure, weight);
    return lines.map((line, i) => ({
      h: lead(size),
      gap: i ? 0 : o.gap ?? size * PT * 0.8,
      draw: (at) => lineShapes(line, o.x ?? LEFT, at + base(size), size, o.color ?? C.ink, measure),
      // No single line alone at the foot or the head of a page.
      withNext: lines.length > 1 && (i === 0 || i === lines.length - 2),
    }));
  };

  /** A sign in the corner of a box: a triangle with "!", or a round with "?". */
  const sign = (kind: 'warning' | 'check', x: number, at: number): Shape[] => {
    const r = S.body * PT * 0.72;
    const mark: Shape = { kind: 'text', x, y: at + r * (kind === 'warning' ? 0.72 : 0.52), text: kind === 'warning' ? '!' : '?', size: S.body * (kind === 'warning' ? 0.85 : 0.95), weight: 800, color: C.headInk, align: 'center' };
    return [
      kind === 'warning'
        ? { kind: 'path', d: 'M0 -1.05L1.1 0.95L-1.1 0.95Z', x, y: at, scale: r, fill: C.head }
        : { kind: 'circle', x, y: at, r, fill: C.head },
      mark,
    ];
  };

  const boxed = (inner: Piece[], o: { bar: string; sign?: 'warning' | 'check' }): Piece[] => {
    const group = ++groups;
    const pad = S.body * PT * 0.7;
    return inner.map((p, i) => {
      const first = i === 0;
      const last = i === inner.length - 1;
      const above = first ? pad : p.gap;
      const h = above + p.h + (last ? pad : 0);
      return {
        h,
        gap: first ? S.body * PT * 1.1 : 0,
        group,
        withNext: p.withNext,
        draw: (at) => [
          // A little overlap, so that no thin line shows between the pieces.
          { kind: 'rect', x: LEFT, y: at, w: WIDTH, h: h + (last ? 0 : 0.2), fill: C.box },
          { kind: 'rect', x: LEFT, y: at, w: 1.4, h: h + (last ? 0 : 0.2), fill: o.bar },
          ...(first && o.sign ? sign(o.sign, LEFT + 1.4 + pad + S.body * PT * 0.8, at + above + lead(S.body) * 0.47) : []),
          ...p.draw(at + above),
        ],
      };
    });
  };

  const tablePieces = (head: Run[][], rows: Run[][][]): Piece[] => {
    const n = head.length;
    const all = [head, ...rows];
    const isSheet = isSheetTable(head);
    const isShort = all.every((row) => row.every((cell) => runsText(cell).length <= 18));
    const fit = (scale: number) => {
      const size = S.body * scale;
      // A wide table with small letters stands somewhat closer together.
      const pad = size * PT * (isSheet || scale >= 0.8 ? 0.55 : scale > 0.7 ? 0.4 : 0.34);
      const longest = head.map((_, c) => Math.max(...all.flatMap((row, r) => runsText(row[c]).split(/\s+/).map((w) => Math.max(measure(w, size, 600), measure(w, size, r === 0 || c === 0 ? 800 : 400))))) + pad * 2 + 0.2);
      const need = longest.reduce((a, b) => a + b, 0);
      const wish = head.map((_, c) => Math.min(WIDTH, Math.max(...all.map((row) => measure(runsText(row[c]), size, 600))) + pad * 2));
      const extra = wish.map((w, c) => Math.max(0, w - longest[c]));
      const total = extra.reduce((a, b) => a + b, 0);
      const spare = WIDTH - need;
      const widths = longest.map((w, c) => w + (total ? (spare * extra[c]) / total : spare / n));
      const isTooNarrow = need > WIDTH || rows.some((row) => row.some((cell, c) => wrapRuns(cell, widths[c] - pad * 2, size, measure).length > (n > 3 ? 3 : 6)));
      return { size, pad, widths, isTooNarrow };
    };
    // A table of short cells may have somewhat smaller letters. A piece of a worksheet always stays a table: its columns are the lesson.
    const scales = isSheet ? [0.92, 0.8, 0.7, 0.6, 0.5] : isShort ? [0.92, 0.8, 0.72, 0.7] : [0.92];
    const tries = scales.filter((k, i) => i === 0 || S.body * k >= 9).map(fit);
    const { size, pad, widths, isTooNarrow } = tries.find((t) => !t.isTooNarrow) || tries[0];
    const lineOf = (x: number, at: number, w: number): Shape => ({ kind: 'line', x1: x, y1: at, x2: x + w, y2: at, stroke: C.line, line: 0.3 });

    if (isTooNarrow) {
      // Too narrow for columns: every row becomes a small list with the names of the columns.
      return rows.flatMap((row) => {
        const group = ++groups;
        const list = [
          ...textPieces(row[0].map((r) => ({ ...r, strong: true })), { size: S.body, weight: 600, gap: pad }),
          ...row.slice(1).flatMap((cell, c) => (cell.length ? textPieces([{ text: `${runsText(head[c + 1])}: `, strong: true }, ...cell], { size: S.body, gap: pad * 0.4 }) : [])),
        ];
        return list.map((p, i): Piece => ({ ...p, group, gap: i ? p.gap : S.body * PT * 0.9, h: p.h + (i === list.length - 1 ? pad : 0), draw: (at) => [...(i ? [] : [lineOf(LEFT, at, WIDTH)]), ...p.draw(at + (i ? 0 : 0.6))] }));
      });
    }
    const lefts = widths.map((_, c) => LEFT + widths.slice(0, c).reduce((a, b) => a + b, 0));
    const group = ++groups;
    const rowPiece = (row: Run[][], isHead: boolean): Piece => {
      const wrapped = row.map((cell, c) => wrapRuns(isHead || c === 0 ? cell.map((r) => ({ ...r, strong: true })) : cell, widths[c] - pad * 2, size, measure, 400));
      const h = Math.max(1, ...wrapped.map((l) => l.length)) * lead(size) * 0.93 + pad * 1.6;
      return {
        h,
        gap: 0,
        group,
        withNext: isHead,
        draw: (at) => [
          ...(isHead ? [{ kind: 'rect', x: LEFT, y: at, w: WIDTH, h, fill: C.head } as Shape] : [lineOf(LEFT, at + h, WIDTH)]),
          ...(isSheet && !isHead ? [...lefts, LEFT + WIDTH].map((x): Shape => ({ kind: 'line', x1: x, y1: at, x2: x, y2: at + h, stroke: C.line, line: 0.3 })) : []),
          ...wrapped.flatMap((lines, c) => lines.flatMap((line, i) => lineShapes(line, lefts[c] + pad, at + pad * 0.8 + base(size) * 0.95 + i * lead(size) * 0.93, size, isHead ? C.headInk : C.ink, measure))),
        ],
      };
    };
    const top = rowPiece(head, true);
    return [{ ...top, gap: S.body * PT * 1.1 }, ...rows.map((r) => ({ ...rowPiece(r, false), again: top }))];
  };

  const blockPieces = (b: NoteBlock): Piece[] => {
    if (b.kind === 'heading') {
      return textPieces(b.runs, { size: S.heading, weight: 800, color: C.accent, gap: S.heading * PT * 1.35 }).map((p) => ({ ...p, h: p.h * 0.92, withNext: true }));
    }
    if (b.kind === 'text') {
      const only = b.runs.length === 1 && b.runs[0].strong;
      return textPieces(b.runs).map((p) => (only ? { ...p, withNext: true } : p));
    }
    if (b.kind === 'box') {
      const pad = S.body * PT * 0.7;
      const isSigned = b.box !== 'example';
      const x = LEFT + 1.4 + pad + (isSigned ? S.body * PT * 2.1 : 0);
      return boxed(textPieces(b.runs, { x, width: LEFT + WIDTH - pad - x }), { bar: b.box === 'warning' ? C.ink : C.accent, sign: b.box === 'example' ? undefined : b.box });
    }
    if (b.kind === 'quote') {
      const pad = S.body * PT * 0.7;
      return boxed(b.paragraphs.flatMap((p) => textPieces(p, { x: LEFT + 1.4 + pad, width: WIDTH - 1.4 - pad * 2 })), { bar: C.line });
    }
    if (b.kind === 'code') {
      const pad = S.body * PT * 0.7;
      let empty = 0;
      return boxed(b.lines.flatMap((line) => {
        if (!line.trim()) {
          empty += lead(S.body) * 0.6;
          return [];
        }
        const inset = (line.length - line.trimStart().length) * S.body * PT * 0.35;
        // Two or more spaces in a line of code mean something, such as columns, so they stay.
        const kept = line.trim().replace(/ {2,}/g, (m) => ` ${'\u00a0'.repeat(m.length - 1)}`);
        const pieces = textPieces([{ text: kept, strong: true }], { x: LEFT + 1.4 + pad + inset, width: WIDTH - 1.4 - pad * 2 - inset, gap: empty });
        empty = 0;
        return pieces;
      }), { bar: C.accent });
    }
    if (b.kind === 'picture') {
      const p = notePicture(b.name);
      const caption = b.caption.map((r) => ({ ...r, strong: true }));
      if (!p) return textPieces(b.caption);
      const words = textPieces(caption, { gap: S.body * PT * 0.5 });
      // The names of the numbers, in two columns when there are many or the letters are not large. A learner looks from one to the other, so they stand on the page of the picture.
      const names = p.parts || [];
      const columns = look.size === 'large' && names.length < 6 ? 1 : 2;
      const size = S.body * (columns === 1 ? 1 : look.size === 'large' ? 0.8 : 0.9);
      const perColumn = Math.ceil(names.length / columns);
      const columnWidth = (WIDTH - (columns - 1) * 5) / columns;
      const numberWidth = measure(`${names.length}.`, size, 800) + size * PT * 0.5;
      const wrapped = names.map((t) => wrapRuns([{ text: t }], columnWidth - numberWidth, size, measure));
      const rows = Array.from({ length: perColumn }, (_, r): Piece => {
        const cells = Array.from({ length: columns }, (_, c) => r + c * perColumn).filter((n) => n < names.length);
        return {
          h: Math.max(...cells.map((n) => wrapped[n].length)) * lead(size),
          gap: size * PT * 0.3,
          draw: (at) => cells.flatMap((n) => {
            const left = LEFT + Math.floor(n / perColumn) * (columnWidth + 5);
            return [{ kind: 'text', x: left, y: at + base(size), text: `${n + 1}.`, size, weight: 800, color: C.accent } as Shape, ...wrapped[n].flatMap((line, i) => lineShapes(line, left + numberWidth, at + base(size) + i * lead(size), size, C.ink, measure))];
          }),
        };
      });
      const under = [...words, ...rows];
      const room = BOTTOM - TOP - 2 - under.reduce((n, q) => n + q.gap + q.h, 0);
      const isOnePage = room >= 45;
      const k = Math.min((WIDTH - 1) / p.width, ((p.parts ? 82 : 104) * shrink) / p.height, (isOnePage ? room : 82) / p.height);
      const [w, h] = [p.width * k, p.height * k];
      const x = LEFT + (WIDTH - w) / 2;
      const together = under.map((q, n) => ({ ...q, withNext: n < under.length - 1 && (isOnePage || n < words.length + 1) }));
      return [
        {
          h: h + 1,
          gap: S.body * PT * 1.1,
          withNext: true,
          draw: (at) => [
            { kind: 'rect', x: x - 0.5, y: at, w: w + 1, h: h + 1, fill: '#FFFFFF' },
            { kind: 'image', x, y: at + 0.5, w, h, href: pictureUrl(p) },
            { kind: 'rect', x: x - 0.5, y: at, w: w + 1, h: h + 1, stroke: C.line, line: 0.3 },
          ],
        },
        ...together,
      ];
    }
    if (b.kind === 'table') return tablePieces(b.head, b.rows);
    const numberWidth = b.ordered ? measure(`${b.start + b.items.length - 1}.`, S.body, 800) + S.body * PT * 0.55 : S.body * PT * 1.2;
    return b.items.flatMap((item, i) =>
      textPieces(item, { x: LEFT + 1 + numberWidth, width: WIDTH - 1 - numberWidth, gap: S.body * PT * (i ? 0.4 : 0.7) }).map((p, n) =>
        n ? p : {
          ...p,
          draw: (at) => [
            b.ordered
              ? { kind: 'text', x: LEFT + 1, y: at + base(S.body), text: `${b.start + i}.`, size: S.body, weight: 800, color: C.accent }
              : { kind: 'circle', x: LEFT + 1 + S.body * PT * 0.3, y: at + base(S.body) - S.body * PT * 0.27, r: S.body * PT * 0.16, fill: C.accent },
            ...p.draw(at),
          ],
        }
      )
    );
  };

  const flow = (pieces: Piece[], name: string) => {
    let isTop = false;
    pieces.forEach((p, i) => {
      const startsGroup = p.group && p.group !== pieces[i - 1]?.group;
      // What has to stand together with this piece.
      let need = p.gap * air + p.h;
      for (let n = i; pieces[n]?.withNext && pieces[n + 1]; n += 1) need += pieces[n + 1].gap * air + pieces[n + 1].h;
      if (startsGroup) {
        const whole = pieces.filter((x) => x.group === p.group).reduce((h, x) => h + x.gap * air + x.h, 0);
        if (whole <= (BOTTOM - TOP) * 0.45) need = Math.max(need, whole);
      }
      if (y + need > BOTTOM && !isTop && y > TOP) {
        newPage(name);
        isTop = true;
        if (p.again) {
          shapes().push(...p.again.draw(y));
          y += p.again.h;
          isTop = false;
        }
      }
      if (!isTop) y += p.gap * air;
      shapes().push(...p.draw(y));
      y += p.h;
      isTop = false;
    });
  };

  const mark = (x: number, at: number, width: number, color: string): Shape => ({ kind: 'path', d: WORDMARK.d, x, y: at, scale: width / WORDMARK.width, fill: color });
  const lined = (text: string, x: number, at: number, width: number, size: number, weight: FontWeight, color: string, k = 1.3): { shapes: Shape[]; h: number } => {
    const lines = wrapText(text, width, size, weight, measure);
    return { shapes: lines.map((t, i) => ({ kind: 'text', x, y: at + size * PT * (1 + i * k), text: t, size, weight, color })), h: lines.length * size * PT * k };
  };

  /** The head of a note: where it stands in the course, its number and name, and how long it takes. */
  const noteHead = (part: NoteDocPart) => {
    const inner = WIDTH - 12;
    const place = [part.number && doc.topic ? `Topic ${part.number.split('.').slice(0, -1).join('.')}: ${doc.topic}` : '', `Sub-module: ${doc.subModule}`].filter(Boolean);
    const title = lined(part.title, 0, 0, inner, S.title, 800, C.ink, 1.18);
    const placeLines = place.map((t) => lined(t, 0, 0, inner, S.small, 400, C.soft, 1.4));
    const time = `${minutesLabel(studyMinutes(part.text)).replace('a', 'A')} to read`;
    const chip = S.small * PT * 2.1;
    const h = 7 + 5 + 4 + chip + 2 + title.h + 2 + placeLines.reduce((n, p) => n + p.h, 0) + 5;
    const at = 8;
    const isWhite = look.paper === 'white';
    const texture = look.paper === 'white' ? extras.textures?.head : null;
    shapes().push({ kind: 'rect', x: 8, y: at, w: PAGE.w - 16, h, r: 6, fill: look.paper === 'white' ? INK.milk : C.box });
    if (texture) {
      // The picture is square, so its two corners at the top are covered with paper.
      shapes().push(
        { kind: 'image', x: 8, y: at, w: PAGE.w - 16, h: 40, href: texture },
        { kind: 'path', d: 'M-0.1 -0.1L6 -0.1L6 0C2.7 0 0 2.7 0 6L-0.1 6Z', x: 8, y: at, scale: 1, fill: C.paper },
        { kind: 'path', d: 'M0.1 -0.1L-6 -0.1L-6 0C-2.7 0 0 2.7 0 6L0.1 6Z', x: PAGE.w - 8, y: at, scale: 1, fill: C.paper }
      );
    }
    shapes().push({ kind: 'rect', x: 8, y: at, w: PAGE.w - 16, h, r: 6, stroke: C.line, line: 0.35 });
    const x = LEFT + 1;
    let yy = at + 7;
    shapes().push(mark(x, yy + 3.6, 32, C.ink), { kind: 'text', x: x + 34.5, y: yy + 3.6, text: 'Education', size: 9.5, weight: 600, color: C.ink });
    yy += 9;
    if (part.number) {
      const w = measure(part.number, S.small, 800) + 6;
      shapes().push({ kind: 'rect', x, y: yy, w, h: chip, r: chip / 2, fill: look.paper === 'black' ? C.accent : INK.blue }, { kind: 'text', x: x + w / 2, y: yy + chip * 0.67, text: part.number, size: S.small, weight: 800, color: look.paper === 'black' ? '#000000' : '#FFFFFF', align: 'center' });
      shapes().push(...clock(x + w + 5, yy + chip / 2, chip * 0.3), { kind: 'text', x: x + w + 5 + chip * 0.55, y: yy + chip * 0.67, text: time, size: S.small, weight: 600, color: C.ink });
    } else shapes().push(...clock(x + chip * 0.35, yy + chip / 2, chip * 0.3), { kind: 'text', x: x + chip * 0.9, y: yy + chip * 0.67, text: time, size: S.small, weight: 600, color: C.ink });
    yy += chip + 2;
    shapes().push(...lined(part.title, x, yy, inner, S.title, 800, C.ink, 1.18).shapes);
    yy += title.h + 2;
    for (const t of place) {
      const p = lined(t, x, yy, inner, S.small, 400, C.soft, 1.4);
      shapes().push(...p.shapes);
      yy += p.h;
    }
    y = at + h + 1.5;
  };
  const clock = (x: number, at: number, r: number): Shape[] => [
    { kind: 'circle', x, y: at, r, stroke: C.ink, line: 0.4 },
    { kind: 'line', x1: x, y1: at, x2: x, y2: at - r * 0.6, stroke: C.ink, line: 0.4 },
    { kind: 'line', x1: x, y1: at, x2: x + r * 0.45, y2: at, stroke: C.ink, line: 0.4 },
  ];

  if (doc.cover) {
    // One page with the list of the notes. The blue field is the sign of the academy; the letters on it are white and large.
    const name = `${doc.cover.number} ${doc.cover.title}`.trim();
    newPage(name);
    const isBlack = look.paper === 'black';
    const field = isBlack ? C.box : INK.blue;
    const title = lined(doc.cover.title, LEFT + 1, 0, WIDTH - 4, S.title + 2, 800, '#FFFFFF', 1.18);
    const place = lined(`${doc.subModule}. ${doc.module}`, LEFT + 1, 0, WIDTH - 4, S.small, 400, '#FFFFFF', 1.4);
    const h = 38 + title.h + place.h;
    shapes().push({ kind: 'rect', x: 8, y: 8, w: PAGE.w - 16, h, r: 6, fill: field }, ...pitchLines(11, 11, PAGE.w - 22, h - 6, isBlack ? '#5E6168' : '#4A78FF', 0.35, false));
    shapes().push(mark(LEFT + 1, 20.5, 34, '#FFFFFF'), { kind: 'text', x: LEFT + 37.5, y: 20.5, text: 'Education', size: 9.5, weight: 600, color: '#FFFFFF' });
    shapes().push({ kind: 'text', x: LEFT + 1, y: 32, text: `Topic ${doc.cover.number}`, size: S.small + 1, weight: 600, color: '#FFFFFF' });
    shapes().push(...lined(doc.cover.title, LEFT + 1, 34, WIDTH - 4, S.title + 2, 800, '#FFFFFF', 1.18).shapes, ...lined(`${doc.subModule}. ${doc.module}`, LEFT + 1, 36 + title.h, WIDTH - 4, S.small, 400, '#FFFFFF', 1.4).shapes);
    y = 8 + h + 2;
    const all = listed.reduce((n, p) => n + studyMinutes(p.text), 0);
    flow([
      ...textPieces([{ text: 'In these notes', strong: true }], { size: S.heading, weight: 800 }),
      ...listed.flatMap((p) => textPieces([{ text: `${p.number} `, strong: true }, { text: `${p.title} (${minutesLabel(studyMinutes(p.text))})` }], { gap: S.body * PT * 0.6 })),
      ...textPieces([{ text: `Together ${minutesLabel(all)} to read. Take a break when your eyes are tired.` }], { gap: S.body * PT * 1.2 }),
    ], name);
  }

  for (const part of doc.parts) {
    const name = `${part.number} ${part.title}`.trim();
    newPage(name);
    noteHead(part);
    const blocks = readNote(part.text);
    // The words that introduce a piece of code stay on its page.
    flow(blocks.flatMap((b, i) => (b.kind === 'text' && blocks[i + 1]?.kind === 'code' ? blockPieces(b).map((p) => ({ ...p, withNext: true })) : blockPieces(b))), name);
  }

  return pages.map((p) => ({ width: PAGE.w, height: PAGE.h, shapes: p.shapes, name: p.name }));
}

/** What every page has: the faint logo of the academy behind the text, and at the foot the name, the page number, the two logos and the owner. */
function numbered(pages: PaperPage[], look: NoteLook, { measure, logos }: Parameters<typeof notePages>[2]): PaperPage[] {
  const owner = `© ${new Date().getFullYear()} Sportech Innovations. All rights reserved.`;
  const C = NOTE_PAPERS[look.paper];
  pages.forEach((p, i) => {
    const size = 9;
    const right = `Page ${i + 1} of ${pages.length}`;
    const room = WIDTH - measure(right, size, 600) - 6;
    let name = p.name || '';
    if (measure(name, size, 400) > room) {
      while (name.length > 8 && measure(`${name}…`, size, 400) > room) name = name.slice(0, name.lastIndexOf(' ') > 8 ? name.lastIndexOf(' ') : -1);
      name = `${name}…`;
    }
    p.shapes.push(
      { kind: 'line', x1: LEFT, y1: 188, x2: LEFT + WIDTH, y2: 188, stroke: C.accent, line: 0.5 },
      { kind: 'text', x: LEFT, y: 193, text: name, size, weight: 400, color: C.soft },
      { kind: 'text', x: LEFT + WIDTH, y: 193, text: right, size, weight: 600, color: C.ink, align: 'right' }
    );
    const isBlack = look.paper === 'black';
    const mark = isBlack ? logos?.watermarkOnBlack : logos?.watermark;
    if (mark) {
      const k = 82 / Math.max(mark.width, mark.height);
      const [w, h] = [mark.width * k, mark.height * k];
      // Directly on the paper, so that the text, the boxes and the tables stand on top of it.
      p.shapes.splice(1, 0, { kind: 'image', x: (PAGE.w - w) / 2, y: 118 - h / 2, w, h, href: mark.href });
    }
    // The logos are blue and red, so on a black page they stand on white.
    const small = [logos?.innovations, logos?.education].flatMap((l) => {
      if (!l) return [];
      const k = Math.min(18 / l.width, 7.4 / l.height);
      return [{ href: l.href, w: l.width * k, h: l.height * k }];
    });
    let x = LEFT;
    if (isBlack && small.length) {
      p.shapes.push({ kind: 'rect', x, y: 195.4, w: small.reduce((n, l) => n + l.w, 0) + (small.length - 1) * 3 + 4, h: 9.2, r: 2, fill: '#FFFFFF' });
      x += 2;
    }
    for (const l of small) {
      p.shapes.push({ kind: 'image', x, y: 200 - l.h / 2, w: l.w, h: l.h, href: l.href });
      x += l.w + 3;
    }
    p.shapes.push({ kind: 'text', x: LEFT + WIDTH, y: 201.1, text: owner, size: 8.5, weight: 400, color: C.soft, align: 'right' });
  });
  return pages;
}
