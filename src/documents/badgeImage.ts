import { auth } from '../backend/compat/instances';
import type { IssuedCertificate } from '../types';
import { WORDMARK } from './wordmark';
import { INK, wrapText, type Measure } from './shapes';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (bytes: Uint8Array): number => {
  let c = 0xffffffff;
  for (const b of bytes) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** Puts the signed badge inside the picture, where badge wallets look for it (Open Badges 3.0, "baking" a PNG). */
export function bakeBadge(png: Uint8Array, badge: string): Uint8Array {
  const text = new TextEncoder().encode(`openbadgecredential\0\0\0\0\0${badge}`);
  const chunk = new Uint8Array(12 + text.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, text.length);
  chunk.set(new TextEncoder().encode('iTXt'), 4);
  chunk.set(text, 8);
  view.setUint32(8 + text.length, crc32(chunk.subarray(4, 8 + text.length)));
  // After the signature (8) and the first chunk, IHDR (25).
  const out = new Uint8Array(png.length + chunk.length);
  out.set(png.subarray(0, 33));
  out.set(chunk, 33);
  out.set(png.subarray(33), 33 + chunk.length);
  return out;
}

/** The picture of the badge: a round field of the brand with the name of the course or module. */
export function drawBadge(cert: IssuedCertificate, measure: Measure): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 800;
  const g = canvas.getContext('2d')!;
  const field = cert.moduleTitle ? INK.blue : INK.black;
  const circle = (r: number, fill?: string, stroke?: string, line = 0) => {
    g.beginPath();
    g.arc(400, 400, r, 0, Math.PI * 2);
    if (fill) (g.fillStyle = fill), g.fill();
    if (stroke) (g.strokeStyle = stroke), (g.lineWidth = line), g.stroke();
  };
  circle(392, INK.white);
  circle(376, field);
  g.save();
  g.beginPath();
  g.arc(400, 400, 356, 0, Math.PI * 2);
  g.clip();
  g.strokeStyle = cert.moduleTitle ? '#5C85FF' : '#3A3A3A';
  g.lineWidth = 5;
  g.strokeRect(-20, 640, 840, 300);
  g.strokeRect(-20, -120, 840, 300);
  g.restore();
  circle(356, undefined, INK.white, 6);
  g.save();
  g.translate(240, 156);
  g.scale(320 / WORDMARK.width, 320 / WORDMARK.width);
  g.fillStyle = INK.white;
  g.fill(new Path2D(WORDMARK.d));
  g.restore();
  g.textAlign = 'center';
  g.fillStyle = INK.white;
  const font = (weight: number, size: number) => (g.font = `${weight} ${size}px 'Sportech Document', 'Plus Jakarta Sans', sans-serif`);
  font(600, 30);
  g.fillText(cert.moduleTitle ? 'Module completed' : 'Course completed', 400, 272);
  // `measure` gives millimetres for points; the same letters in pixels are just larger.
  let size = 62;
  let lines: string[] = [];
  for (; size >= 26; size -= 4) {
    lines = wrapText(cert.moduleTitle || cert.courseTitle, 570 * (25.4 / 72), size, 800, measure);
    if (lines.length * size * 1.12 <= 250) break;
  }
  font(800, size);
  const top = 420 - ((lines.length - 1) * size * 1.12) / 2;
  lines.forEach((l, i) => g.fillText(l, 400, top + i * size * 1.12 + size * 0.34));
  font(600, 26);
  g.fillText('Sportech Education', 400, 672);
  return canvas;
}

export async function badgeFile(cert: IssuedCertificate, measure: Measure): Promise<Blob> {
  const token = await auth?.currentUser?.getIdToken().catch(() => null);
  if (!token) throw new Error('Please sign in first.');
  const res = await fetch('/api/badges/make', {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Sportech-Request': '1', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ number: cert.verificationId }),
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as { badge?: string; error?: string };
  if (!res.ok || !data.badge) throw new Error(data.error || 'The badge could not be made. Please try again.');
  const png = await new Promise<Blob | null>((done) => drawBadge(cert, measure).toBlob(done, 'image/png'));
  if (!png) throw new Error('The picture of the badge could not be made.');
  return new Blob([bakeBadge(new Uint8Array(await png.arrayBuffer()), data.badge) as BlobPart], { type: 'image/png' });
}

/** Opens the form of LinkedIn "Add licence or certification" with everything filled in. */
export function linkedInAddress(cert: IssuedCertificate, checkUrl: string): string {
  const d = new Date(cert.issuedAt);
  return `https://www.linkedin.com/profile/add?${new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: cert.moduleTitle ? `${cert.moduleTitle} (module of ${cert.courseTitle})` : cert.courseTitle,
    organizationName: 'Sportech Education',
    issueYear: String(d.getUTCFullYear()),
    issueMonth: String(d.getUTCMonth() + 1),
    certUrl: checkUrl,
    certId: cert.verificationId,
  })}`;
}
