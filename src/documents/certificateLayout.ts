import type { IssuedCertificate } from '../types';
import { ACADEMY_CERTIFICATE_THEMES } from '../utils/certificateConfig';
import { gpaLabel } from '../utils/gradeScale';
import { certificateSubcategory } from '../utils/educationLevels';
import { INK, PT, fitText, pitchLines, seal, tinyLine, wrapText, type Measure, type PaperPage, type Picture, type Shape, type Textures } from './shapes';
import type { NoteLogos } from './assets';
import { WORDMARK } from './wordmark';

export interface DocumentSigner {
  slot: number;
  fullName: string;
  jobTitle: string;
  picture?: Picture | null;
}

export interface DocumentExtras {
  logo?: Picture | null;
  qr?: string | null;
  /** The short address that a person can type, e.g. "example.com". */
  site: string;
  signers: DocumentSigner[];
  measure: Measure;
  textures?: Textures;
  /** The watermark and the two small logos of the notes, for the papers of a training. */
  logos?: NoteLogos | null;
  /** Only a picture of how it looks, in the admin pages. */
  isSample?: boolean;
}

export const documentDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kampala' }).format(d);
};

export const OWN_DOCUMENT_NOTE = 'Issued by Sportech Education for its own programme. It is not an award or licence of a national examination body or federation.';

export function wordmark(x: number, y: number, width: number, color: string): Shape {
  return { kind: 'path', d: WORDMARK.d, x, y, scale: width / WORDMARK.width, fill: color };
}

/** The academy's logo on a white disc. Without a logo: its three letters. */
export function logoDisc(x: number, y: number, r: number, logo: Picture | null | undefined, code: string): Shape[] {
  const disc: Shape = { kind: 'circle', x, y, r, fill: INK.white };
  if (!logo) return [disc, { kind: 'text', x, y: y + r * 0.2, text: code, size: r * 1.7, weight: 800, color: INK.black, align: 'center' }];
  return [disc, { kind: 'image', x: x - r, y: y - r, w: r * 2, h: r * 2, href: logo.href }];
}

/** The people who sign. When nobody does, it says how to check the document instead. */
export function signatures(x: number, y: number, width: number, extras: DocumentExtras): Shape[] {
  const list = [...extras.signers].sort((a, b) => a.slot - b.slot).slice(0, 2);
  if (!list.length) {
    return wrapText('Issued electronically and kept in the register of Sportech Education. It is valid without a signature: check it with the code.', width, 8.5, 400, extras.measure)
      .map((text, i): Shape => ({ kind: 'text', x, y: y - 6 + i * 4.2, text, size: 8.5, weight: 400, color: INK.grey }));
  }
  const gap = 10;
  const each = Math.min(62, (width - gap * (list.length - 1)) / list.length);
  return list.flatMap((s, i): Shape[] => {
    const left = x + i * (each + gap);
    const shapes: Shape[] = [{ kind: 'line', x1: left, y1: y, x2: left + each, y2: y, stroke: INK.black, line: 0.25 }];
    if (s.picture) {
      const scale = Math.min((each - 6) / s.picture.width, 15 / s.picture.height);
      shapes.push({ kind: 'image', x: left + 2, y: y - s.picture.height * scale + 1, w: s.picture.width * scale, h: s.picture.height * scale, href: s.picture.href });
    }
    const name = fitText(s.fullName, each, 1, [9.5, 8.5, 7.5], 800, extras.measure);
    const title = fitText(s.jobTitle, each, 1, [8, 7.2, 6.5], 400, extras.measure);
    name.lines.forEach((text, n) => shapes.push({ kind: 'text', x: left, y: y + 4.6 + n * 3.8, text, size: name.size, weight: 800, color: INK.black }));
    title.lines.forEach((text, n) => shapes.push({ kind: 'text', x: left, y: y + 8.6 + (name.lines.length - 1) * 3.8 + n * 3.2, text, size: title.size, weight: 400, color: INK.grey }));
    return shapes;
  });
}

/** A band over the document when it is cancelled, or only a sample. */
export function band(x: number, y: number, text: string, color: string, measure: Measure): Shape[] {
  const w = measure(text, 10, 800) + 12;
  return [
    { kind: 'rect', x: x - w, y, w, h: 9, r: 4.5, fill: color },
    { kind: 'text', x: x - w / 2, y: y + 6, text, size: 10, weight: 800, color: INK.white, align: 'center' },
  ];
}

/**
 * An A4 page, lying. The certificate of a course has a field with the milky texture on a white page; that of one module
 * a blue field on a page with the texture.
 */
export function certificatePage(cert: IssuedCertificate, extras: DocumentExtras): PaperPage {
  const { measure } = extras;
  const theme = ACADEMY_CERTIFICATE_THEMES[cert.serviceId] || ACADEMY_CERTIFICATE_THEMES['coach-education'];
  const isModule = Boolean(cert.moduleTitle);
  const onField = isModule ? INK.white : INK.black;
  const accent = isModule ? INK.blue : INK.black;
  const { page, field } = extras.textures || {};
  const shapes: Shape[] = [
    { kind: 'rect', x: 0, y: 0, w: 297, h: 210, fill: isModule ? INK.milk : INK.white },
    ...(isModule && page ? [{ kind: 'image', x: 0, y: 0, w: 297, h: 210, href: page } as Shape] : []),
    // The field with the brand
    ...(isModule
      ? [{ kind: 'rect', x: 8, y: 8, w: 78, h: 194, r: 7, fill: INK.blue } as Shape]
      : [
          field ? ({ kind: 'image', x: 8, y: 8, w: 78, h: 194, href: field } as Shape) : ({ kind: 'rect', x: 8, y: 8, w: 78, h: 194, r: 7, fill: INK.milk } as Shape),
          { kind: 'rect', x: 8, y: 8, w: 78, h: 194, r: 7, stroke: INK.border, line: 0.3 } as Shape,
        ]),
    ...pitchLines(12, 12, 70, 186, isModule ? '#7C9DFF' : INK.milkLine, 0.35, false),
    wordmark(21, 60, 52, onField),
    { kind: 'text', x: 47, y: 66.2, text: 'Education', size: 10, weight: 600, color: onField, align: 'center' },
    ...logoDisc(47, 105, 18.5, extras.logo, theme.shortCode),
    ...(isModule ? [] : [{ kind: 'circle', x: 47, y: 105, r: 18.5, stroke: INK.blue, line: 0.7 } as Shape]),
  ];
  const academy = wrapText(theme.academyDefaultName, 60, 11, 800, measure);
  academy.forEach((text, i) => shapes.push({ kind: 'text', x: 47, y: 134.5 + i * 5, text, size: 11, weight: 800, color: onField, align: 'center' }));

  // The code stands in the penalty area
  if (extras.qr) {
    shapes.push({ kind: 'rect', x: 34.5, y: 171.6, w: 25, h: 25, r: 2.5, fill: INK.white }, { kind: 'image', x: 35.6, y: 172.7, w: 22.8, h: 22.8, href: extras.qr });
  }
  const number = fitText(cert.verificationId, 64, 1, [7.4, 6.8, 6.2], 600, measure);
  shapes.push(
    { kind: 'text', x: 47, y: 160.5, text: 'Scan to check', size: 9, weight: 800, color: onField, align: 'center' },
    { kind: 'text', x: 47, y: 165.5, text: number.lines.join(''), size: number.size, weight: 600, color: onField, align: 'center' }
  );

  // The words
  const x = 99;
  const width = 186;
  let y = 27;
  const say = (text: string, size: number, weight: 400 | 600 | 800, color: string, lineHeight = 1.28) => {
    shapes.push({ kind: 'text', x, y, text, size, weight, color });
    y += size * PT * lineHeight;
  };
  say(isModule ? 'Certificate of module completion' : 'Certificate of completion', 24, 800, INK.black);
  y += 7;
  say('This certifies that', 11, 400, INK.grey);
  const name = fitText(cert.recipientName, width, 1, [38, 34, 30, 26, 23], 800, measure);
  y += name.size * PT * 0.72;
  name.lines.forEach((text) => say(text, name.size, 800, INK.blue, 1.12));
  y += 1.5;
  say(isModule ? 'has completed all the notes, practical work and assessments of the module' : 'has completed all the modules, practical work and assessments of the course', 11, 400, INK.grey);
  y += 4.5;
  const title = fitText(cert.moduleTitle || cert.courseTitle, width, 2, [21, 18, 16, 14], 800, measure);
  title.lines.forEach((text) => say(text, title.size, 800, INK.black, 1.2));
  y += 0.5;
  if (isModule) {
    wrapText(`${[cert.moduleCode, cert.moduleTerm].filter(Boolean).join(', ')}${cert.moduleCode || cert.moduleTerm ? '. ' : ''}One module of the course ${cert.courseTitle}, not the whole course.`, width, 10, 400, measure)
      .forEach((text) => say(text, 10, 400, INK.black));
  } else {
    const about = [cert.category, certificateSubcategory(cert)].filter(Boolean).join(', ');
    if (about) wrapText(about, width, 10, 400, measure).forEach((text) => say(text, 10, 400, INK.black));
  }

  // The facts, on a white card as in the app
  const facts: [string, string][] = [['Issued', documentDate(cert.issuedAt)]];
  // No percentages: a course has a class and a CGPA, a module has a grade.
  if (!isModule && cert.awardClass) facts.push(['Class of the award', cert.awardClass]);
  else if (cert.totalUnitsCount) facts.push(['Parts completed', `${cert.completedUnitsCount ?? cert.totalUnitsCount} of ${cert.totalUnitsCount}`]);
  if (!isModule && typeof cert.cgpa === 'number') facts.push(['CGPA', gpaLabel(cert.cgpa)]);
  if (isModule && cert.approvedGradeLetter) facts.push(['Grade', cert.approvedGradeLetter]);
  if (cert.level && cert.level !== 'All Levels') facts.push(['Level', cert.level]);
  const cardY = Math.max(y + 1, 125);
  shapes.push({ kind: 'rect', x, y: cardY, w: width, h: 19, r: 5, fill: isModule ? INK.white : INK.milk, stroke: INK.border, line: 0.25 });
  // The class is a long text, so it gets more room. All facts have the same size.
  const shares = facts.map(([label]) => (label === 'Class of the award' ? 2.2 : label === 'Issued' && cert.awardClass ? 1.2 : 1));
  const share = width / shares.reduce((a, b) => a + b, 0);
  const sizes = [11.5, 10.5, 9.5, 8.5];
  const factSize = Math.min(...facts.map(([, value], i) => fitText(value, share * shares[i] - 9, 1, sizes, 800, measure).size));
  facts.forEach(([label, value], i) => {
    const left = x + 6 + share * shares.slice(0, i).reduce((a, b) => a + b, 0);
    if (i) shapes.push({ kind: 'line', x1: left - 6, y1: cardY + 4.5, x2: left - 6, y2: cardY + 14.5, stroke: INK.border, line: 0.25 });
    shapes.push({ kind: 'text', x: left, y: cardY + 7.4, text: label, size: 8, weight: 400, color: INK.grey });
    shapes.push({ kind: 'text', x: left, y: cardY + 13.6, text: value, size: factSize, weight: 800, color: INK.black });
  });

  shapes.push(...signatures(x, 174, 138, extras));
  shapes.push(...seal(268, 171, 16, 'SPORTECH EDUCATION • KAMPALA, UGANDA • ', accent, measure), wordmark(259, 172.1, 18, INK.white));

  const note = wrapText(OWN_DOCUMENT_NOTE, width, 7, 400, measure);
  note.forEach((text, i) => shapes.push({ kind: 'text', x, y: 194.5 + i * 3, text, size: 7, weight: 400, color: INK.grey }));
  shapes.push({ kind: 'text', x, y: 194.5 + note.length * 3, text: `Check it at ${extras.site} with the number ${cert.verificationId}.`, size: 7, weight: 600, color: INK.grey });
  shapes.push(tinyLine(cert.verificationId, x, 203.2, width, INK.grey, measure));

  if (extras.isSample) shapes.push(...band(285, 17.5, 'Sample, not valid', INK.grey, measure));
  else if (cert.status === 'revoked') shapes.push(...band(285, 17.5, 'Cancelled, not valid', INK.red, measure));
  return { width: 297, height: 210, shapes };
}
