/**
 * Normalizes uploaded partner/benchmark logo images to a uniform fixed canvas size
 * so all logos render with consistent proportions and stay compact for Firestore storage.
 */

import {
  sanitizeSvgMarkupStrict,
  sanitizeUploadFilename,
  UPLOAD_MAX_BYTES,
  validateBrowserFileMagicBytes,
} from './fileSecurity';

export const PARTNER_LOGO_TARGET_WIDTH = 320;
export const PARTNER_LOGO_TARGET_HEIGHT = 128;

export interface NormalizedPartnerLogoResult {
  dataUrl: string;
  fileName: string;
  width: number;
  height: number;
  sizeBytes: number;
  sizeFormatted: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Strips potentially active script/XXE payloads from uploaded SVG logos and
 * ensures SVGs without explicit width/height attributes still rasterize crisply on canvas.
 */
function prepareSvgDataUrlIfNeeded(
  file: File,
  rawDataUrl: string,
  detectedMime?: string
): Promise<string> {
  if (detectedMime !== 'image/svg+xml' && !file.name.toLowerCase().endsWith('.svg')) {
    return Promise.resolve(rawDataUrl);
  }
  return file.text().then((rawSvgText) => {
    const svgText = sanitizeSvgMarkupStrict(rawSvgText);
    if (!/<svg\b/i.test(svgText)) {
      throw new Error('Uploaded SVG logo is missing a valid <svg> root element.');
    }
    const hasWidth = /\bwidth\s*=\s*["'][^"']+["']/i.test(svgText);
    const hasHeight = /\bheight\s*=\s*["'][^"']+["']/i.test(svgText);
    const patched =
      hasWidth && hasHeight
        ? svgText
        : svgText.replace(
            /<svg\b([^>]*)>/i,
            `<svg$1 width="${PARTNER_LOGO_TARGET_WIDTH}" height="${PARTNER_LOGO_TARGET_HEIGHT}">`
          );
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(patched)}`;
  });
}

/**
 * Finds the tight bounding box of visible logo ink (ignoring transparent or pure-white padding)
 * so wide/padded logos resize consistently to the same visual scale.
 */
function findTightLogoBounds(
  srcCanvas: HTMLCanvasElement
): { sx: number; sy: number; sw: number; sh: number } {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const fallback = { sx: 0, sy: 0, sw: w, sh: h };

  try {
    const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;
    const { data } = ctx.getImageData(0, 0, w, h);

    const getPx = (x: number, y: number) => {
      const idx = (y * w + x) * 4;
      return { r: data[idx], g: data[idx + 1], b: data[idx + 2], a: data[idx + 3] };
    };

    const corners = [
      getPx(0, 0),
      getPx(w - 1, 0),
      getPx(0, h - 1),
      getPx(w - 1, h - 1),
    ];

    const majorityTransparent = corners.filter((c) => c.a <= 20).length >= 3;
    const majorityNearWhite =
      corners.filter(
        (c) =>
          c.a >= 225 &&
          c.r >= 232 &&
          c.g >= 232 &&
          c.b >= 232 &&
          Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) <= 18
      ).length >= 3;
    const opaqueCorners = corners.filter((c) => c.a >= 225);
    const bgRef = opaqueCorners[0] || corners[0];
    const majorityUniformSolid =
      opaqueCorners.length >= 3 &&
      opaqueCorners.filter(
        (c) =>
          Math.abs(c.r - bgRef.r) <= 16 &&
          Math.abs(c.g - bgRef.g) <= 16 &&
          Math.abs(c.b - bgRef.b) <= 16
      ).length >= 3;

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const a = data[idx + 3];
        if (a <= 20) continue;

        if (!majorityTransparent || majorityNearWhite) {
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          if (
            majorityNearWhite &&
            r >= 232 &&
            g >= 232 &&
            b >= 232 &&
            Math.max(r, g, b) - Math.min(r, g, b) <= 18
          ) {
            continue;
          }
          if (
            majorityUniformSolid &&
            Math.abs(r - bgRef.r) <= 16 &&
            Math.abs(g - bgRef.g) <= 16 &&
            Math.abs(b - bgRef.b) <= 16
          ) {
            continue;
          }
        }

        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }

    if (maxX <= minX || maxY <= minY) {
      return fallback;
    }

    return {
      sx: minX,
      sy: minY,
      sw: maxX - minX + 1,
      sh: maxY - minY + 1,
    };
  } catch {
    return fallback;
  }
}

export async function normalizePartnerLogoImage(
  file: File,
  targetWidth = PARTNER_LOGO_TARGET_WIDTH,
  targetHeight = PARTNER_LOGO_TARGET_HEIGHT
): Promise<NormalizedPartnerLogoResult> {
  const magicCheck = await validateBrowserFileMagicBytes(file, 'logo', UPLOAD_MAX_BYTES.logo);
  if (!magicCheck.valid) {
    throw new Error(magicCheck.error || 'Logo file failed security verification.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read the selected logo image file.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });

  const safeDataUrl = await prepareSvgDataUrlIfNeeded(file, rawDataUrl, magicCheck.detectedMime);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onerror = () => reject(new Error('Invalid or unsupported image file format.'));
    el.onload = () => resolve(el);
    el.src = safeDataUrl;
  });

  const naturalW = img.naturalWidth || targetWidth;
  const naturalH = img.naturalHeight || targetHeight;
  if (naturalW <= 0 || naturalH <= 0 || naturalW * naturalH > 40_000_000) {
    throw new Error('Logo dimensions exceed safe image processing limits.');
  }

  // Step 1: Render source image onto scratch canvas (capped to 1000px for fast pixel scan)
  const scratchScale = Math.min(1, 1000 / Math.max(naturalW, naturalH));
  const scratchW = Math.max(1, Math.round(naturalW * scratchScale));
  const scratchH = Math.max(1, Math.round(naturalH * scratchScale));

  const scratchCanvas = document.createElement('canvas');
  scratchCanvas.width = scratchW;
  scratchCanvas.height = scratchH;
  const scratchCtx = scratchCanvas.getContext('2d');
  if (!scratchCtx) {
    throw new Error('Browser canvas rendering context unavailable.');
  }
  scratchCtx.imageSmoothingEnabled = true;
  scratchCtx.imageSmoothingQuality = 'high';
  scratchCtx.drawImage(img, 0, 0, scratchW, scratchH);

  // Step 2: Trim excess outer blank margin so all logos normalize consistently
  const bounds = findTightLogoBounds(scratchCanvas);

  // Step 3: Draw trimmed logo centered & proportionally fitted inside uniform targetWidth x targetHeight
  const outCanvas = document.createElement('canvas');
  outCanvas.width = targetWidth;
  outCanvas.height = targetHeight;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) {
    throw new Error('Browser canvas rendering context unavailable.');
  }

  outCtx.clearRect(0, 0, targetWidth, targetHeight);
  outCtx.imageSmoothingEnabled = true;
  outCtx.imageSmoothingQuality = 'high';

  const padX = Math.round(targetWidth * 0.06); // ~19px left/right breathing room
  const padY = Math.round(targetHeight * 0.1); // ~13px top/bottom breathing room
  const availW = targetWidth - padX * 2;
  const availH = targetHeight - padY * 2;

  const fitScale = Math.min(availW / bounds.sw, availH / bounds.sh);
  const drawW = Math.max(1, Math.round(bounds.sw * fitScale));
  const drawH = Math.max(1, Math.round(bounds.sh * fitScale));
  const drawX = Math.round((targetWidth - drawW) / 2);
  const drawY = Math.round((targetHeight - drawH) / 2);

  outCtx.drawImage(
    scratchCanvas,
    bounds.sx,
    bounds.sy,
    bounds.sw,
    bounds.sh,
    drawX,
    drawY,
    drawW,
    drawH
  );

  let outputDataUrl = outCanvas.toDataURL('image/png');
  if (outputDataUrl.length > 140000) {
    const webpUrl = outCanvas.toDataURL('image/webp', 0.88);
    if (webpUrl.startsWith('data:image/webp') && webpUrl.length < outputDataUrl.length) {
      outputDataUrl = webpUrl;
    }
  }
  if (outputDataUrl.length > 220000) {
    const webpUrlLow = outCanvas.toDataURL('image/webp', 0.72);
    if (webpUrlLow.startsWith('data:image/webp')) {
      outputDataUrl = webpUrlLow;
    }
  }

  const sizeBytes = Math.round((outputDataUrl.length * 3) / 4);
  return {
    dataUrl: outputDataUrl,
    fileName: magicCheck.sanitizedFileName || sanitizeUploadFilename(file.name, 'png'),
    width: targetWidth,
    height: targetHeight,
    sizeBytes,
    sizeFormatted: formatBytes(sizeBytes),
  };
}
