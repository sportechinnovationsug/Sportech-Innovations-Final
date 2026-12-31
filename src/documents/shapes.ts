/**
 * The drawing of a certificate or transcript, in millimetres. One drawing is shown on the screen (PaperPage.tsx) and
 * written in the PDF (pdf.ts), so the two are always the same.
 */
export type FontWeight = 400 | 600 | 800;

export type Shape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r?: number; fill?: string; stroke?: string; line?: number }
  | { kind: 'circle'; x: number; y: number; r: number; fill?: string; stroke?: string; line?: number }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: string; line: number }
  /** An outline with M, L, C and Z only, moved to x, y and made `scale` times as large. */
  | { kind: 'path'; d: string; x: number; y: number; scale: number; fill?: string; stroke?: string; line?: number }
  /** y is the line on which the letters stand. `size` is in points. `turn` is in degrees, clockwise. */
  | { kind: 'text'; x: number; y: number; text: string; size: number; weight: FontWeight; color: string; align?: 'left' | 'center' | 'right'; turn?: number }
  | { kind: 'image'; x: number; y: number; w: number; h: number; href: string };

export interface PaperPage {
  width: number;
  height: number;
  shapes: Shape[];
  /** The name of the part that this page belongs to. It becomes a bookmark in the PDF. */
  name?: string;
}

/** The width of a text in millimetres. */
export type Measure = (text: string, size: number, weight: FontWeight) => number;

export interface Picture {
  href: string;
  width: number;
  height: number;
}

/** The milky texture with water drops of the sign-in window (MilkTexture), as pictures of the right shape. */
export interface Textures {
  field?: string | null;
  page?: string | null;
  head?: string | null;
}

export const PT = 25.4 / 72;

/** The colours of the app (src/index.css). */
export const INK = {
  black: '#000000',
  milk: '#F7F7F2',
  white: '#FFFFFF',
  blue: '#245BFF',
  blueSoft: '#E4E9F7',
  grey: '#5E6168',
  border: '#DEDED6',
  /** Lines on the milky texture. */
  milkLine: '#CFCFC7',
  green: '#10803F',
  red: '#D21F2B',
};

/** Breaks a text in lines that fit. Words with a fixed space (\u00A0) between them stay together. A word that is longer than a line is broken too. */
export function wrapText(text: string, width: number, size: number, weight: FontWeight, measure: Measure): string[] {
  const lines: string[] = [];
  let line = '';
  for (let word of text.split(/[ \n\t]+/).filter(Boolean)) {
    if (line && measure(`${line} ${word}`, size, weight) <= width) {
      line = `${line} ${word}`;
      continue;
    }
    if (line) lines.push(line);
    while (measure(word, size, weight) > width && word.length > 1) {
      let n = word.length - 1;
      while (n > 1 && measure(word.slice(0, n), size, weight) > width) n -= 1;
      lines.push(word.slice(0, n));
      word = word.slice(n);
    }
    line = word;
  }
  if (line) lines.push(line);
  return lines.map((l) => l.replace(/\u00A0/g, ' '));
}

/** The largest size at which the text fits in the number of lines. Nothing is ever cut: at the smallest size it gets more lines. */
export function fitText(text: string, width: number, maxLines: number, sizes: number[], weight: FontWeight, measure: Measure): { size: number; lines: string[] } {
  for (const size of sizes) {
    const lines = wrapText(text, width, size, weight, measure);
    if (lines.length <= maxLines) return { size, lines };
  }
  const size = sizes[sizes.length - 1];
  return { size, lines: wrapText(text, width, size, weight, measure) };
}

const r2 = (n: number) => Math.round(n * 1000) / 1000;

/** The lines of a playing field, standing or lying, inside a box: the mark of a Sportech document. */
export function pitchLines(x: number, y: number, w: number, h: number, stroke: string, line = 0.35, goalAreas = true): Shape[] {
  const standing = h >= w;
  const [long, wide] = standing ? [h, w] : [w, h];
  const at = (l: number, s: number): [number, number] => (standing ? [x + s, y + l] : [x + l, y + s]);
  const box = (l0: number, s0: number, l1: number, s1: number): Shape => {
    const [x0, y0] = at(l0, s0);
    const [x1, y1] = at(l1, s1);
    return { kind: 'rect', x: r2(Math.min(x0, x1)), y: r2(Math.min(y0, y1)), w: r2(Math.abs(x1 - x0)), h: r2(Math.abs(y1 - y0)), stroke, line };
  };
  const [mx0, my0] = at(long / 2, 0);
  const [mx1, my1] = at(long / 2, wide);
  const [cx, cy] = at(long / 2, wide / 2);
  return [
    { kind: 'rect', x, y, w, h, r: 3, stroke, line },
    { kind: 'line', x1: mx0, y1: my0, x2: mx1, y2: my1, stroke, line },
    { kind: 'circle', x: cx, y: cy, r: r2(wide * 0.3), stroke, line },
    box(0, wide * 0.2, long * 0.15, wide * 0.8),
    box(long * 0.85, wide * 0.2, long, wide * 0.8),
    ...(goalAreas ? [box(0, wide * 0.36, long * 0.055, wide * 0.64), box(long * 0.945, wide * 0.36, long, wide * 0.64)] : []),
  ];
}

/** A very small text that repeats. On a copy it runs together, on the real document it can be read when enlarged. */
export function tinyLine(text: string, x: number, y: number, width: number, color: string, measure: Measure): Shape {
  const size = 1.6;
  const one = measure(`${text} `, size, 600);
  return { kind: 'text', x, y, text: Array(Math.max(1, Math.floor(width / one))).fill(text).join(' '), size, weight: 600, color };
}

/** The round seal, with words around it. */
export function seal(x: number, y: number, r: number, words: string, color: string, measure: Measure): Shape[] {
  const size = 5.6;
  const letters = [...words];
  const widths = letters.map((c) => measure(c, size, 800));
  const ring = r * 0.8;
  const gap = (2 * Math.PI * ring - widths.reduce((a, b) => a + b, 0)) / letters.length;
  const shapes: Shape[] = [
    { kind: 'circle', x, y, r, stroke: color, line: 0.6 },
    { kind: 'circle', x, y, r: r * 0.93, stroke: color, line: 0.2 },
    { kind: 'circle', x, y, r: r * 0.68, fill: color },
  ];
  let turn = 0;
  letters.forEach((c, i) => {
    const angle = (turn + widths[i] / 2) / ring;
    // Each letter stands on the ring, and turns with it around its own middle.
    const left = angle - Math.asin(widths[i] / 2 / ring);
    if (c.trim()) shapes.push({ kind: 'text', x: r2(x + Math.sin(left) * ring), y: r2(y - Math.cos(left) * ring), text: c, size, weight: 800, color, turn: r2((angle * 180) / Math.PI) });
    turn += widths[i] + gap;
  });
  return shapes;
}
