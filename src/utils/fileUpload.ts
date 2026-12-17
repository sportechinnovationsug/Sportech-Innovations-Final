/**
 * Utility functions for local image and document uploads,
 * downscaling images for safe Firestore document storage, and detecting file types.
 */
import {
  generateRandomizedStorageKey,
  sanitizeSvgMarkupStrict,
  sanitizeUploadFilename,
  UPLOAD_MAX_BYTES,
  UploadScanStatus,
  validateBrowserFileMagicBytes,
} from './fileSecurity';

export interface UploadedFileResult {
  fileName: string;
  sanitizedFileName?: string;
  storageObjectKey?: string;
  sha256?: string;
  scanStatus?: UploadScanStatus;
  fileSizeFormatted: string;
  fileSizeBytes: number;
  dataUrl: string;
  detectedType: 'pdf' | 'slides' | 'sheet' | 'doc' | 'zip' | 'other';
  mimeType: string;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function detectFileTypeFromMimeOrExt(fileName: string, mimeType: string): 'pdf' | 'slides' | 'sheet' | 'doc' | 'zip' | 'other' {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';

  if (ext === 'pdf' || mimeType.includes('pdf')) return 'pdf';
  if (['ppt', 'pptx', 'key'].includes(ext) || mimeType.includes('presentation') || mimeType.includes('powerpoint')) return 'slides';
  if (['xls', 'xlsx', 'csv', 'numbers'].includes(ext) || mimeType.includes('sheet') || mimeType.includes('excel') || mimeType.includes('csv')) return 'sheet';
  if (['doc', 'docx', 'txt', 'rtf', 'odt'].includes(ext) || mimeType.includes('word') || mimeType.includes('document')) return 'doc';
  if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext) || mimeType.includes('zip') || mimeType.includes('compressed')) return 'zip';
  return 'other';
}

/**
 * Reads an image file from a local computer after validating its binary magic bytes
 * and compresses it via an offscreen canvas so it stays below ~300KB as a Data URL.
 */
export async function readAndCompressImage(file: File, maxDimension = 1200, quality = 0.82): Promise<{ dataUrl: string; fileName: string; sizeFormatted: string }> {
  const magicCheck = await validateBrowserFileMagicBytes(file, 'image', UPLOAD_MAX_BYTES.image);
  if (!magicCheck.valid) {
    throw new Error(magicCheck.error || 'Unsupported or malformed image binary.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file from disk.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file format.'));
      img.onload = () => {
        let { width, height } = img;
        if (width <= 0 || height <= 0 || width * height > 60_000_000) {
          reject(new Error('Image dimensions are invalid or exceed safe memory limits.'));
          return;
        }
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser canvas rendering context unavailable.'));
          return;
        }

        // Draw image smoothed
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
        const approxBytes = Math.round((compressedDataUrl.length * 3) / 4);
        const safeName = magicCheck.sanitizedFileName || sanitizeUploadFilename(file.name, 'jpg');
        resolve({
          dataUrl: compressedDataUrl,
          fileName: safeName,
          sizeFormatted: formatFileSize(approxBytes),
        });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export interface LogoProcessOptions {
  removeBackground?: boolean;
  clearEnclosedWhite?: boolean;
}

function applyTransparentBackgroundKnockout(
  imgData: Uint8ClampedArray,
  workW: number,
  workH: number,
  clearEnclosedWhite: boolean
): { changed: boolean } {
  const getPx = (x: number, y: number) => {
    const idx = (y * workW + x) * 4;
    return {
      r: imgData[idx],
      g: imgData[idx + 1],
      b: imgData[idx + 2],
      a: imgData[idx + 3],
    };
  };

  const corners = [
    getPx(0, 0),
    getPx(workW - 1, 0),
    getPx(0, workH - 1),
    getPx(workW - 1, workH - 1),
  ];

  const transparentCorners = corners.filter((c) => c.a <= 24).length;
  const nearWhiteCorners = corners.filter(
    (c) =>
      c.a >= 220 &&
      c.r >= 228 &&
      c.g >= 228 &&
      c.b >= 228 &&
      Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) <= 20
  ).length;
  const majorityCornersNearWhite = nearWhiteCorners >= 3;

  const opaqueCorners = corners.filter((c) => c.a >= 220);
  const bgRef = opaqueCorners[0] || corners[0];
  const majorityCornersUniformSolid =
    opaqueCorners.length >= 3 &&
    opaqueCorners.filter(
      (c) =>
        Math.abs(c.r - bgRef.r) <= 18 &&
        Math.abs(c.g - bgRef.g) <= 18 &&
        Math.abs(c.b - bgRef.b) <= 18
    ).length >= 3;

  if (transparentCorners >= 3 && !majorityCornersNearWhite && !majorityCornersUniformSolid) {
    return { changed: false };
  }
  if (!majorityCornersNearWhite && !majorityCornersUniformSolid) {
    return { changed: false };
  }

  const totalPixels = workW * workH;
  const bgMask = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const matchesOuterBackground = (pixelIdx: number): boolean => {
    const i = pixelIdx * 4;
    const a = imgData[i + 3];
    if (a <= 24) return true;
    const r = imgData[i];
    const g = imgData[i + 1];
    const b = imgData[i + 2];
    if (majorityCornersNearWhite) {
      return (
        r >= 224 &&
        g >= 224 &&
        b >= 224 &&
        Math.max(r, g, b) - Math.min(r, g, b) <= 24
      );
    }
    return (
      Math.abs(r - bgRef.r) <= 24 &&
      Math.abs(g - bgRef.g) <= 24 &&
      Math.abs(b - bgRef.b) <= 24
    );
  };

  const enqueueIfBg = (x: number, y: number) => {
    const pIdx = y * workW + x;
    if (bgMask[pIdx]) return;
    if (matchesOuterBackground(pIdx)) {
      bgMask[pIdx] = 1;
      queue[tail++] = pIdx;
    }
  };

  for (let x = 0; x < workW; x++) {
    enqueueIfBg(x, 0);
    enqueueIfBg(x, workH - 1);
  }
  for (let y = 0; y < workH; y++) {
    enqueueIfBg(0, y);
    enqueueIfBg(workW - 1, y);
  }

  while (head < tail) {
    const curr = queue[head++];
    const cx = curr % workW;
    const cy = (curr - cx) / workW;
    if (cx > 0) enqueueIfBg(cx - 1, cy);
    if (cx + 1 < workW) enqueueIfBg(cx + 1, cy);
    if (cy > 0) enqueueIfBg(cx, cy - 1);
    if (cy + 1 < workH) enqueueIfBg(cx, cy + 1);
  }

  if (clearEnclosedWhite && majorityCornersNearWhite) {
    for (let pIdx = 0; pIdx < totalPixels; pIdx++) {
      if (bgMask[pIdx]) continue;
      const i = pIdx * 4;
      const a = imgData[i + 3];
      if (a <= 24) {
        bgMask[pIdx] = 1;
        continue;
      }
      const r = imgData[i];
      const g = imgData[i + 1];
      const b = imgData[i + 2];
      if (
        r >= 238 &&
        g >= 238 &&
        b >= 238 &&
        Math.max(r, g, b) - Math.min(r, g, b) <= 14
      ) {
        bgMask[pIdx] = 1;
      }
    }
  }

  let changed = false;
  for (let pIdx = 0; pIdx < totalPixels; pIdx++) {
    const i = pIdx * 4;
    if (bgMask[pIdx]) {
      if (imgData[i + 3] !== 0) {
        imgData[i + 3] = 0;
        changed = true;
      }
      continue;
    }

    // Soften 1px anti-aliased fringe adjacent to removed background pixels
    const x = pIdx % workW;
    const y = (pIdx - x) / workW;
    const touchesBg =
      (x > 0 && bgMask[pIdx - 1]) ||
      (x + 1 < workW && bgMask[pIdx + 1]) ||
      (y > 0 && bgMask[pIdx - workW]) ||
      (y + 1 < workH && bgMask[pIdx + workW]);

    if (touchesBg && majorityCornersNearWhite) {
      const r = imgData[i];
      const g = imgData[i + 1];
      const b = imgData[i + 2];
      const lum = (r + g + b) / 3;
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum > 196 && spread < 28) {
        const factor = Math.max(0, Math.min(1, (238 - lum) / 42));
        imgData[i + 3] = Math.round(imgData[i + 3] * factor);
        changed = true;
      }
    }
  }

  return { changed };
}

async function cropImageElementTightly(
  img: HTMLImageElement,
  fallbackUrl: string,
  fileName: string,
  fallbackSizeBytes: number,
  maxDimension = 512,
  shape: 'square' | 'rectangular' = 'square',
  options?: LogoProcessOptions
): Promise<{ dataUrl: string; fileName: string; sizeFormatted: string; trimmed: boolean }> {
  const removeBackground = Boolean(options?.removeBackground);
  const clearEnclosedWhite = options?.clearEnclosedWhite !== false;

  let workW = img.naturalWidth || img.width;
  let workH = img.naturalHeight || img.height;
  const analysisCap = 900;
  if (workW > analysisCap || workH > analysisCap) {
    if (workW > workH) {
      workH = Math.round((workH * analysisCap) / workW);
      workW = analysisCap;
    } else {
      workW = Math.round((workW * analysisCap) / workH);
      workH = analysisCap;
    }
  }

  const workCanvas = document.createElement('canvas');
  workCanvas.width = Math.max(1, workW);
  workCanvas.height = Math.max(1, workH);
  const wCtx = workCanvas.getContext('2d');
  if (!wCtx) {
    return {
      dataUrl: fallbackUrl,
      fileName,
      sizeFormatted: formatFileSize(fallbackSizeBytes),
      trimmed: false,
    };
  }

  wCtx.imageSmoothingEnabled = true;
  wCtx.imageSmoothingQuality = 'high';
  wCtx.drawImage(img, 0, 0, workW, workH);

  let cropX = 0;
  let cropY = 0;
  let cropW = workW;
  let cropH = workH;
  let trimmed = false;
  let opaqueCornerCount = 4;

  try {
    const imageDataObj = wCtx.getImageData(0, 0, workW, workH);
    const imgData = imageDataObj.data;

    if (removeBackground) {
      const bgRes = applyTransparentBackgroundKnockout(
        imgData,
        workW,
        workH,
        clearEnclosedWhite
      );
      if (bgRes.changed) {
        wCtx.putImageData(imageDataObj, 0, 0);
        trimmed = true;
      }
    }

    const getPx = (x: number, y: number) => {
      const idx = (y * workW + x) * 4;
      return {
        r: imgData[idx],
        g: imgData[idx + 1],
        b: imgData[idx + 2],
        a: imgData[idx + 3],
      };
    };

    const corners = [
      getPx(0, 0),
      getPx(workW - 1, 0),
      getPx(0, workH - 1),
      getPx(workW - 1, workH - 1),
    ];

    const transparentCorners = corners.filter((c) => c.a <= 24).length;
    const majorityCornersTransparent = transparentCorners >= 3;
    const nearWhiteCorners = corners.filter(
      (c) =>
        c.a >= 225 &&
        c.r >= 232 &&
        c.g >= 232 &&
        c.b >= 232 &&
        Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) <= 18
    ).length;
    const majorityCornersNearWhite = nearWhiteCorners >= 3;

    const opaqueCorners = corners.filter((c) => c.a >= 225);
    const bgRef = opaqueCorners[0] || corners[0];
    const majorityCornersUniformSolid =
      opaqueCorners.length >= 3 &&
      opaqueCorners.filter(
        (c) =>
          Math.abs(c.r - bgRef.r) <= 18 &&
          Math.abs(c.g - bgRef.g) <= 18 &&
          Math.abs(c.b - bgRef.b) <= 18
      ).length >= 3;

    const isBackgroundPixel = (idx: number): boolean => {
      const a = imgData[idx + 3];
      if (a <= 24) return true;
      if (majorityCornersTransparent && !majorityCornersNearWhite) return false;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      if (majorityCornersNearWhite) {
        return (
          r >= 232 &&
          g >= 232 &&
          b >= 232 &&
          Math.max(r, g, b) - Math.min(r, g, b) <= 18
        );
      }
      if (majorityCornersUniformSolid) {
        return (
          Math.abs(r - bgRef.r) <= 18 &&
          Math.abs(g - bgRef.g) <= 18 &&
          Math.abs(b - bgRef.b) <= 18
        );
      }
      return false;
    };

    let minX = workW;
    let minY = workH;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < workH; y++) {
      for (let x = 0; x < workW; x++) {
        const idx = (y * workW + x) * 4;
        if (!isBackgroundPixel(idx)) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX > minX && maxY > minY) {
      const candidateW = maxX - minX + 1;
      const candidateH = maxY - minY + 1;
      if (candidateW >= workW * 0.06 && candidateH >= workH * 0.06) {
        const wasTrimmed =
          minX > 1 || minY > 1 || maxX < workW - 2 || maxY < workH - 2;
        cropX = minX;
        cropY = minY;
        cropW = candidateW;
        cropH = candidateH;
        if (wasTrimmed || (shape === 'square' && Math.abs(workW - workH) > 4)) {
          trimmed = true;
        }
      }
    }

    // Check whether the trimmed artwork corners are opaque (square/rectangular badge) or transparent/rounded
    const croppedCorners = [
      (cropY * workW + cropX) * 4,
      (cropY * workW + Math.min(workW - 1, cropX + cropW - 1)) * 4,
      (Math.min(workH - 1, cropY + cropH - 1) * workW + cropX) * 4,
      (Math.min(workH - 1, cropY + cropH - 1) * workW + Math.min(workW - 1, cropX + cropW - 1)) * 4,
    ];
    opaqueCornerCount = croppedCorners.filter((idx) => !isBackgroundPixel(idx)).length;
  } catch {
    // If canvas pixel inspection fails (e.g. tainted cross-origin image), return untouched
    return {
      dataUrl: fallbackUrl,
      fileName,
      sizeFormatted: formatFileSize(fallbackSizeBytes),
      trimmed: false,
    };
  }

  let canvasW: number;
  let canvasH: number;
  let drawX: number;
  let drawY: number;
  let drawW: number;
  let drawH: number;

  if (shape === 'rectangular') {
    // Preserve natural trimmed rectangular proportions capped smoothly within maxDimension
    // so wide horizontal logos sit dead-center inside rectangular containers without square letterboxing.
    const ratio = cropW / Math.max(1, cropH);
    if (cropW >= cropH) {
      canvasW = Math.max(240, Math.min(maxDimension, Math.max(cropW, 384)));
      canvasH = Math.max(64, Math.round(canvasW / ratio));
    } else {
      canvasH = Math.max(120, Math.min(maxDimension, Math.max(cropH, 240)));
      canvasW = Math.max(64, Math.round(canvasH * ratio));
    }
    const padX = Math.round(canvasW * 0.02);
    const padY = Math.round(canvasH * 0.02);
    drawW = Math.max(1, canvasW - padX * 2);
    drawH = Math.max(1, canvasH - padY * 2);
    drawX = Math.round((canvasW - drawW) / 2);
    drawY = Math.round((canvasH - drawH) / 2);
  } else {
    // Always center the cropped artwork onto a crisp 1:1 square canvas so it sits
    // in the exact middle of any circular border without off-center drift or corner clipping.
    const canvasSize = Math.max(256, Math.min(maxDimension, Math.max(cropW, cropH, 384)));
    const isRectangularOpaqueCard = opaqueCornerCount >= 3;
    const safeInsetRatio = isRectangularOpaqueCard ? 0.07 : 0.02;
    const availSize = canvasSize * (1 - safeInsetRatio * 2);
    const fitScale = Math.min(availSize / Math.max(1, cropW), availSize / Math.max(1, cropH));
    canvasW = canvasSize;
    canvasH = canvasSize;
    drawW = Math.max(1, Math.round(cropW * fitScale));
    drawH = Math.max(1, Math.round(cropH * fitScale));
    drawX = Math.round((canvasSize - drawW) / 2);
    drawY = Math.round((canvasSize - drawH) / 2);
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = canvasW;
  outCanvas.height = canvasH;
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) {
    return {
      dataUrl: fallbackUrl,
      fileName,
      sizeFormatted: formatFileSize(fallbackSizeBytes),
      trimmed: false,
    };
  }

  oCtx.clearRect(0, 0, canvasW, canvasH);
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  oCtx.drawImage(workCanvas, cropX, cropY, cropW, cropH, drawX, drawY, drawW, drawH);

  const MAX_LOGO_DATA_URL_LENGTH = 360000;

  const encodeCanvasWithinLimit = (canvas: HTMLCanvasElement): string => {
    const pngUrl = canvas.toDataURL('image/png');
    if (pngUrl.length <= MAX_LOGO_DATA_URL_LENGTH) {
      return pngUrl;
    }

    for (const quality of [0.9, 0.8, 0.68]) {
      const webpUrl = canvas.toDataURL('image/webp', quality);
      if (webpUrl.startsWith('data:image/webp') && webpUrl.length <= MAX_LOGO_DATA_URL_LENGTH) {
        return webpUrl;
      }
    }

    for (const scale of [0.75, 0.55, 0.4]) {
      const scaledCanvas = document.createElement('canvas');
      scaledCanvas.width = Math.max(64, Math.round(canvas.width * scale));
      scaledCanvas.height = Math.max(32, Math.round(canvas.height * scale));
      const sCtx = scaledCanvas.getContext('2d');
      if (!sCtx) continue;
      sCtx.imageSmoothingEnabled = true;
      sCtx.imageSmoothingQuality = 'high';
      sCtx.drawImage(canvas, 0, 0, scaledCanvas.width, scaledCanvas.height);

      const scaledWebp = scaledCanvas.toDataURL('image/webp', 0.82);
      if (scaledWebp.startsWith('data:image/webp') && scaledWebp.length <= MAX_LOGO_DATA_URL_LENGTH) {
        return scaledWebp;
      }
      const scaledPng = scaledCanvas.toDataURL('image/png');
      if (scaledPng.length <= MAX_LOGO_DATA_URL_LENGTH) {
        return scaledPng;
      }
    }

    return canvas.toDataURL('image/jpeg', 0.82);
  };

  const finalDataUrl = encodeCanvasWithinLimit(outCanvas);
  const approxBytes = Math.round((finalDataUrl.length * 3) / 4);
  return {
    dataUrl: finalDataUrl,
    fileName,
    sizeFormatted: formatFileSize(approxBytes),
    trimmed,
  };
}

function stripFullCanvasSvgBackgroundRect(svgText: string): string {
  // Remove full-bleed white/light background rects placed as the first canvas rect
  return svgText.replace(
    /<rect\b([^>]*\b(?:width\s*=\s*["']100%["']|x\s*=\s*["']0["'][^>]*y\s*=\s*["']0["'])[^>]*\bfill\s*=\s*["'](?:#fff(?:fff)?|white|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))["'][^>]*)\/?>/gi,
    ''
  );
}

function sanitizeSvgMarkup(svgText: string): string {
  return sanitizeSvgMarkupStrict(svgText);
}

/**
 * Ensures uploaded SVGs carry `preserveAspectRatio="xMidYMid meet"`, a valid `viewBox`,
 * and stripped active script payloads so they center safely without XSS vectors.
 */
async function ensureCenteredSvgDataUrl(
  file: File,
  removeBackground = false
): Promise<string> {
  let svgText = sanitizeSvgMarkup(await file.text());
  const openTagMatch = svgText.match(/<svg\b([^>]*)>/i);
  if (!openTagMatch) {
    throw new Error('Uploaded SVG file is missing a valid <svg> root element.');
  }

  let attrs = openTagMatch[1] || '';
  if (!/\bpreserveAspectRatio\s*=/i.test(attrs)) {
    attrs += ' preserveAspectRatio="xMidYMid meet"';
  } else {
    attrs = attrs.replace(
      /\bpreserveAspectRatio\s*=\s*["'][^"']*["']/i,
      'preserveAspectRatio="xMidYMid meet"'
    );
  }

  if (!/\bviewBox\s*=/i.test(attrs)) {
    const wMatch = attrs.match(/\bwidth\s*=\s*["']\s*([0-9.]+)(?:px)?\s*["']/i);
    const hMatch = attrs.match(/\bheight\s*=\s*["']\s*([0-9.]+)(?:px)?\s*["']/i);
    if (wMatch && hMatch) {
      attrs += ` viewBox="0 0 ${wMatch[1]} ${hMatch[1]}"`;
    }
  }

  svgText = svgText.replace(/<svg\b[^>]*>/i, `<svg${attrs}>`);
  if (removeBackground) {
    svgText = stripFullCanvasSvgBackgroundRect(svgText);
  }
  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  if (encoded.length > 360000) {
    throw new Error('SVG logo exceeds maximum 360KB size after optimization.');
  }
  return encoded;
}

/**
 * Processes an uploaded App logo image:
 * - Preserves compact SVG files centered via `xMidYMid meet`
 * - Preserves PNG/WebP transparency and compacts within Firestore limits
 * - Automatically trims empty transparent or uniform solid-white/light outer padding
 *   and centers the artwork inside a square or natural rectangular canvas.
 * - Optionally strips uniform/white background pixels to full alpha transparency.
 */
export async function readAndProcessLogoImage(
  file: File,
  maxDimension = 512,
  shape: 'square' | 'rectangular' = 'square',
  options?: LogoProcessOptions
): Promise<{ dataUrl: string; fileName: string; sizeFormatted: string; trimmed: boolean }> {
  const magicCheck = await validateBrowserFileMagicBytes(file, 'logo', UPLOAD_MAX_BYTES.logo);
  if (!magicCheck.valid) {
    throw new Error(magicCheck.error || 'Unsupported or unsafe logo file.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read logo file from disk.'));
    reader.onload = async () => {
      const rawDataUrl = reader.result as string;
      if (magicCheck.detectedMime === 'image/svg+xml' && rawDataUrl.length <= 360000) {
        try {
          const centeredSvgUrl = await ensureCenteredSvgDataUrl(
            file,
            Boolean(options?.removeBackground)
          );
          resolve({
            dataUrl: centeredSvgUrl,
            fileName: file.name,
            sizeFormatted: formatFileSize(file.size),
            trimmed: true,
          });
        } catch (svgErr) {
          reject(svgErr instanceof Error ? svgErr : new Error('Invalid SVG logo file.'));
        }
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Invalid logo image file format.'));
      img.onload = () => {
        cropImageElementTightly(
          img,
          rawDataUrl,
          file.name,
          file.size,
          maxDimension,
          shape,
          options
        ).then(resolve);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Attempts to trim blank outer margins (and optionally knock out solid/white backgrounds)
 * on an already loaded Data URL or same-origin logo image.
 */
export async function trimExistingLogoSource(
  imageSrc: string,
  maxDimension = 512,
  shape: 'square' | 'rectangular' = 'square',
  options?: LogoProcessOptions
): Promise<{ dataUrl: string; trimmed: boolean }> {
  return new Promise((resolve, reject) => {
    if (!imageSrc || imageSrc.startsWith('data:image/svg+xml') || imageSrc.endsWith('.svg')) {
      resolve({ dataUrl: imageSrc, trimmed: false });
      return;
    }
    const img = new Image();
    if (!imageSrc.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onerror = () => reject(new Error('Could not access image pixels for trimming.'));
    img.onload = () => {
      cropImageElementTightly(
        img,
        imageSrc,
        'trimmed-logo.png',
        imageSrc.length,
        maxDimension,
        shape,
        options
      )
        .then((res) => resolve({ dataUrl: res.dataUrl, trimmed: res.trimmed }))
        .catch(() => resolve({ dataUrl: imageSrc, trimmed: false }));
    };
    img.src = imageSrc;
  });
}

/**
 * Runtime/on-demand background knockout for raster logo images that have a baked-in
 * white or solid uniform outer background, returning a transparent PNG data URL.
 */
export async function stripLogoBackgroundFromSource(
  imageSrc: string,
  options?: { clearEnclosedWhite?: boolean; maxDimension?: number }
): Promise<{ dataUrl: string; changed: boolean }> {
  if (!imageSrc || imageSrc.startsWith('data:image/svg+xml') || imageSrc.endsWith('.svg')) {
    return { dataUrl: imageSrc, changed: false };
  }
  const res = await trimExistingLogoSource(
    imageSrc,
    options?.maxDimension ?? 512,
    'rectangular',
    {
      removeBackground: true,
      clearEnclosedWhite: options?.clearEnclosedWhite !== false,
    }
  );
  return { dataUrl: res.dataUrl, changed: res.trimmed };
}

/**
 * Reads a document or archive file from disk after verifying binary magic bytes,
 * dangerous extension exclusions, and Firestore-safe size ceilings.
 */
export async function readLocalDocumentFile(file: File): Promise<UploadedFileResult> {
  const magicCheck = await validateBrowserFileMagicBytes(file, 'document', UPLOAD_MAX_BYTES.document);
  if (!magicCheck.valid || !magicCheck.detectedMime) {
    throw new Error(
      magicCheck.error ||
        'File rejected by security check. Allowed formats up to 750 KB: PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, ZIP, TXT/CSV, PNG/JPEG.'
    );
  }

  const verifiedMime = magicCheck.detectedMime;
  const safeName = magicCheck.sanitizedFileName || sanitizeUploadFilename(file.name);
  const storageObjectKey = generateRandomizedStorageKey('documents', verifiedMime);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file from local storage.'));
    reader.onload = () => {
      const rawDataUrl = reader.result as string;
      // Never retain browser-spoofed Data URL MIME headers: rewrite using binary-verified MIME
      const base64MarkerIdx = rawDataUrl.indexOf(';base64,');
      const base64Payload = base64MarkerIdx >= 0 ? rawDataUrl.slice(base64MarkerIdx + 8) : '';
      const canonicalDataUrl = base64Payload
        ? `data:${verifiedMime};base64,${base64Payload}`
        : rawDataUrl;

      if (canonicalDataUrl.length > 900000) {
        reject(new Error('Encoded file exceeds cloud document limit (900 KB). Use an external Google Drive / Dropbox link for larger files.'));
        return;
      }
      const detectedType = detectFileTypeFromMimeOrExt(safeName, verifiedMime);
      resolve({
        fileName: safeName,
        sanitizedFileName: safeName,
        storageObjectKey,
        sha256: magicCheck.sha256,
        scanStatus: 'verified_clean',
        fileSizeFormatted: formatFileSize(file.size),
        fileSizeBytes: file.size,
        dataUrl: canonicalDataUrl,
        detectedType,
        mimeType: verifiedMime,
      });
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Curated sources for educational documents, research repositories, and open sports curricula
 */
export interface ExternalFileSource {
  id: string;
  category: 'cloud' | 'academic' | 'tactical' | 'data';
  name: string;
  description: string;
  badge: string;
  sampleUrl: string;
  iconType: 'cloud' | 'book' | 'table' | 'code';
}

export const CURATED_EXTERNAL_FILE_SOURCES: ExternalFileSource[] = [
  {
    id: 'google-drive',
    category: 'cloud',
    name: 'Google Drive',
    description: 'Share presentations, large PDFs, or folders via Google Drive share link',
    badge: 'Cloud Storage',
    sampleUrl: 'https://drive.google.com/file/d/YOUR_FILE_ID/view?usp=sharing',
    iconType: 'cloud',
  },
  {
    id: 'dropbox',
    category: 'cloud',
    name: 'Dropbox',
    description: 'Direct file link or shared folder from your Dropbox workspace',
    badge: 'Cloud Storage',
    sampleUrl: 'https://www.dropbox.com/s/YOUR_FILE/sports_curriculum.pdf?dl=0',
    iconType: 'cloud',
  },
  {
    id: 'onedrive',
    category: 'cloud',
    name: 'Microsoft OneDrive / SharePoint',
    description: 'PowerPoint slide decks, Excel sheets, and Word syllabus documents',
    badge: 'Office 365',
    sampleUrl: 'https://1drv.ms/b/s!YOUR_FILE_ID',
    iconType: 'cloud',
  },
  {
    id: 'pubmed-central',
    category: 'academic',
    name: 'PubMed Central Sports Science',
    description: 'Open access peer-reviewed sports medicine, nutrition & physiology papers',
    badge: 'Open Access Research',
    sampleUrl: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1234567/',
    iconType: 'book',
  },
  {
    id: 'researchgate',
    category: 'academic',
    name: 'ResearchGate Sports Papers',
    description: 'Preprints and published tactical analysis & biomechanics research',
    badge: 'Scientific Research',
    sampleUrl: 'https://www.researchgate.net/publication/...',
    iconType: 'book',
  },
  {
    id: 'kaggle-sports',
    category: 'data',
    name: 'Kaggle Sports Datasets',
    description: 'CSV and JSON datasets for football event data, NBA tracking, and athlete stats',
    badge: 'Sports Datasets',
    sampleUrl: 'https://www.kaggle.com/datasets/...',
    iconType: 'table',
  },
  {
    id: 'fifa-training',
    category: 'tactical',
    name: 'FIFA Training Centre Technical Hub',
    description: 'Global benchmark match analysis, drills, physical metrics, and coaching insights',
    badge: 'Coaching Standards',
    sampleUrl: 'https://www.fifatrainingcentre.com/...',
    iconType: 'book',
  },
];
