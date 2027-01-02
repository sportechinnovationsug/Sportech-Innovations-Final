import { jsPDF } from 'jspdf';
import { type FontWeight, type PaperPage, type Shape } from './shapes';
import { DOCUMENT_FONTS } from './assets';

/** A picture of the notes as data, because the PDF tool cannot load an address itself. */
async function pictureData(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('A picture of the document could not be loaded.');
  const blob = await res.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('A picture of the document could not be loaded.'));
    reader.readAsDataURL(blob);
  });
}

/** Only here because the PDF tool wants its fonts as base64. */
async function fontData(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error('The letters of the document could not be loaded.');
  const bytes = new Uint8Array(await res.arrayBuffer());
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(out);
}

const FAMILY = 'SportechDocument';
const style = (w: FontWeight) => `w${w}`;

function pathOps(d: string, x: number, y: number, k: number): { op: string; c: number[] }[] {
  return (d.match(/[MLCZ][^MLCZ]*/g) || []).map((part) => {
    const c = part.slice(1).trim().split(/[\s,]+/).filter(Boolean).map(Number).map((n, i) => (i % 2 ? y : x) + n * k);
    return { op: { M: 'm', L: 'l', C: 'c', Z: 'h' }[part[0]]!, c };
  });
}

function paint(doc: jsPDF, s: Shape, pictures: Map<string, string>): void {
  if (s.kind === 'image') {
    // Pictures that are the same are stored once.
    const data = pictures.get(s.href) ?? s.href;
    doc.addImage(data, data.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG', s.x, s.y, s.w, s.h, undefined, 'FAST');
    return;
  }
  if (s.kind === 'text') {
    doc.setFont(FAMILY, style(s.weight));
    doc.setFontSize(s.size);
    doc.setTextColor(s.color);
    doc.text(s.text, s.x, s.y, { align: s.align || 'left', angle: s.turn ? -s.turn : 0 });
    return;
  }
  if (s.kind === 'line') {
    doc.setDrawColor(s.stroke);
    doc.setLineWidth(s.line);
    doc.line(s.x1, s.y1, s.x2, s.y2);
    return;
  }
  if (s.fill) doc.setFillColor(s.fill);
  if (s.stroke) {
    doc.setDrawColor(s.stroke);
    doc.setLineWidth(s.line || 0.2);
  }
  const how = s.fill && s.stroke ? 'FD' : s.fill ? 'F' : 'S';
  if (s.kind === 'rect') {
    if (s.r) doc.roundedRect(s.x, s.y, s.w, s.h, s.r, s.r, how);
    else doc.rect(s.x, s.y, s.w, s.h, how);
  } else if (s.kind === 'circle') doc.circle(s.x, s.y, s.r, how);
  else {
    doc.path(pathOps(s.d, s.x, s.y, s.scale));
    if (s.fill) doc.fill();
    else doc.stroke();
  }
}

export async function documentPdf(pages: PaperPage[], about: { title: string; subject: string; number: string; author?: string }): Promise<jsPDF> {
  const first = pages[0];
  const doc = new jsPDF({ unit: 'mm', format: [first.width, first.height], orientation: first.width > first.height ? 'landscape' : 'portrait', compress: true });
  for (const font of DOCUMENT_FONTS) {
    doc.addFileToVFS(`${style(font.weight)}.ttf`, await fontData(font.url));
    doc.addFont(`${style(font.weight)}.ttf`, FAMILY, style(font.weight), undefined, 'Identity-H');
  }
  doc.setProperties({ title: about.title, subject: about.subject, author: about.author || 'Sportech Education', creator: about.author || 'Sportech Education', keywords: about.number });
  doc.setLanguage('en-GB');
  const pictures = new Map<string, string>();
  for (const s of pages.flatMap((p) => p.shapes)) if (s.kind === 'image' && s.href.startsWith('/') && !pictures.has(s.href)) pictures.set(s.href, await pictureData(s.href));
  pages.forEach((page, i) => {
    if (i) doc.addPage([page.width, page.height], page.width > page.height ? 'landscape' : 'portrait');
    page.shapes.forEach((s) => paint(doc, s, pictures));
    if (page.name && page.name !== pages[i - 1]?.name) doc.outline.add(null, page.name, { pageNumber: i + 1 });
  });
  return doc;
}

