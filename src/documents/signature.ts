/** The part of the canvas with ink, as a PNG with a clear background. Nothing when it is empty. */
export function trimmedPng(canvas: HTMLCanvasElement): string | null {
  const g = canvas.getContext('2d')!;
  const { data, width, height } = g.getImageData(0, 0, canvas.width, canvas.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < 40) continue;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  if (x1 - x0 < 30) return null;
  const w = x1 - x0 + 13;
  const h = y1 - y0 + 13;
  const scale = Math.min(1, 640 / w, 260 / h);
  const out = document.createElement('canvas');
  out.width = Math.round(w * scale);
  out.height = Math.round(h * scale);
  out.getContext('2d')!.drawImage(canvas, x0 - 6, y0 - 6, w, h, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

/** Keeps the dark ink of a photo and makes the paper clear. */
export async function inkOnly(file: File): Promise<string> {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1200 / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const image = g.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  const count = new Array<number>(256).fill(0);
  for (let i = 0; i < d.length; i += 4) count[Math.round(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11)]++;
  // Most of the photo is paper: its brightness is the one in the middle.
  let seen = 0;
  let paper = 0;
  while (paper < 255 && (seen += count[paper]) < d.length / 8) paper++;
  const dark = paper * 0.55;
  const light = paper * 0.8;
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    d[i] = d[i + 1] = d[i + 2] = 0;
    d[i + 3] = Math.round(Math.max(0, Math.min(1, (light - v) / Math.max(1, light - dark))) * 255);
  }
  g.putImageData(image, 0, 0);
  const png = trimmedPng(canvas);
  if (!png || png.length > 200_000) throw new Error('no signature');
  return png;
}
