/**
 * The notes of a course are written as plain text with a few simple marks, so that an educator can type them anywhere:
 *   ### Heading      **bold**      *name*      - point      1. step      | table | row |      > quoted text
 *   ![Words under the picture](motherboard)      a picture of src/data/notePictures.ts, on a line of its own
 * Lines between two lines of ``` are code: they stay as they were typed.
 * A text without marks shows as it always did. The same reading is used on the screen (NoteText.tsx) and in the PDF
 * (notesLayout.ts).
 */
export interface Run {
  text: string;
  strong?: boolean;
}

export type BoxKind = 'warning' | 'example' | 'check';

export type NoteBlock =
  | { kind: 'heading'; runs: Run[] }
  | { kind: 'text'; runs: Run[] }
  /** A text that stands out. It always begins with its own word ("Warning", "Example"), so the colour is never the only sign. */
  | { kind: 'box'; box: BoxKind; runs: Run[] }
  | { kind: 'quote'; paragraphs: Run[][] }
  /** Code, such as SQL. Every line stands alone and no sign in it is a mark. */
  | { kind: 'code'; lines: string[] }
  /** `name` is a name in NOTE_PICTURES. */
  | { kind: 'picture'; name: string; caption: Run[] }
  | { kind: 'list'; ordered: boolean; start: number; items: Run[][] }
  | { kind: 'table'; head: Run[][]; rows: Run[][][] };

/** Bold, names and keyboard text. Slanted letters are hard to read for many people, so *names* become bold too. */
export function noteRuns(text: string): Run[] {
  const runs: Run[] = [];
  const add = (t: string, strong?: boolean) => {
    if (!t) return;
    const last = runs[runs.length - 1];
    if (last && Boolean(last.strong) === Boolean(strong)) last.text += t;
    else runs.push(strong ? { text: t, strong } : { text: t });
  };
  const marks = /`([^`\n]+)`|\*\*(\S(?:[^*]*?\S)?)\*\*|(?<![\w*])\*(\S(?:[^*\n]*?\S)?)\*(?![\w*])/g;
  let at = 0;
  for (const m of text.matchAll(marks)) {
    add(text.slice(at, m.index));
    add(m[1] ?? m[2] ?? m[3], true);
    at = m.index + m[0].length;
  }
  add(text.slice(at));
  return runs;
}

export const runsText = (runs: Run[]): string => runs.map((r) => r.text).join('');

/** A piece of a worksheet: the head is empty and then A, B, C. */
export const isSheetTable = (head: Run[][]): boolean => head.length > 2 && !runsText(head[0]) && head.slice(1).every((h, i) => runsText(h) === String.fromCharCode(65 + i));

/** A truth table, a trace table or another table of numbers that is narrow enough to stay a table on a phone. */
export const isNumberTable = (head: Run[][], rows: Run[][][]): boolean => {
  if (head.length < 3) return false;
  const isNumber = (cell: Run[]) => runsText(cell).length <= 14 && !/\p{L}{4,}/u.test(runsText(cell));
  const longestWord = (n: number) => Math.max(...[head, ...rows].flatMap((row) => runsText(row[n] || []).split(/\s+/).map((w) => w.length)));
  return rows.every((row) => row.slice(1).every(isNumber)) && head.reduce((sum, _, n) => sum + longestWord(n) + 1.5, 0) <= 41;
};

const BULLET = /^[-•]\s+(.*)$/;
const PICTURE = /^!\[([^\]]*)\]\(([\w-]+)\)\s*$/;
const STEP = /^(\d{1,3})\.\s+(.*)$/;
const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => noteRuns(c.trim()));

function boxOf(text: string): BoxKind | null {
  if (/^⚠/.test(text) || /^\*\*(Warning|Safety note|Danger)\b/i.test(text)) return 'warning';
  if (/^\*\*(Worked )?example\b/i.test(text)) return 'example';
  if (/^\*\*Check yourself\b/i.test(text)) return 'check';
  return null;
}

export function readNote(text: string): NoteBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: NoteBlock[] = [];
  let i = 0;
  const isStart = (l: string) => !l.trim() || l.startsWith('```') || PICTURE.test(l) || /^#{1,6}\s/.test(l) || BULLET.test(l) || STEP.test(l) || /^>/.test(l) || (l.startsWith('|') && l.trimEnd().endsWith('|'));
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
    } else if (line.startsWith('```')) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].startsWith('```')) code.push(lines[i++].trimEnd());
      i += 1;
      if (code.some(Boolean)) blocks.push({ kind: 'code', lines: code });
    } else if (PICTURE.test(line)) {
      const [, caption, name] = PICTURE.exec(line)!;
      blocks.push({ kind: 'picture', name, caption: noteRuns(caption.trim()) });
      i += 1;
    } else if (/^#{1,6}\s/.test(line)) {
      blocks.push({ kind: 'heading', runs: noteRuns(line.replace(/^#+\s+/, '').trim()) });
      i += 1;
    } else if (/^>/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^>/.test(lines[i])) quoted.push(lines[i++].replace(/^>\s?/, ''));
      blocks.push({ kind: 'quote', paragraphs: quoted.join('\n').split(/\n\s*\n/).map((p) => noteRuns(p.trim())).filter((p) => p.length) });
    } else if (line.startsWith('|') && /^\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
      const head = cells(line);
      i += 2;
      const rows: Run[][][] = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        const row = cells(lines[i++]);
        rows.push(head.map((_, n) => row[n] || []));
      }
      blocks.push({ kind: 'table', head, rows });
    } else if (BULLET.test(line) || STEP.test(line)) {
      const ordered = STEP.test(line);
      const pattern = ordered ? STEP : BULLET;
      const items: string[] = [];
      const start = ordered ? Number(STEP.exec(line)![1]) : 1;
      while (i < lines.length) {
        const m = pattern.exec(lines[i]);
        if (m) items.push(m[ordered ? 2 : 1]);
        else if (/^\s{2,}\S/.test(lines[i])) items[items.length - 1] += ` ${lines[i].trim()}`;
        else break;
        i += 1;
      }
      blocks.push({ kind: 'list', ordered, start, items: items.map(noteRuns) });
    } else {
      const part = [line];
      i += 1;
      while (i < lines.length && !isStart(lines[i])) part.push(lines[i++]);
      const whole = part.join('\n').trim();
      const box = boxOf(whole);
      blocks.push(box ? { kind: 'box', box, runs: noteRuns(whole.replace(/^⚠\uFE0F?\s*/, '')) } : { kind: 'text', runs: noteRuns(whole) });
    }
  }
  return blocks;
}

/** The words that a person reads, without the marks. */
export const noteWords = (text: string): number =>
  text.replace(/^!\[([^\]]*)\]\([\w-]+\)\s*$/gm, '$1').replace(/^#+\s/gm, '').split(/[\s|]+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

/**
 * How long a learner needs to study a note. Grown-ups read easy texts at about 240 words a minute. A lesson with steps,
 * tables and sums, often in a second or third language, goes slower: we count 150 words a minute.
 */
export const STUDY_WORDS_A_MINUTE = 150;
export const studyMinutes = (text: string): number => Math.max(1, Math.ceil(noteWords(text) / STUDY_WORDS_A_MINUTE));
export const minutesLabel = (n: number): string => `about ${n} minute${n === 1 ? '' : 's'}`;
export const pagesLabel = (n: number): string => `${n} page${n === 1 ? '' : 's'}`;
