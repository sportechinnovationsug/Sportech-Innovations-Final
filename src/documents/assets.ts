import { DEFAULT_BRANDING, getCustomBranding, type BrandingConfig, type ServiceBranding, clampLogoOffset, clampLogoScale } from '../utils/branding';
import { resolveCertificateBranding } from '../utils/certificateConfig';
import type { ServiceId } from '../types';
import { PT, type FontWeight, type Measure, type Picture, type Textures } from './shapes';

/** Plus Jakarta Sans (SIL Open Font License), with the letters of African and European names. */
export const DOCUMENT_FONTS: { weight: FontWeight; url: string }[] = [
  { weight: 400, url: '/fonts/document-regular.ttf?v=3' },
  { weight: 600, url: '/fonts/document-semibold.ttf?v=3' },
  { weight: 800, url: '/fonts/document-extrabold.ttf?v=3' },
];
const FAMILY = 'Sportech Document';

/** Measures with the same letters as the PDF. */
export async function loadMeasure(): Promise<Measure> {
  await Promise.all(DOCUMENT_FONTS.map((f) => document.fonts.load(`${f.weight} 20px '${FAMILY}'`, 'Aa')));
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.fontKerning = 'none';
  return (text, size, weight) => {
    ctx.font = `${weight} 100px '${FAMILY}', 'Plus Jakarta Sans', sans-serif`;
    return (ctx.measureText(text).width / 100) * size * PT;
  };
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('/')) img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => reject(new Error('timeout')), 6000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      reject(new Error('no image'));
    };
    img.src = src;
  });
}

/** Any picture as a PNG. Nothing when it cannot be loaded. */
export async function loadPicture(src: string | undefined | null): Promise<Picture | null> {
  if (!src) return null;
  try {
    const img = await loadImage(src);
    return { href: src, width: img.naturalWidth || 1, height: img.naturalHeight || 1 };
  } catch {
    return null;
  }
}

/** The logo of the academy in its white circle, with the size and place that the admin chose in Logos and Slogans. */
async function loadLogo(brand: ServiceBranding): Promise<Picture | null> {
  const src = brand.logoUrl?.trim();
  if (!src) return null;
  try {
    const img = await loadImage(src);
    const size = 480;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    ctx.clip();
    const iw = img.naturalWidth || size;
    const ih = img.naturalHeight || size;
    // A whole logo keeps the same edge as on the site (9%).
    const box = brand.objectFit === 'cover' ? size : size * 0.82;
    const k = (brand.objectFit === 'cover' ? Math.max(box / iw, box / ih) : Math.min(box / iw, box / ih)) * clampLogoScale(brand.logoScale, 1);
    const w = iw * k;
    const h = ih * k;
    ctx.drawImage(img, (size - w) / 2 + (clampLogoOffset(brand.offsetX, 0) / 100) * box, (size - h) / 2 + (clampLogoOffset(brand.offsetY, 0) / 100) * box, w, h);
    return { href: canvas.toDataURL('image/png'), width: size, height: size };
  } catch {
    return null;
  }
}

export async function loadAcademyLogo(serviceId: ServiceId, override?: BrandingConfig): Promise<Picture | null> {
  const { academy, global } = resolveCertificateBranding(serviceId, override);
  return (await loadLogo(academy)) || loadLogo(global);
}

/** The logos of the notes: the academy as a watermark, and the two brands for the foot of the page. */
export interface NoteLogos {
  watermark: Picture | null;
  watermarkOnBlack: Picture | null;
  innovations: Picture | null;
  education: Picture | null;
}

/** A logo without the empty room around it, `wide` dots at its longest side. `strength` makes it faint for a watermark. */
async function trimmedLogo(src: string | undefined, wide: number, strengths: number[]): Promise<(Picture | null)[]> {
  try {
    const img = await loadImage(src!.trim());
    const iw = img.naturalWidth || 1000;
    const ih = img.naturalHeight || 1000;
    const k = 1400 / Math.max(iw, ih);
    const canvas = document.createElement('canvas');
    const w = (canvas.width = Math.round(iw * k));
    const h = (canvas.height = Math.round(ih * k));
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, w, h);
    const dots = ctx.getImageData(0, 0, w, h).data;
    let [x0, y0, x1, y1] = [w, h, -1, -1];
    for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
      if (dots[(y * w + x) * 4 + 3] < 12) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    if (x1 < x0) return strengths.map(() => null);
    const cw = x1 - x0 + 1;
    const ch = y1 - y0 + 1;
    // From the first picture again, so that the lines of a drawing stay sharp.
    return strengths.map((strength) => {
      const out = document.createElement('canvas');
      const f = wide / Math.max(cw, ch);
      out.width = Math.max(1, Math.round(cw * f));
      out.height = Math.max(1, Math.round(ch * f));
      const c = out.getContext('2d')!;
      c.globalAlpha = strength;
      c.drawImage(img, -x0 * f, -y0 * f, w * f, h * f);
      return { href: out.toDataURL('image/png'), width: out.width, height: out.height };
    });
  } catch {
    return strengths.map(() => null);
  }
}

/** The logo of Sportech Innovations for the papers of the company. */
export async function loadCompanyLogo(): Promise<Picture | null> {
  const innovations = getCustomBranding()['sportech-innovations'] || DEFAULT_BRANDING['sportech-innovations'];
  return (await trimmedLogo(innovations.logoUrl, 480, [1]))[0];
}

export async function loadNoteLogos(serviceId: ServiceId): Promise<NoteLogos> {
  const { academy, global } = resolveCertificateBranding(serviceId);
  const all = getCustomBranding();
  const innovations = all['sportech-innovations'] || DEFAULT_BRANDING['sportech-innovations'];
  const [marks, [inn], [edu]] = await Promise.all([
    trimmedLogo(academy.logoUrl, 720, [0.06, 0.2]),
    trimmedLogo(innovations.logoUrl, 480, [1]),
    trimmedLogo(global.logoUrl, 260, [1]),
  ]);
  return { watermark: marks[0], watermarkOnBlack: marks[1], innovations: inn, education: edu };
}

const textureCache = new Map<string, Promise<string | null>>();
const texture = (name: string): Promise<string | null> => {
  const known = textureCache.get(name);
  if (known) return known;
  const loading = fetch(`/assets/documents/${name}.jpg`)
    .then((res) => (res.ok ? res.blob() : Promise.reject(new Error('no texture'))))
    .then((blob) => new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('no texture'));
      reader.readAsDataURL(blob);
    }))
    .catch(() => {
      // Without the picture the document has the plain colour. Next time it is tried again.
      textureCache.delete(name);
      return null;
    });
  textureCache.set(name, loading);
  return loading;
};

/** Only the pictures that the document needs. */
export async function loadTextures(kind: 'course' | 'module' | 'transcript' | 'note'): Promise<Textures> {
  if (kind === 'course') return { field: await texture('texture-field') };
  if (kind === 'note') return { head: await texture('texture-note') };
  if (kind === 'module') return { page: await texture('texture-page') };
  return { head: await texture('texture-transcript') };
}
