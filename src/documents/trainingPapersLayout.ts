import { documentDate, type DocumentExtras } from './certificateLayout';
import { INK, fitText, type FontWeight, type PaperPage } from './shapes';
import { LEFT, RIGHT, WIDTH, trainingSheet, type LetterContact, type TrainingLetter } from './trainingLetterLayout';

/** The papers of an industrial training to print and fill in by hand. They belong to an introductory letter, so name and dates stand on them. */
export const SUPERVISOR_MARKS: { name: string; rows: [string, number][] }[] = [
  { name: 'Attendance', rows: [['', 10]] },
  { name: 'Time management', rows: [['Comes on time', 4], ['Stays until the agreed hour', 2], ['Finishes tasks on the agreed day', 4]] },
  { name: 'Discipline and safety', rows: [['Follows instructions and rules', 3], ['Handles tools and machines with care', 3], ['Works safely', 2], ['Protects people and data', 2]] },
  { name: 'Initiative and innovation', rows: [['Sees problems and finds solutions', 5], ['Own improvement is carried out and useful', 5]] },
];
const OPINIONS = ['Quality of the work', 'Work with others', 'Speaking and listening', 'Planning of time', 'Wish to learn'];
/** As in the notes of Module 10 (first training) and Module 19 (second training). */
const SKILLS = {
  first: ['Typeset and print a document', 'Clean and check a computer', 'Install a system with drivers', 'Find and repair a fault', 'Make and test a cable', 'Share a printer or a folder', 'Help a user politely'],
  second: ['Change or make a web page', 'Make a table, a form and a query', 'Write or change a small program', 'Set up or improve a network', 'Design a printed product', 'Work out a price for a customer', 'Find and repair a fault', 'Train a user'],
};

/** The working days of the training, Monday to Friday, from the first day on. */
export function workingDays(from: string, count: number): string[] {
  const days: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); days.length < count; t += 86_400_000) {
    const d = new Date(t);
    if (d.getUTCDay() % 6) days.push(d.toISOString().slice(0, 10));
  }
  return days;
}
const weekday = (iso: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
const dayMonth = (iso: string) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));

/** One page with the tools to write on it. */
function sheet(letter: TrainingLetter, extras: DocumentExtras, title: string, name: string) {
  const s = trainingSheet(letter, extras, title, name, false);
  const line = (x1: number, x2: number, y: number, weight = 0.2) => s.shapes.push({ kind: 'line', x1, y1: y, x2, y2: y, stroke: INK.black, line: weight });
  return {
    ...s,
    line,
    /** A small label with a line under it to write on. */
    field: (x: number, y: number, w: number, label: string) => {
      s.text(x, y, label, 8, 600, INK.grey);
      line(x, x + w, y + 9.6);
    },
    /** A label with the line beside it. */
    write: (x: number, y: number, w: number, label: string) => {
      s.text(x, y, label, 8, 600, INK.grey);
      line(x + (label ? extras.measure(label, 8, 600) + 2 : 0), x + w, y + 0.8);
    },
    part: (y: number, words: string, right = '') => {
      s.shapes.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: 7, r: 2.4, fill: INK.black });
      s.text(LEFT + 4, y + 4.8, words, 9, 800, INK.white);
      if (right) s.text(RIGHT - 4, y + 4.8, right, 9, 800, INK.white, 'right');
    },
    box: (x: number, y: number) => s.shapes.push({ kind: 'rect', x, y: y - 3.3, w: 4, h: 4, r: 0.8, stroke: INK.black, line: 0.3 }),
    stamp: (x: number, y: number, w: number, h: number) => {
      s.shapes.push({ kind: 'rect', x, y, w, h, r: 3, stroke: INK.border, line: 0.4 });
      s.text(x + w / 2, y + h / 2 + 1, 'Stamp', 9, 400, INK.grey, 'center');
    },
    who: (y: number, under: string) => {
      const n = fitText(letter.studentName, WIDTH, 1, [14, 13, 12, 11], 800, extras.measure);
      y = s.block(LEFT, y, WIDTH, n.lines.join(' '), n.size, 800, INK.blue, 1.25);
      return s.block(LEFT, y, WIDTH, under, 9, 600);
    },
  };
}
const page = (s: { shapes: PaperPage['shapes'] }, name: string): PaperPage => ({ width: 210, height: 297, shapes: s.shapes, name });
const half = (WIDTH - 8) / 2;
const second = LEFT + half + 8;
const about = (l: TrainingLetter) => `${l.moduleTitle} at ${l.workplace}, ${l.town}, ${documentDate(l.from)} to ${documentDate(l.until)}`;

/** The form with the 40 marks of the workplace, and its opinion without marks. Two pages. */
export function supervisorFormPages(letter: TrainingLetter, contact: LetterContact, extras: DocumentExtras): PaperPage[] {
  const one = sheet(letter, extras, 'Form of the supervisor', 'Page 1 of 2');
  let y = one.who(49.5, about(letter)) + 1.5;
  y = one.block(LEFT, y, WIDTH, 'For the supervisor at the workplace: please fill in this form in the last week. Your marks are 40 of the 100 marks of this training. Write a number in each box, for example 3 or 3.5.', 9, 400) + 1.5;
  one.part(y, '1. Your marks');
  y += 9;
  const col = { most: RIGHT - 32, marks: RIGHT - 10 };
  for (const group of SUPERVISOR_MARKS) {
    const most = group.rows.reduce((n, r) => n + r[1], 0);
    one.shapes.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: 7, r: 1.6, fill: INK.milk });
    one.text(LEFT + 4, y + 4.8, group.name, 9.5, 800, INK.black);
    one.text(col.marks, y + 4.8, `of ${most}`, 9, 800, INK.black, 'center');
    y += 7;
    for (const [words, n] of group.rows) {
      if (words) one.text(LEFT + 4, y + 5.4, words, 9, 400, INK.black);
      else {
        // Attendance is worked out: days present, divided by all days, times 10.
        one.write(LEFT + 4, y + 5.4, 38, 'Days present');
        one.write(LEFT + 46, y + 5.4, 40, 'of working days');
        one.text(LEFT + 90, y + 5.4, 'present ÷ all × 10', 8.5, 400, INK.grey);
      }
      one.text(col.most, y + 5.4, `up to ${n}`, 8.5, 400, INK.grey, 'center');
      one.shapes.push({ kind: 'rect', x: col.marks - 8, y: y + 0.9, w: 16, h: 6.6, r: 1.2, stroke: INK.black, line: 0.3 });
      y += 8.2;
    }
    y += 1;
  }
  one.text(col.marks - 11, y + 5.2, 'Together, of 40', 10, 800, INK.black, 'right');
  one.shapes.push({ kind: 'rect', x: col.marks - 8, y, w: 16, h: 8, r: 1.2, stroke: INK.black, line: 0.6 });
  y += 14.5;
  one.part(y, '2. Your signature');
  y += 12;
  one.field(LEFT, y, half, 'Name and position');
  one.field(LEFT, y + 15, half, 'Telephone');
  one.field(LEFT, y + 30, half, 'Signature and date');
  one.stamp(second, y - 2, half, 42);

  const two = sheet(letter, extras, 'Form of the supervisor', 'Page 2 of 2');
  y = two.who(49.5, about(letter)) + 1.5;
  y = two.block(LEFT, y, WIDTH, 'Your opinion carries no marks here. It helps the educator of Sportech to give the 45 marks for work performance and practical skills. An educator calls you about it.', 9, 400) + 1.5;
  two.part(y, '3. Your opinion');
  const cols = [['Very good', 96], ['Good', 124], ['Weak', 148], ['Not seen', 172]] as const;
  y += 12.5;
  cols.forEach(([words, x]) => two.text(LEFT + x - 10, y, words, 8, 600, INK.grey, 'center'));
  y += 2.5;
  OPINIONS.forEach((words, i) => {
    if (i) two.line(LEFT, RIGHT, y, 0.1);
    two.text(LEFT + 4, y + 6, words, 9.5, 400, INK.black);
    cols.forEach(([, x]) => two.box(LEFT + x - 12, y + 6));
    y += 9;
  });
  y += 7;
  const answer = (question: string) => {
    two.text(LEFT, y, question, 9.5, 800, INK.black);
    for (let i = 1; i <= 3; i += 1) two.line(LEFT, RIGHT, y + i * 8.4);
    y += 34;
  };
  answer('What can this trainee do best?');
  answer('What must this trainee still learn?');
  two.text(LEFT, y, 'Would you take this trainee again?', 9.5, 800, INK.black);
  [['Yes', 78], ['Perhaps', 100], ['No', 130]].forEach(([words, x]) => {
    two.box(LEFT + Number(x), y);
    two.text(LEFT + Number(x) + 6, y, String(words), 9.5, 400, INK.black);
  });
  y += 9;
  two.field(LEFT, y, half, 'Signature');
  two.field(second, y, half, 'Date');
  y += 17;
  two.shapes.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: 23, r: 3.5, fill: INK.milk, stroke: INK.border, line: 0.25 });
  two.text(LEFT + 5, y + 6.6, 'Please send it to Sportech yourself', 10, 800, INK.black);
  two.block(LEFT + 5, y + 11.8, WIDTH - 10, `Send a photo of both pages to ${contact.email}${contact.phone ? ` or ${contact.phone}` : ''}, or give them to the learner in a closed envelope with your signature over the edge. Thank you for your time.`, 9, 400);
  return [page(one, 'Form of the supervisor'), page(two, 'Form of the supervisor')];
}

/** A cover, and a page for each week. */
export function logbookPages(letter: TrainingLetter, extras: DocumentExtras): PaperPage[] {
  const days = workingDays(letter.from, letter.weeks * 5);
  const all = letter.weeks + 1;
  const cover = sheet(letter, extras, 'Logbook', `Page 1 of ${all}`);
  let y = cover.who(49.5, about(letter)) + 2;
  cover.field(LEFT, y, half, 'Department');
  cover.field(second, y, half, 'Name and telephone of the supervisor');
  y += 17;
  cover.part(y, 'How to use it');
  y += 12.5;
  [
    'Write every day, for ten minutes before you go home. Use a pen.',
    'Write what you did and how many: “Cleaned 4 computers and tested each for 10 minutes”, not “Worked with computers”.',
    'On a day without work, write the reason. Cross out a mistake with one line.',
    'Use invented names. Write no passwords, salaries or secrets of the workplace.',
    'On the last day of the week, ask your supervisor for one sentence, the signature and the stamp.',
    'Take a photo of every signed page. If the book is lost, you still have proof.',
  ].forEach((words, i) => {
    cover.shapes.push({ kind: 'circle', x: LEFT + 2.4, y: y - 1.2, r: 2.4, fill: INK.blue });
    cover.text(LEFT + 2.4, y - 0.15, String(i + 1), 7.6, 800, INK.white, 'center');
    y = cover.block(LEFT + 8, y, WIDTH - 8, words, 9.5, 400) + 1.6;
  });
  y += 3;
  cover.part(y, 'The weeks', `at least ${letter.hours} hours`);
  y += 12;
  const cols: [string, number, number][] = [['Week', 0, 18], ['Days', 20, 50], ['Days present', 74, 26], ['Hours', 104, 24], ['Signature of the supervisor', 132, 46]];
  cols.forEach(([words, x]) => cover.text(LEFT + x, y, words, 8, 600, INK.grey));
  y += 2;
  for (let w = 0; w < letter.weeks; w += 1) {
    const week = days.slice(w * 5, w * 5 + 5);
    cover.text(LEFT, y + 7.4, String(w + 1), 10, 800, INK.black);
    cover.text(LEFT + 20, y + 7.4, `${dayMonth(week[0])} to ${dayMonth(week[4])}`, 9, 400, INK.black);
    cols.slice(2).forEach(([, x, width]) => cover.line(LEFT + x, LEFT + x + width, y + 8.6));
    y += 11;
  }
  cover.text(LEFT + 20, y + 7.4, 'Together', 10, 800, INK.black);
  cols.slice(2, 4).forEach(([, x, width]) => cover.line(LEFT + x, LEFT + x + width, y + 8.6, 0.5));

  const weeks = Array.from({ length: letter.weeks }, (_, w) => {
    const s = sheet(letter, extras, `Logbook, week ${w + 1}`, `Page ${w + 2} of ${all}`);
    const week = days.slice(w * 5, w * 5 + 5);
    let at = 48.6;
    const n = fitText(letter.studentName, WIDTH, 1, [9.5, 8.5, 7.5, 6.5], 600, extras.measure);
    s.text(LEFT, at, n.lines.join(' '), n.size, 600, INK.black);
    at += 3;
    const x = LEFT + 37;
    week.forEach((iso) => {
      s.shapes.push({ kind: 'rect', x: LEFT, y: at, w: 33, h: 33.4, r: 2.4, fill: INK.milk });
      s.text(LEFT + 3, at + 6.4, weekday(iso), 10, 800, INK.black);
      s.text(LEFT + 3, at + 11, dayMonth(iso), 8.5, 400, INK.black);
      s.write(LEFT + 3, at + 21, 27, 'Came');
      s.write(LEFT + 3, at + 29.6, 27, 'Left');
      s.write(x, at + 6.4, RIGHT - x, 'Work and tools');
      s.write(x, at + 14.5, RIGHT - x, '');
      s.write(x, at + 22.6, RIGHT - x, 'Learnt');
      s.write(x, at + 30.7, RIGHT - x, 'Problem and solution');
      at += 35.2;
    });
    at += 0.5;
    s.part(at, 'This week');
    at += 13;
    s.write(LEFT, at, half, 'I can do alone now');
    s.write(second, at, half, 'Difficult was');
    at += 7.5;
    s.write(LEFT, at, half, 'Next week I want');
    s.write(second, at, half, 'Hours of this week');
    at += 9;
    s.text(LEFT, at, 'Supervisor: one sentence, signature, date and stamp', 8, 600, INK.grey);
    s.line(LEFT, LEFT + 126, at + 9);
    s.line(LEFT, LEFT + 126, at + 17.5);
    s.stamp(LEFT + 132, at - 3, 46, 21);
    return page(s, `Week ${w + 1}`);
  });
  return [page(cover, 'Logbook'), ...weeks];
}

/** The tasks that the learner can do, signed one by one. */
export function skillsListPages(letter: TrainingLetter, extras: DocumentExtras): PaperPage[] {
  const s = sheet(letter, extras, 'List of skills', 'Page 1 of 1');
  let y = s.who(49.5, about(letter)) + 1.5;
  y = s.block(LEFT, y, WIDTH, 'For the supervisor: tick one box for each task that you saw, and sign the line. The learner needs at least five tasks done alone for full marks.', 9, 400) + 1.5;
  s.part(y, 'Tasks');
  y += 12.5;
  const cols: [string, number][] = [['Alone', 86], ['With help', 104], ['Seen', 121]];
  cols.forEach(([words, x]) => s.text(LEFT + x, y, words, 8, 600, INK.grey, 'center'));
  s.text(LEFT + 134, y, 'Signature and date', 8, 600, INK.grey);
  y += 2;
  const tasks = /\bII\b/.test(letter.moduleTitle) ? SKILLS.second : SKILLS.first;
  [...tasks, '', '', '', ''].forEach((words, i) => {
    const weight: FontWeight = 400;
    s.text(LEFT, y + 9, `${i + 1}`, 9, 800, INK.blue);
    if (words) s.text(LEFT + 7, y + 9, words, 9.5, weight, INK.black);
    else s.line(LEFT + 7, LEFT + 76, y + 10);
    cols.forEach(([, x]) => s.box(LEFT + x - 2, y + 9));
    s.line(LEFT + 134, RIGHT, y + 10);
    y += 12.4;
  });
  y += 6.5;
  s.block(LEFT, y, WIDTH, 'Lines without words are for other tasks at this workplace.', 8.5, 400, INK.grey);
  y += 7;
  s.field(LEFT, y, half, 'Name and signature of the supervisor');
  s.stamp(second, y - 3, half, 22);
  return [page(s, 'List of skills')];
}
