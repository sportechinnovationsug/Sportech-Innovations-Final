import { getShareBrandTheme, SharePayload } from './shareHelpers';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 0) {
    const joined = lines.join(' ');
    if (joined.length < text.trim().length) {
      lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[.,;:\s]+$/, '')}…`;
    }
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src.trim()) {
      resolve(null);
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 4500);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

export async function generateBrandedShareCardBlob(
  payload: SharePayload
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;

  const width = 1200;
  const height = 630;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const theme = getShareBrandTheme(payload);
  const coverImage = payload.imageUrl ? await loadImageSafe(payload.imageUrl) : null;

  // 1. Base Editorial Dark Canvas matching Sportech in-app brand identity
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  bgGrad.addColorStop(0, theme.cardDarkBg);
  bgGrad.addColorStop(1, '#050811');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle geometric architectural grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.lineWidth = 1;
  for (let x = 60; x < width; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 60; y < height; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Focused brand glow behind visual frame
  const glow = ctx.createRadialGradient(930, 260, 20, 930, 260, 420);
  glow.addColorStop(0, `${theme.accentHex}55`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Top 5px brand signature bar
  ctx.fillStyle = theme.accentHex;
  ctx.fillRect(0, 0, width, 6);

  // 2. Right visual panel (or branded editorial emblem panel when no cover image)
  const rightX = 740;
  const rightY = 58;
  const rightW = 402;
  const rightH = 514;

  ctx.save();
  drawRoundedRect(ctx, rightX, rightY, rightW, rightH, 24);
  ctx.clip();

  if (coverImage) {
    const scale = Math.max(rightW / coverImage.width, rightH / coverImage.height);
    const drawW = coverImage.width * scale;
    const drawH = coverImage.height * scale;
    const drawX = rightX + (rightW - drawW) / 2;
    const drawY = rightY + (rightH - drawH) / 2;
    ctx.drawImage(coverImage, drawX, drawY, drawW, drawH);

    // Subtle bottom scrim
    const scrim = ctx.createLinearGradient(0, rightY + rightH * 0.5, 0, rightY + rightH);
    scrim.addColorStop(0, 'rgba(5, 8, 17, 0)');
    scrim.addColorStop(1, 'rgba(5, 8, 17, 0.78)');
    ctx.fillStyle = scrim;
    ctx.fillRect(rightX, rightY, rightW, rightH);
  } else {
    const cardGrad = ctx.createLinearGradient(rightX, rightY, rightX + rightW, rightY + rightH);
    cardGrad.addColorStop(0, `${theme.accentHex}33`);
    cardGrad.addColorStop(1, 'rgba(15, 23, 42, 0.95)');
    ctx.fillStyle = cardGrad;
    ctx.fillRect(rightX, rightY, rightW, rightH);

    // Geometric emblem rings
    const cx = rightX + rightW / 2;
    const cy = rightY + rightH / 2 - 20;
    ctx.strokeStyle = `${theme.accentHex}66`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 80, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = theme.accentHex;
    ctx.beginPath();
    ctx.arc(cx, cy, 52, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const initials =
      theme.section === 'sportech-podcast'
        ? 'SP'
        : theme.section === 'sportech-innovations'
        ? 'SI'
        : theme.section === 'sportech-fitness'
        ? 'SF'
        : 'SE';
    ctx.fillText(initials, cx, cy);

    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(theme.brandName.toUpperCase(), cx, cy + 92);

    ctx.fillStyle = 'rgba(148,163,184,0.9)';
    ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(theme.shortLabel, cx, cy + 118);
  }
  ctx.restore();

  // Thin crisp border on right frame
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, rightX, rightY, rightW, rightH, 24);
  ctx.stroke();

  // 3. Left Branded Editorial Copy Zone
  const leftX = 62;
  const maxTextW = 630;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Brand lockup badge at top left
  ctx.fillStyle = theme.accentHex;
  drawRoundedRect(ctx, leftX, 62, 42, 42, 11);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S', leftX + 21, 84);

  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(theme.brandName, leftX + 56, 82);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    payload.badgeText || theme.shortLabel,
    leftX + 56,
    102
  );

  // Clean unboxed meta kicker
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  const metaText = payload.metaLine || payload.subtitle || theme.shortLabel;
  ctx.fillText(metaText.slice(0, 68), leftX, 168);

  // Bold Main Headline
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
  const titleLines = wrapCanvasText(ctx, payload.title, maxTextW, 3);
  let cursorY = 224;
  for (const line of titleLines) {
    ctx.fillText(line, leftX, cursorY);
    cursorY += 54;
  }

  // Compelling summary teaser
  if (payload.description) {
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
    const descLines = wrapCanvasText(ctx, payload.description, maxTextW, 2);
    cursorY += 12;
    for (const line of descLines) {
      ctx.fillText(line, leftX, cursorY);
      cursorY += 30;
    }
  }

  // Bottom CTA Button + Verified Domain Link
  const ctaY = 500;
  const ctaLabel = `${payload.ctaLabel || 'Open Inside Sportech'}  →`;
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  const ctaTextW = ctx.measureText(ctaLabel).width;
  const ctaW = Math.min(maxTextW, ctaTextW + 52);

  ctx.fillStyle = theme.accentHex;
  drawRoundedRect(ctx, leftX, ctaY, ctaW, 54, 14);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.fillText(ctaLabel, leftX + 26, ctaY + 27);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 14px "Plus Jakarta Sans", sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(theme.displayUrlLabel, leftX, 585);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/png', 0.95);
  });
}
