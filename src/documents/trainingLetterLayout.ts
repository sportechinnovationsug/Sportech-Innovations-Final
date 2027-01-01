import type { ServiceId } from '../types';
import { ACADEMY_CERTIFICATE_THEMES } from '../utils/certificateConfig';
import { band, documentDate, signatures, wordmark, type DocumentExtras } from './certificateLayout';
import { NOTE_PAPERS } from './notesLayout';
import { INK, PT, fitText, tinyLine, wrapText, type FontWeight, type PaperPage, type Shape } from './shapes';

/** The letter with which a learner asks a workplace for industrial training. It shows no marks, no age and no phone number of the learner. */
export interface TrainingLetter {
  id: string;
  number: string;
  issuedAt: string;
  status: 'active' | 'revoked';
  studentName: string;
  courseTitle: string;
  serviceId: ServiceId;
  moduleTitle: string;
  moduleCode?: string;
  workplace: string;
  town: string;
  from: string;
  until: string;
  weeks: number;
  hours: number;
  /** Modules that the learner has finished. */
  studied: string[];
  revokedAt?: string;
  /** Why an administrator cancelled it. */
  revokedReason?: string;
}

/** How a workplace reaches Sportech: the contact page of the site. */
export interface LetterContact {
  email: string;
  phone?: string;
}

export const LEFT = 16;
export const WIDTH = 178;
export const RIGHT = LEFT + WIDTH;

/** An A4 page of the training, with the head, the foot and the watermark of the notes. */
export function trainingSheet(letter: TrainingLetter, extras: DocumentExtras, title: string, name: string, isLetter = true) {
  const { measure } = extras;
  const theme = ACADEMY_CERTIFICATE_THEMES[letter.serviceId] || ACADEMY_CERTIFICATE_THEMES['coach-education'];
  const shapes: Shape[] = [{ kind: 'rect', x: 0, y: 0, w: 210, h: 297, fill: INK.white }];
  const text = (x: number, y: number, words: string, size: number, weight: FontWeight, color: string, align?: 'center' | 'right') =>
    shapes.push({ kind: 'text', x, y, text: words, size, weight, color, ...(align ? { align } : {}) });
  const block = (x: number, y: number, width: number, words: string, size: number, weight: FontWeight, color = INK.black, high = 1.42) => {
    wrapText(words, width, size, weight, measure).forEach((line) => {
      text(x, y, line, size, weight, color);
      y += size * PT * high;
    });
    return y;
  };
  // Behind everything: the faint logo of the academy, as in the notes.
  const mark = extras.logos?.watermark;
  if (mark) {
    const k = 116 / Math.max(mark.width, mark.height);
    shapes.push({ kind: 'image', x: 105 - (mark.width * k) / 2, y: 166 - (mark.height * k) / 2, w: mark.width * k, h: mark.height * k, href: mark.href });
  }
  // The head, as in the notes.
  const soft = NOTE_PAPERS.white.soft;
  shapes.push(
    extras.textures?.head ? { kind: 'image', x: 8, y: 8, w: 194, h: 34, href: extras.textures.head } : { kind: 'rect', x: 8, y: 8, w: 194, h: 34, r: 6, fill: INK.milk },
    { kind: 'rect', x: 8, y: 8, w: 194, h: 34, r: 6, stroke: NOTE_PAPERS.white.line, line: 0.35 },
    wordmark(LEFT, 17.4, 34, INK.black)
  );
  text(LEFT + 36.5, 17.4, 'Education', 9.5, 600, INK.black);
  const code = letter.moduleCode || letter.moduleTitle;
  const chip = fitText(code, 60, 1, [9, 8, 7], 800, measure);
  const wide = measure(chip.lines[0], chip.size, 800) + 6;
  shapes.push({ kind: 'rect', x: LEFT, y: 20.4, w: wide, h: 6.4, r: 3.2, fill: INK.blue });
  text(LEFT + wide / 2, 24.7, chip.lines[0], chip.size, 800, INK.white, 'center');
  if (letter.moduleCode) text(LEFT + wide + 3, 24.7, letter.moduleTitle, 9, 600, INK.black);
  text(LEFT, 34, title, 18, 800, INK.black);
  text(LEFT, 38.8, theme.academyDefaultName, 8.5, 400, soft);
  if (extras.isSample) shapes.push(...band(RIGHT, 12.5, 'Sample, not valid', INK.grey, measure));
  else if (letter.status === 'revoked') shapes.push(...band(RIGHT, 12.5, 'Cancelled, not valid', INK.red, measure));

  // The foot, as in the notes, with the number of the letter.
  shapes.push({ kind: 'line', x1: LEFT, y1: 278, x2: RIGHT, y2: 278, stroke: NOTE_PAPERS.white.accent, line: 0.5 });
  text(LEFT, 282, title, 8, 400, soft);
  text(RIGHT, 282, name, 8, 600, INK.black, 'right');
  let x = LEFT;
  for (const l of [extras.logos?.innovations, extras.logos?.education]) {
    if (!l) continue;
    const k = Math.min(18 / l.width, 7 / l.height);
    shapes.push({ kind: 'image', x, y: 287.4 - (l.height * k) / 2, w: l.width * k, h: l.height * k, href: l.href });
    x += l.width * k + 3;
  }
  text(RIGHT, 286, isLetter ? `Check this letter at ${extras.site} with the number ${letter.number}.` : `Belongs to the letter ${letter.number}. Check it at ${extras.site}.`, 6.2, 600, soft, 'right');
  text(RIGHT, 289.8, `© ${new Date(letter.issuedAt).getFullYear()} Sportech Innovations. All rights reserved.`, 8, 400, soft, 'right');
  shapes.push(tinyLine(letter.number, LEFT, 292, WIDTH, INK.grey, measure));
  return { shapes, text, block };
}

/** Two A4 pages: the letter, and the answer of the workplace to fill in, sign and stamp. */
export function trainingLetterPages(letter: TrainingLetter, contact: LetterContact, extras: DocumentExtras): PaperPage[] {
  const { measure } = extras;
  const time = `${documentDate(letter.from)} to ${documentDate(letter.until)}`;

  const paper = (title: string, name: string) => trainingSheet(letter, extras, title, name);

  // The letter
  const one = paper('Introductory letter', 'Page 1 of 2');
  let y = 50.5;
  one.text(RIGHT, y, documentDate(letter.issuedAt), 9.5, 600, INK.black, 'right');
  one.text(RIGHT, y + 5, letter.number, 7.4, 400, INK.grey, 'right');
  ['The Manager', letter.workplace, letter.town].forEach((line, i) => {
    y = one.block(LEFT, y, 108, line, 9.5, i === 1 ? 800 : 400);
  });
  y += 5;
  y = one.block(LEFT, y, WIDTH, 'Dear Sir or Madam,', 9.5, 400) + 2.5;
  const about = fitText(`A place for industrial training for ${letter.studentName}`, WIDTH, 2, [14, 13, 12], 800, measure);
  y = one.block(LEFT, y + 1.5, WIDTH, about.lines.join(' '), about.size, 800, INK.blue, 1.25) + 1.5;
  y = one.block(LEFT, y, WIDTH, `${letter.studentName} studies the course ${letter.courseTitle} with Sportech Education. ${letter.moduleTitle} is a part of this course: at least ${letter.weeks} weeks of real work in a workplace. We kindly ask you to offer our learner a place for this time.`, 9.5, 400) + 1;

  const facts: [string, string][] = [
    ['Time that we ask for', time],
    ['Hours', `at least ${letter.hours}`],
    ['Module', [letter.moduleTitle, letter.moduleCode].filter(Boolean).join(', ')],
  ];
  const wide = [70, 32, 76];
  one.shapes.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: 15, r: 3.5, fill: INK.milk, stroke: INK.border, line: 0.25 });
  let left = LEFT + 4;
  facts.forEach(([label, value], i) => {
    if (i) one.shapes.push({ kind: 'line', x1: left - 4, y1: y + 3, x2: left - 4, y2: y + 12, stroke: INK.border, line: 0.25 });
    one.text(left, y + 5.6, label, 7.4, 400, INK.grey);
    const v = fitText(value, wide[i] - 6, 1, [9.5, 8.8, 8, 7.2, 6.4], 800, measure);
    one.text(left, y + 11.2, v.lines.join(' '), v.size, 800, INK.black);
    left += wide[i];
  });
  y += 22.5;

  const heading = (words: string) => {
    y = one.block(LEFT, y, WIDTH, words, 11, 800, INK.black, 1.3) + 1;
  };
  if (letter.studied.length) {
    heading('What our learner has studied');
    y = one.block(LEFT, y, WIDTH, `${letter.studied.join(', ')}.`, 9.5, 400) + 3;
  }
  heading('What we ask of you');
  [
    'Name one person as the supervisor, who gives the learner tasks and advice.',
    'Explain your rules for work and safety on the first day.',
    'Sign and stamp the logbook of the learner once a week.',
    'Fill in our form at the end. You give 40 of the 100 marks: for attendance, time, discipline and safety, and initiative.',
  ].forEach((words, i) => {
    one.shapes.push({ kind: 'circle', x: LEFT + 2.4, y: y - 1.2, r: 2.4, fill: INK.blue });
    one.text(LEFT + 2.4, y - 0.15, String(i + 1), 7.6, 800, INK.white, 'center');
    y = one.block(LEFT + 8, y, WIDTH - 8, words, 9.5, 400) + 1.1;
  });
  y += 2;
  heading('What you can expect');
  y = one.block(LEFT, y, WIDTH, 'An educator of Sportech talks with you in the middle and at the end of the training. Our learner follows your rules and keeps the affairs of your workplace secret. You decide whether you help with transport, lunch or pay. Nobody may ask the learner for money for this place.', 9.5, 400) + 2.5;
  y = one.block(LEFT, y, WIDTH, `Please give your answer on the second page. You can also write to us at ${contact.email}${contact.phone ? ` or call ${contact.phone}` : ''}. Thank you for helping our learner to gain real experience.`, 9.5, 400) + 2;
  one.text(LEFT, y, 'Yours faithfully,', 9.5, 400, INK.black);

  one.shapes.push(...signatures(LEFT, 265, 120, extras));
  if (extras.qr) {
    one.shapes.push({ kind: 'rect', x: 170, y: 250, w: 24, h: 24, r: 2.6, fill: INK.white, stroke: INK.border, line: 0.25 }, { kind: 'image', x: 171.2, y: 251.2, w: 21.6, h: 21.6, href: extras.qr });
    one.text(167, 260.6, 'Scan to check', 7.4, 600, INK.black, 'right');
    one.text(167, 264.2, 'this letter', 7.4, 600, INK.black, 'right');
  }

  // The answer
  const two = paper('Answer of the workplace', 'Page 2 of 2');
  y = 49.5;
  const who = fitText(letter.studentName, WIDTH, 1, [14, 13, 12, 11], 800, measure);
  y = two.block(LEFT, y, WIDTH, who.lines.join(' '), who.size, 800, INK.blue, 1.25);
  y = two.block(LEFT, y, WIDTH, `${letter.moduleTitle}, ${time}, at least ${letter.hours} hours`, 9, 600) + 3;

  const field = (x: number, at: number, w: number, label: string) => {
    two.text(x, at, label, 8, 600, INK.grey);
    two.shapes.push({ kind: 'line', x1: x, y1: at + 9.6, x2: x + w, y2: at + 9.6, stroke: INK.black, line: 0.2 });
  };
  const box = (x: number, at: number, words: string, weight: FontWeight = 400) => {
    two.shapes.push({ kind: 'rect', x, y: at - 3.3, w: 4, h: 4, r: 0.8, stroke: INK.black, line: 0.3 });
    two.text(x + 6, at, words, 9, weight, INK.black);
  };
  const part = (words: string) => {
    two.shapes.push({ kind: 'rect', x: LEFT, y, w: WIDTH, h: 7, r: 2.4, fill: INK.black });
    two.text(LEFT + 4, y + 4.8, words, 9, 800, INK.white);
    y += 13;
  };
  const half = (WIDTH - 8) / 2;
  const right = LEFT + half + 8;

  part('1. The workplace');
  box(LEFT, y, 'Yes, we offer this place', 800);
  box(right, y, 'No, we have no place at this time', 800);
  y += 7;
  field(LEFT, y, half, 'Name of the workplace');
  field(right, y, half, 'Address and town');
  y += 15;
  field(LEFT, y, half, 'First day and last day');
  field(right, y, half, 'Working days and hours');
  y += 15;
  field(LEFT, y, half, 'Name and position of the supervisor');
  field(right, y, half, 'Telephone and email of the supervisor');
  y += 16.5;
  two.text(LEFT, y, 'Work that the learner can do with you', 8, 600, INK.grey);
  y += 5.6;
  ['Office work', 'Help for users', 'Cleaning and repair', 'Installation', 'Networks', 'Websites', 'Programs and data', 'Design and printing'].forEach((words, i) => box(LEFT + (i % 4) * (WIDTH / 4), y + Math.floor(i / 4) * 6.4, words));
  y += 13.5;
  field(LEFT, y + 10, half, 'Name, signature and date');
  two.shapes.push({ kind: 'rect', x: right, y: y - 2, w: half, h: 22, r: 3, stroke: INK.border, line: 0.4 });
  two.text(right + half / 2, y + 10, 'Stamp', 9, 400, INK.grey, 'center');
  y += 29;

  part('2. The learner');
  y = two.block(LEFT, y - 1, WIDTH, 'I come every working day and on time. I follow the rules of the workplace and work safely. I keep everything secret that I see there. I write my logbook every day, and I hand in my report.', 9, 400) + 2;
  field(LEFT, y, half, 'Signature');
  field(right, y, half, 'Date');
  y += 18;

  part('3. The parent or guardian, only when the learner is under 18');
  y = two.block(LEFT, y - 1, WIDTH, 'I know the workplace, the working hours and the supervisor, and I agree with this training.', 9, 400) + 2;
  field(LEFT, y, half, 'Name and telephone');
  field(right, y, half, 'Signature and date');
  y += 19;
  two.block(LEFT, Math.min(y, 275), WIDTH, 'Learner: send a photo of this page to your educator before the first day. Keep the paper for your report.', 9, 600, INK.blue);

  return [one, two].map((p): PaperPage => ({ width: 210, height: 297, shapes: p.shapes }));
}
