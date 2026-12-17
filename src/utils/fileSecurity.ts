/**
 * Client-side & shared upload security validation using binary magic-byte inspection,
 * deep ZIP/OOXML & PDF active-content inspection, OLE2 MSI spoofing detection,
 * dangerous extension blocking, randomized storage key generation, and SVG sanitization.
 *
 * Security rule: Never rely solely on File.name extensions or browser-supplied File.type
 * MIME strings, both of which are trivially forged by renaming files.
 */

export type UploadExpectedCategory = 'image' | 'logo' | 'document' | 'video' | 'audio';
export type UploadScanStatus = 'verified_clean' | 'pending_scan' | 'quarantined';

export const UPLOAD_MAX_BYTES: Record<UploadExpectedCategory, number> = {
  image: 10 * 1024 * 1024, // 10 MB raw raster image prior to canvas compression
  logo: 5 * 1024 * 1024, // 5 MB raw logo image / SVG
  document: 750 * 1024, // 750 KB raw for Firestore Data URL document attachments (keeps doc < 1 MB limit)
  video: 390 * 1024, // 390 KB raw for inline Firestore clip attachments
  audio: 390 * 1024, // 390 KB raw for inline Firestore audio bites
};

export const BLOCKED_DANGEROUS_EXTENSIONS = new Set([
  'exe', 'bat', 'cmd', 'com', 'scr', 'msi', 'msp', 'pif', 'reg', 'inf',
  'sh', 'bash', 'zsh', 'ksh', 'csh', 'ps1', 'psm1', 'psd1', 'vbs', 'vbe', 'wsf', 'wsh',
  'js', 'mjs', 'cjs', 'jse', 'hta', 'chm',
  'html', 'htm', 'xhtml', 'shtml', 'mht', 'mhtml', 'svgz', 'xml', 'xsl', 'xslt',
  'php', 'phtml', 'phar', 'jsp', 'jspx', 'asp', 'aspx', 'cgi', 'pl', 'py', 'rb',
  'dll', 'so', 'dylib', 'sys', 'drv', 'ocx', 'cpl',
  'jar', 'war', 'ear', 'apk', 'aab', 'ipa', 'dmg', 'iso', 'img', 'lnk', 'url', 'scf',
]);

// Known Windows Installer (.msi) Root Storage CLSID {000C1084-0000-0000-C000-000000000046}
const OLE2_MSI_CLSID = [
  0x84, 0x10, 0x0c, 0x00, 0x00, 0x00, 0x00, 0x00,
  0xc0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46,
];

const EXTENSION_CANONICAL_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  heic: 'image/heic',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
  rtf: 'application/rtf',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/plain',
  json: 'application/json',
  mp4: 'video/mp4',
  m4v: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  flac: 'audio/flac',
};

const MIME_TO_SAFE_EXTENSION: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'image/bmp': 'bmp',
  'image/x-icon': 'ico',
  'image/heic': 'heic',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
  'application/msword': 'doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.ms-excel': 'xls',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  'application/zip': 'zip',
  'application/rtf': 'rtf',
  'text/plain': 'txt',
  'text/csv': 'csv',
  'application/json': 'json',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a',
  'audio/flac': 'flac',
};

export function isBlockedDangerousFilename(fileName: string): { blocked: boolean; reason?: string } {
  const name = (fileName || '').trim();
  if (!name) {
    return { blocked: true, reason: 'Uploaded file must have a valid filename.' };
  }
  if (name.length > 180) {
    return { blocked: true, reason: 'Filename exceeds maximum allowed length (180 characters).' };
  }
  if (/[\u0000-\u001f\u007f]/.test(name) || name.includes('..') || name.includes('/') || name.includes('\\')) {
    return { blocked: true, reason: 'Filename contains disallowed path or control characters.' };
  }
  if (name.startsWith('.')) {
    return { blocked: true, reason: 'Hidden dot-files are not permitted for upload.' };
  }
  const parts = name.toLowerCase().split('.').filter(Boolean);
  if (parts.length < 2) {
    return { blocked: false };
  }
  const lastExt = parts[parts.length - 1];
  if (BLOCKED_DANGEROUS_EXTENSIONS.has(lastExt)) {
    return {
      blocked: true,
      reason: `Executable or active script file type (.${lastExt}) is blocked for security.`,
    };
  }
  // Catch suspicious double-extensions like invoice.exe.pdf or payload.html.txt
  for (let i = 1; i < parts.length - 1; i++) {
    if (BLOCKED_DANGEROUS_EXTENSIONS.has(parts[i])) {
      return {
        blocked: true,
        reason: `Disallowed embedded extension (.${parts[i]}) detected in filename.`,
      };
    }
  }
  return { blocked: false };
}

/**
 * Normalizes a user-supplied filename for safe UI display and download headers,
 * stripping path segments, control characters, and unsafe characters.
 */
export function sanitizeUploadFilename(fileName: string, fallbackExt?: string): string {
  const baseOnly = (fileName || '')
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .trim() || 'sportech_file';

  const parts = baseOnly.split('.').filter(Boolean);
  const rawExt = parts.length > 1 ? parts.pop()!.toLowerCase().replace(/[^a-z0-9]/g, '') : '';
  const safeStem = (parts.join('_') || 'sportech_file')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80) || 'sportech_file';

  const safeExt =
    rawExt && !BLOCKED_DANGEROUS_EXTENSIONS.has(rawExt)
      ? rawExt
      : fallbackExt
        ? fallbackExt.toLowerCase().replace(/[^a-z0-9]/g, '')
        : '';

  return safeExt ? `${safeStem}.${safeExt}` : safeStem;
}

/**
 * Generates an unpredictable, collision-resistant storage object path with cryptographic entropy
 * so attackers cannot guess or overwrite existing files by filename.
 */
export function generateRandomizedStorageKey(
  prefix: string,
  mimeOrExt: string
): string {
  const cleanPrefix = (prefix || 'uploads')
    .replace(/\.{2,}/g, '')
    .replace(/[^a-zA-Z0-9/_-]/g, '')
    .replace(/^\/+|\/+$/g, '') || 'uploads';

  const lower = (mimeOrExt || '').toLowerCase().trim();
  const mappedExt = MIME_TO_SAFE_EXTENSION[lower] || lower.replace(/^\./, '').replace(/[^a-z0-9]/g, '');
  const safeExt = mappedExt && !BLOCKED_DANGEROUS_EXTENSIONS.has(mappedExt) ? mappedExt : 'bin';

  let randomHex = '';
  const gCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
  if (gCrypto && typeof gCrypto.getRandomValues === 'function') {
    const buf = new Uint8Array(12);
    gCrypto.getRandomValues(buf);
    randomHex = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    randomHex = `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 12)}`;
  }

  return `${cleanPrefix}/${Date.now().toString(36)}_${randomHex}.${safeExt}`;
}

export async function computeBufferSha256Hex(bytes: Uint8Array): Promise<string | undefined> {
  try {
    const gCrypto = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined;
    if (!gCrypto?.subtle) return undefined;
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await gCrypto.subtle.digest('SHA-256', copy.buffer);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return undefined;
  }
}

function startsWithBytes(bytes: Uint8Array, sig: number[], offset = 0): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function containsByteSequence(bytes: Uint8Array, sig: number[]): boolean {
  if (bytes.length < sig.length) return false;
  outer: for (let i = 0; i <= bytes.length - sig.length; i++) {
    for (let j = 0; j < sig.length; j++) {
      if (bytes[i + j] !== sig[j]) continue outer;
    }
    return true;
  }
  return false;
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) return '';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function bytesAsAsciiLower(bytes: Uint8Array, maxBytes = 512 * 1024): string {
  const limit = Math.min(bytes.length, maxBytes);
  let out = '';
  for (let i = 0; i < limit; i++) {
    const b = bytes[i];
    out += b >= 0x20 && b <= 0x7e ? String.fromCharCode(b).toLowerCase() : ' ';
  }
  return out;
}

function bytesHeadAsText(bytes: Uint8Array, maxBytes = 1024): string {
  const slice = bytes.subarray(0, Math.min(bytes.length, maxBytes));
  let out = '';
  for (let i = 0; i < slice.length; i++) {
    const b = slice[i];
    if (b === 0) return '';
    out += String.fromCharCode(b);
  }
  return out;
}

/**
 * Inspects ZIP / OOXML Local File Headers (PK\x03\x04) and Central Directory entries (PK\x01\x02)
 * without external dependencies to reject archives carrying executables, scripts, path traversal,
 * or suspicious double-extensions.
 */
export function inspectZipContainerSafety(bytes: Uint8Array): {
  safe: boolean;
  entryNames: string[];
  isOoxml: boolean;
  reason?: string;
} {
  const entryNames: string[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let inspectedEntries = 0;

  for (let i = 0; i <= bytes.length - 30 && inspectedEntries < 200; i++) {
    // Local file header: 0x50 0x4b 0x03 0x04
    const isLocalHeader =
      bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x03 && bytes[i + 3] === 0x04;
    // Central directory header: 0x50 0x4b 0x01 0x02
    const isCentralHeader =
      bytes[i] === 0x50 && bytes[i + 1] === 0x4b && bytes[i + 2] === 0x01 && bytes[i + 3] === 0x02;

    if (!isLocalHeader && !isCentralHeader) continue;

    let nameOffset = 0;
    let nameLen = 0;
    if (isLocalHeader && i + 30 <= bytes.length) {
      nameLen = view.getUint16(i + 26, true);
      nameOffset = i + 30;
    } else if (isCentralHeader && i + 46 <= bytes.length) {
      nameLen = view.getUint16(i + 28, true);
      nameOffset = i + 46;
    }

    if (nameLen <= 0 || nameLen > 512 || nameOffset + nameLen > bytes.length) {
      continue;
    }

    let entryName = '';
    for (let j = 0; j < nameLen; j++) {
      entryName += String.fromCharCode(bytes[nameOffset + j]);
    }
    entryNames.push(entryName);
    inspectedEntries++;

    if (
      entryName.includes('\0') ||
      entryName.includes('..') ||
      entryName.startsWith('/') ||
      entryName.startsWith('\\') ||
      /^[a-zA-Z]:/.test(entryName)
    ) {
      return {
        safe: false,
        entryNames,
        isOoxml: false,
        reason: 'Archive entry contains disallowed path traversal or absolute path.',
      };
    }

    const baseName = entryName.split(/[\\/]/).filter(Boolean).pop() || '';
    if (baseName) {
      const lowerEntry = entryName.toLowerCase();
      const isStandardOoxmlXml =
        lowerEntry.endsWith('.xml') &&
        (lowerEntry === '[content_types].xml' ||
          /^(?:word|xl|ppt|docprops|customxml|_rels)\//.test(lowerEntry)) &&
        !lowerEntry.slice(0, -4).split('.').slice(1).some((p) => BLOCKED_DANGEROUS_EXTENSIONS.has(p));

      if (!isStandardOoxmlXml) {
        const check = isBlockedDangerousFilename(baseName);
        if (check.blocked) {
          return {
            safe: false,
            entryNames,
            isOoxml: false,
            reason: `Archive contains prohibited executable or script entry (${baseName}).`,
          };
        }
      }
    }
  }

  const lowerNames = entryNames.map((n) => n.toLowerCase());
  const isOoxml =
    lowerNames.includes('[content_types].xml') ||
    lowerNames.some((n) => n.startsWith('word/') || n.startsWith('xl/') || n.startsWith('ppt/'));

  return { safe: true, entryNames, isOoxml };
}

function resolveZipOrOoxmlMime(ext: string, entryNames: string[]): string {
  const lowerNames = entryNames.map((n) => n.toLowerCase());
  if (lowerNames.some((n) => n.startsWith('word/')) || ext === 'docx') {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (lowerNames.some((n) => n.startsWith('xl/')) || ext === 'xlsx') {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  if (lowerNames.some((n) => n.startsWith('ppt/')) || ext === 'pptx') {
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  }
  return 'application/zip';
}

/**
 * Inspects full PDF or plain-text buffers for embedded JavaScript/Launch actions or HTML/PHP polyglots.
 */
function inspectDocumentActivePayloads(
  bytes: Uint8Array,
  category: MagicDetectionResult['category']
): { safe: boolean; reason?: string } {
  const ascii = bytesAsAsciiLower(bytes, 1024 * 1024);

  if (category === 'document' && ascii.startsWith('%pdf-')) {
    if (/\/(?:javascript|js|launch|richmedia|submitform|importdata)\b/.test(ascii)) {
      return {
        safe: false,
        reason: 'Security check rejected PDF containing embedded JavaScript, Launch, or Form-Submit actions.',
      };
    }
    if (/\/openaction\b/.test(ascii) && /\/(?:uri|gotor|rendition|sound|movie)\b/.test(ascii)) {
      return {
        safe: false,
        reason: 'Security check rejected PDF containing automatic external OpenAction triggers.',
      };
    }
  }

  if (category === 'text') {
    if (
      /<!doctype\s+html|<html\b|<script\b|<iframe\b|<object\b|<embed\b|<\?php\b|\bon(?:load|error|click|mouseover)\s*=/i.test(
        ascii
      )
    ) {
      return {
        safe: false,
        reason: 'Security check rejected active HTML, SVG, or script payload disguised as plain text.',
      };
    }
  }

  return { safe: true };
}

export interface MagicDetectionResult {
  detectedMime: string;
  category: 'image' | 'svg' | 'document' | 'archive' | 'text' | 'video' | 'audio' | 'dangerous' | 'unknown';
}

/**
 * Inspects actual binary magic headers (not extension/MIME string) to classify uploaded bytes.
 */
export function detectBinaryMagicMime(bytes: Uint8Array): MagicDetectionResult {
  if (!bytes || bytes.length === 0) {
    return { detectedMime: 'application/octet-stream', category: 'unknown' };
  }

  // 1. Block executable binaries (PE/MZ, ELF, Mach-O, Shebang scripts, Java class)
  if (startsWithBytes(bytes, [0x4d, 0x5a])) {
    return { detectedMime: 'application/x-msdownload', category: 'dangerous' };
  }
  if (startsWithBytes(bytes, [0x7f, 0x45, 0x4c, 0x46])) {
    return { detectedMime: 'application/x-elf', category: 'dangerous' };
  }
  if (
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xce]) ||
    startsWithBytes(bytes, [0xfe, 0xed, 0xfa, 0xcf]) ||
    startsWithBytes(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xce, 0xfa, 0xed, 0xfe]) ||
    startsWithBytes(bytes, [0xca, 0xfe, 0xba, 0xbe])
  ) {
    return { detectedMime: 'application/x-mach-binary', category: 'dangerous' };
  }
  if (startsWithBytes(bytes, [0x23, 0x21])) {
    // "#!" shebang script
    return { detectedMime: 'text/x-shellscript', category: 'dangerous' };
  }

  // 2. Raster images
  if (startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { detectedMime: 'image/png', category: 'image' };
  }
  if (startsWithBytes(bytes, [0xff, 0xd8, 0xff])) {
    return { detectedMime: 'image/jpeg', category: 'image' };
  }
  if (asciiAt(bytes, 0, 6) === 'GIF87a' || asciiAt(bytes, 0, 6) === 'GIF89a') {
    return { detectedMime: 'image/gif', category: 'image' };
  }
  if (asciiAt(bytes, 0, 4) === 'RIFF' && asciiAt(bytes, 8, 4) === 'WEBP') {
    return { detectedMime: 'image/webp', category: 'image' };
  }
  if (startsWithBytes(bytes, [0x42, 0x4d])) {
    return { detectedMime: 'image/bmp', category: 'image' };
  }
  if (startsWithBytes(bytes, [0x00, 0x00, 0x01, 0x00])) {
    return { detectedMime: 'image/x-icon', category: 'image' };
  }

  // 3. Containerized ISO BMFF (AVIF / HEIC vs MP4 / M4A / MOV)
  if (bytes.length >= 12 && asciiAt(bytes, 4, 4) === 'ftyp') {
    const brand = asciiAt(bytes, 8, 4).toLowerCase();
    if (brand === 'avif' || brand === 'avis') {
      return { detectedMime: 'image/avif', category: 'image' };
    }
    if (brand === 'heic' || brand === 'heix' || brand === 'mif1') {
      return { detectedMime: 'image/heic', category: 'image' };
    }
    if (brand === 'm4a ' || brand === 'm4b ') {
      return { detectedMime: 'audio/mp4', category: 'audio' };
    }
    if (brand === 'qt  ') {
      return { detectedMime: 'video/quicktime', category: 'video' };
    }
    return { detectedMime: 'video/mp4', category: 'video' };
  }

  // 4. WebM / Matroska (EBML)
  if (startsWithBytes(bytes, [0x1a, 0x45, 0xdf, 0xa3])) {
    return { detectedMime: 'video/webm', category: 'video' };
  }

  // 5. RIFF Audio/Video (WAV / AVI)
  if (asciiAt(bytes, 0, 4) === 'RIFF') {
    const riffSub = asciiAt(bytes, 8, 4);
    if (riffSub === 'WAVE') return { detectedMime: 'audio/wav', category: 'audio' };
    if (riffSub === 'AVI ') return { detectedMime: 'video/x-msvideo', category: 'video' };
  }

  // 6. Audio headers (MP3 ID3/frame sync, OGG, FLAC)
  if (asciiAt(bytes, 0, 3) === 'ID3' || (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) {
    return { detectedMime: 'audio/mpeg', category: 'audio' };
  }
  if (asciiAt(bytes, 0, 4) === 'OggS') {
    return { detectedMime: 'audio/ogg', category: 'audio' };
  }
  if (asciiAt(bytes, 0, 4) === 'fLaC') {
    return { detectedMime: 'audio/flac', category: 'audio' };
  }

  // 7. Documents & Archives
  if (asciiAt(bytes, 0, 5) === '%PDF-') {
    return { detectedMime: 'application/pdf', category: 'document' };
  }
  if (
    startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x05, 0x06]) ||
    startsWithBytes(bytes, [0x50, 0x4b, 0x07, 0x08])
  ) {
    // ZIP & OOXML (.docx, .xlsx, .pptx)
    return { detectedMime: 'application/zip', category: 'archive' };
  }
  if (startsWithBytes(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    // Block Windows Installer (.msi) disguised with OLE2 Compound Binary header
    if (containsByteSequence(bytes, OLE2_MSI_CLSID)) {
      return { detectedMime: 'application/x-msi', category: 'dangerous' };
    }
    // OLE2 Compound Document (.doc, .xls, .ppt)
    return { detectedMime: 'application/msword', category: 'document' };
  }
  if (startsWithBytes(bytes, [0x52, 0x61, 0x72, 0x21, 0x1a, 0x07])) {
    return { detectedMime: 'application/vnd.rar', category: 'archive' };
  }
  if (startsWithBytes(bytes, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    return { detectedMime: 'application/x-7z-compressed', category: 'archive' };
  }
  if (startsWithBytes(bytes, [0x1f, 0x8b])) {
    return { detectedMime: 'application/gzip', category: 'archive' };
  }
  if (asciiAt(bytes, 0, 5) === '{\\rtf') {
    return { detectedMime: 'application/rtf', category: 'document' };
  }

  // 8. Text / Markup sniffing (HTML / PHP disguise vs SVG vs safe plain text/CSV)
  const headText = bytesHeadAsText(bytes, 2048);
  if (headText) {
    const trimmed = headText.replace(/^\uFEFF/, '').trimStart().toLowerCase();
    if (
      trimmed.startsWith('<!doctype html') ||
      trimmed.startsWith('<html') ||
      trimmed.startsWith('<script') ||
      trimmed.startsWith('<?php') ||
      trimmed.includes('<script') ||
      trimmed.includes('<iframe')
    ) {
      return { detectedMime: 'text/html', category: 'dangerous' };
    }
    if (trimmed.startsWith('<svg') || (trimmed.startsWith('<?xml') && trimmed.includes('<svg'))) {
      return { detectedMime: 'image/svg+xml', category: 'svg' };
    }
    // Verify printable ASCII/UTF-8 text without control characters (excluding \t, \r, \n)
    let looksLikeText = true;
    for (let i = 0; i < Math.min(bytes.length, 2048); i++) {
      const b = bytes[i];
      if (b < 0x09 || (b > 0x0d && b < 0x20)) {
        looksLikeText = false;
        break;
      }
    }
    if (looksLikeText) {
      return { detectedMime: 'text/plain', category: 'text' };
    }
  }

  return { detectedMime: 'application/octet-stream', category: 'unknown' };
}

/**
 * Strips potentially active script/XXE/embedding/external-reference vectors from SVG text.
 */
export function sanitizeSvgMarkupStrict(svgText: string): string {
  return svgText
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!ENTITY[\s\S]*?>/gi, '')
    .replace(/<\?xml-stylesheet[\s\S]*?\?>/gi, '')
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<script\b[^>]*\/?>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .replace(/<(?:iframe|object|embed|applet|meta|base|link|handler|listener)\b[^>]*\/?>/gi, '')
    .replace(/<(?:animate|animateTransform|set)\b[^>]*\battributeName\s*=\s*["']\s*(?:href|xlink:href|on[a-z]+)\s*["'][^>]*\/?>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?(?:@import|expression\s*\(|javascript:)[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*["']\s*(?:javascript|vbscript|data\s*:\s*(?:text\/html|image\/svg\+xml)|https?:\/\/)[^"']*["']/gi, '');
}

function checkExtensionConsistency(
  ext: string,
  magic: MagicDetectionResult,
  expectedCategory: UploadExpectedCategory
): { consistent: boolean; resolvedMime: string; reason?: string } {
  // No extension: permit only if magic category matches expected category
  if (!ext) {
    return { consistent: true, resolvedMime: magic.detectedMime };
  }

  if (expectedCategory === 'image' || expectedCategory === 'logo') {
    if (magic.category === 'svg') {
      if (ext !== 'svg') {
        return {
          consistent: false,
          resolvedMime: magic.detectedMime,
          reason: 'SVG content must use a .svg filename extension.',
        };
      }
      return { consistent: true, resolvedMime: 'image/svg+xml' };
    }
    if (magic.category === 'image') {
      const allowedImageExts = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'bmp', 'ico', 'heic']);
      if (!allowedImageExts.has(ext)) {
        return {
          consistent: false,
          resolvedMime: magic.detectedMime,
          reason: `Image binary header (${magic.detectedMime}) does not match extension .${ext}.`,
        };
      }
      return { consistent: true, resolvedMime: magic.detectedMime };
    }
  }

  if (expectedCategory === 'video') {
    if (!['mp4', 'm4v', 'webm', 'mov', 'avi'].includes(ext)) {
      return {
        consistent: false,
        resolvedMime: magic.detectedMime,
        reason: `Video binary header does not match extension .${ext}.`,
      };
    }
    return { consistent: true, resolvedMime: magic.detectedMime };
  }

  if (expectedCategory === 'audio') {
    if (!['mp3', 'wav', 'ogg', 'm4a', 'aac', 'flac', 'webm'].includes(ext)) {
      return {
        consistent: false,
        resolvedMime: magic.detectedMime,
        reason: `Audio binary header does not match extension .${ext}.`,
      };
    }
    return { consistent: true, resolvedMime: magic.detectedMime };
  }

  // Document category consistency checks
  if (magic.category === 'image') {
    const allowedImageExts = new Set(['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif', 'bmp', 'ico', 'heic']);
    if (!allowedImageExts.has(ext)) {
      return {
        consistent: false,
        resolvedMime: magic.detectedMime,
        reason: `Image binary header (${magic.detectedMime}) cannot be uploaded with document extension .${ext}.`,
      };
    }
    return { consistent: true, resolvedMime: magic.detectedMime };
  }
  if (magic.detectedMime === 'application/pdf' && ext !== 'pdf') {
    return { consistent: false, resolvedMime: magic.detectedMime, reason: 'PDF content must use a .pdf extension.' };
  }
  if (magic.detectedMime === 'application/rtf' && ext !== 'rtf') {
    return { consistent: false, resolvedMime: magic.detectedMime, reason: 'RTF content must use a .rtf extension.' };
  }
  if (magic.detectedMime === 'application/msword') {
    if (!['doc', 'xls', 'ppt'].includes(ext)) {
      return { consistent: false, resolvedMime: magic.detectedMime, reason: 'Legacy Office binary requires .doc, .xls, or .ppt extension.' };
    }
    return { consistent: true, resolvedMime: EXTENSION_CANONICAL_MIME[ext] || magic.detectedMime };
  }
  if (magic.category === 'archive') {
    if (magic.detectedMime !== 'application/zip' || !['zip', 'docx', 'xlsx', 'pptx'].includes(ext)) {
      return {
        consistent: false,
        resolvedMime: magic.detectedMime,
        reason: 'Archive uploads only permit verified .zip, .docx, .xlsx, or .pptx containers.',
      };
    }
  }
  if (magic.category === 'text') {
    const resolvedMime = ext === 'csv' ? 'text/csv' : ext === 'json' ? 'application/json' : 'text/plain';
    return { consistent: true, resolvedMime };
  }

  return { consistent: true, resolvedMime: magic.detectedMime };
}

/**
 * Validates raw file bytes against filename safety, size limits, binary magic headers,
 * extension consistency, ZIP container entries, and PDF/text active-content payloads.
 */
export function validateBinaryUploadBytes(
  bytes: Uint8Array,
  fileName: string,
  expectedCategory: UploadExpectedCategory,
  maxBytes = UPLOAD_MAX_BYTES[expectedCategory],
  reportedSizeBytes?: number
): {
  valid: boolean;
  error?: string;
  detectedMime?: string;
  sanitizedFileName?: string;
  magicCategory?: MagicDetectionResult['category'];
} {
  const nameCheck = isBlockedDangerousFilename(fileName);
  if (nameCheck.blocked) {
    return { valid: false, error: nameCheck.reason };
  }

  const effectiveSize = reportedSizeBytes ?? bytes.length;
  if (effectiveSize <= 0 || bytes.length === 0) {
    return { valid: false, error: 'Uploaded file appears empty.' };
  }
  if (effectiveSize > maxBytes) {
    const limitLabel =
      maxBytes >= 1024 * 1024
        ? `${(maxBytes / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.round(maxBytes / 1024)} KB`;
    return {
      valid: false,
      error: `File exceeds the maximum permitted upload size (${limitLabel}).`,
    };
  }

  const magic = detectBinaryMagicMime(bytes);
  if (magic.category === 'dangerous') {
    return {
      valid: false,
      error: `Security check rejected disguised executable, installer, or active HTML/script payload (${magic.detectedMime}).`,
      detectedMime: magic.detectedMime,
      magicCategory: magic.category,
    };
  }

  const parts = fileName.trim().toLowerCase().split('.').filter(Boolean);
  const ext = parts.length > 1 ? parts[parts.length - 1] : '';

  const consistency = checkExtensionConsistency(ext, magic, expectedCategory);
  if (!consistency.consistent) {
    return {
      valid: false,
      error: consistency.reason || 'File extension does not match the actual binary header.',
      detectedMime: magic.detectedMime,
      magicCategory: magic.category,
    };
  }

  let resolvedMime = consistency.resolvedMime;

  if (expectedCategory === 'image') {
    if (magic.category !== 'image') {
      return {
        valid: false,
        error: 'Uploaded file bytes do not match a valid raster image header (PNG, JPEG, WebP, GIF, AVIF).',
        detectedMime: magic.detectedMime,
        magicCategory: magic.category,
      };
    }
    return {
      valid: true,
      detectedMime: resolvedMime,
      sanitizedFileName: sanitizeUploadFilename(fileName, MIME_TO_SAFE_EXTENSION[resolvedMime]),
      magicCategory: magic.category,
    };
  }

  if (expectedCategory === 'logo') {
    if (magic.category !== 'image' && magic.category !== 'svg') {
      return {
        valid: false,
        error: 'Logo upload must be a verified raster image (PNG, JPEG, WebP) or clean SVG vector file.',
        detectedMime: magic.detectedMime,
        magicCategory: magic.category,
      };
    }
    return {
      valid: true,
      detectedMime: resolvedMime,
      sanitizedFileName: sanitizeUploadFilename(fileName, MIME_TO_SAFE_EXTENSION[resolvedMime]),
      magicCategory: magic.category,
    };
  }

  if (expectedCategory === 'video') {
    if (magic.category !== 'video') {
      return {
        valid: false,
        error: 'Uploaded file content does not match a valid video signature (MP4, WebM, MOV).',
        detectedMime: magic.detectedMime,
        magicCategory: magic.category,
      };
    }
    return {
      valid: true,
      detectedMime: resolvedMime,
      sanitizedFileName: sanitizeUploadFilename(fileName, MIME_TO_SAFE_EXTENSION[resolvedMime]),
      magicCategory: magic.category,
    };
  }

  if (expectedCategory === 'audio') {
    if (magic.category !== 'audio' && magic.category !== 'video') {
      return {
        valid: false,
        error: 'Uploaded file content does not match a valid audio signature (MP3, WAV, OGG, M4A, FLAC).',
        detectedMime: magic.detectedMime,
        magicCategory: magic.category,
      };
    }
    return {
      valid: true,
      detectedMime: resolvedMime,
      sanitizedFileName: sanitizeUploadFilename(fileName, MIME_TO_SAFE_EXTENSION[resolvedMime]),
      magicCategory: magic.category,
    };
  }

  // Document uploads (PDF, Office docs, safe ZIP archives, plain/CSV text, or raster scans)
  if (magic.category === 'archive') {
    const zipSafety = inspectZipContainerSafety(bytes);
    if (!zipSafety.safe) {
      return {
        valid: false,
        error: zipSafety.reason || 'Archive rejected because it contains prohibited or unsafe entries.',
        detectedMime: resolvedMime,
        magicCategory: magic.category,
      };
    }
    if (['docx', 'xlsx', 'pptx'].includes(ext) && !zipSafety.isOoxml && zipSafety.entryNames.length > 0) {
      return {
        valid: false,
        error: `Archive content does not match Office Open XML structure for .${ext}.`,
        detectedMime: resolvedMime,
        magicCategory: magic.category,
      };
    }
    resolvedMime = resolveZipOrOoxmlMime(ext, zipSafety.entryNames);
    return {
      valid: true,
      detectedMime: resolvedMime,
      sanitizedFileName: sanitizeUploadFilename(fileName, MIME_TO_SAFE_EXTENSION[resolvedMime]),
      magicCategory: magic.category,
    };
  }

  if (magic.category === 'document' || magic.category === 'image') {
    const payloadCheck = inspectDocumentActivePayloads(bytes, magic.category);
    if (!payloadCheck.safe) {
      return {
        valid: false,
        error: payloadCheck.reason,
        detectedMime: resolvedMime,
        magicCategory: magic.category,
      };
    }
    return {
      valid: true,
      detectedMime: resolvedMime,
      sanitizedFileName: sanitizeUploadFilename(fileName, MIME_TO_SAFE_EXTENSION[resolvedMime]),
      magicCategory: magic.category,
    };
  }

  if (magic.category === 'text' && ['txt', 'csv', 'json', 'md'].includes(ext)) {
    const payloadCheck = inspectDocumentActivePayloads(bytes, magic.category);
    if (!payloadCheck.safe) {
      return {
        valid: false,
        error: payloadCheck.reason,
        detectedMime: resolvedMime,
        magicCategory: magic.category,
      };
    }
    return {
      valid: true,
      detectedMime: resolvedMime,
      sanitizedFileName: sanitizeUploadFilename(fileName, MIME_TO_SAFE_EXTENSION[resolvedMime]),
      magicCategory: magic.category,
    };
  }

  return {
    valid: false,
    error: 'Unrecognized or unsupported document binary signature. Allowed: PDF, Office (DOC/DOCX/XLS/XLSX/PPT/PPTX), ZIP, TXT/CSV, or PNG/JPEG.',
    detectedMime: magic.detectedMime,
    magicCategory: magic.category,
  };
}

/**
 * Browser helper: inspects up to 1 MB for document/logo files (to catch full-buffer ZIP/PDF/polyglot threats)
 * or 4 KB header for large raster images/video/audio prior to canvas compression/encoding.
 */
export async function validateBrowserFileMagicBytes(
  file: File,
  expectedCategory: UploadExpectedCategory,
  maxBytes = UPLOAD_MAX_BYTES[expectedCategory]
): Promise<{
  valid: boolean;
  error?: string;
  detectedMime?: string;
  sanitizedFileName?: string;
  sha256?: string;
  magicCategory?: MagicDetectionResult['category'];
}> {
  const inspectLimit =
    expectedCategory === 'document' || expectedCategory === 'logo'
      ? Math.min(file.size, 1024 * 1024)
      : Math.min(file.size, 4096);
  const headerBuf = await file.slice(0, Math.max(0, inspectLimit)).arrayBuffer();
  const headerBytes = new Uint8Array(headerBuf);
  const res = validateBinaryUploadBytes(headerBytes, file.name, expectedCategory, maxBytes, file.size);
  if (!res.valid) {
    return res;
  }
  const sha256 =
    file.size <= 2 * 1024 * 1024
      ? await computeBufferSha256Hex(
          file.size === headerBytes.length ? headerBytes : new Uint8Array(await file.arrayBuffer())
        )
      : undefined;
  return { ...res, sha256 };
}

/**
 * Validates external or local media URLs against unsafe schemes (`javascript:`, `http://`, `//`).
 */
export function isSafeMediaUrl(url: string): boolean {
  const trimmed = (url || '').trim();
  if (!trimmed || trimmed.length > 2000) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  if (trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      return !parsed.username && !parsed.password;
    } catch {
      return false;
    }
  }
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif|avif|svg\+xml);/i.test(trimmed)) {
    return !/(?:<script|<foreignObject|<iframe|\bon[a-z]+\s*=|javascript:)/i.test(trimmed);
  }
  return false;
}
