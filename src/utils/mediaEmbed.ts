/**
 * Utility functions to convert external resource and video URLs into embeddable
 * formats that play and display directly within the application without opening new tabs.
 */

export interface EmbeddableMediaInfo {
  type: 'video_embed' | 'video_direct' | 'pdf_embed' | 'office_embed' | 'iframe_web' | 'image' | 'audio';
  embedUrl: string;
  originalUrl: string;
  canEmbed: boolean;
  platform?: 'google_drive' | 'google_docs' | 'google_sheets' | 'google_slides' | 'google_forms' | 'youtube' | 'vimeo' | 'direct_media' | 'web';
}

const SAFE_IMAGE_DATA_URI_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif|avif);base64,[a-zA-Z0-9+/=]+$/i;
const SAFE_VIDEO_DATA_URI_RE = /^data:video\/(?:mp4|webm|ogg);base64,[a-zA-Z0-9+/=]+$/i;
const SAFE_AUDIO_DATA_URI_RE = /^data:audio\/(?:mpeg|mp3|wav|ogg|mp4|webm);base64,[a-zA-Z0-9+/=]+$/i;
const SAFE_PDF_DATA_URI_RE = /^data:application\/pdf;base64,[a-zA-Z0-9+/=]+$/i;

function parseSafeHttpHostname(rawUrl: string): { parsed: URL; host: string } | null {
  try {
    const parsed = new URL(rawUrl);
    if ((parsed.protocol !== 'https:' && parsed.protocol !== 'http:') || parsed.username || parsed.password) {
      return null;
    }
    return { parsed, host: parsed.hostname.toLowerCase() };
  } catch {
    return null;
  }
}

/**
 * Normalizes any pasted URL: removes whitespace, blocks dangerous script/file schemes
 * and embedded credentials, and prepends https:// only for safe domain-like inputs.
 */
export function normalizeSourceUrl(url: string): string {
  if (!url || typeof url !== 'string') return '';
  let cleaned = url.trim();
  if (!cleaned) return '';
  if (/[\u0000-\u001f\u007f]/.test(cleaned)) return '';

  // Block dangerous schemes immediately
  if (/^(?:javascript|vbscript|file|about|ftp|filesystem):/i.test(cleaned)) {
    return '';
  }

  // Leave data: and blob: as-is for strict downstream MIME allowlisting
  if (/^(?:data|blob):/i.test(cleaned)) {
    return cleaned;
  }

  // Reject bare protocol-less other schemes (e.g., mailto: is not embeddable media)
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\/\/)/.test(cleaned)) {
    return '';
  }

  // Prepend https:// if protocol is missing
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(cleaned)) {
    if (cleaned.startsWith('//')) return '';
    cleaned = 'https://' + cleaned;
  }

  const verified = parseSafeHttpHostname(cleaned);
  return verified ? cleaned : '';
}

export function parseEmbeddableMedia(url: string, fallbackType?: string): EmbeddableMediaInfo {
  if (!url || typeof url !== 'string') {
    return {
      type: 'iframe_web',
      embedUrl: '',
      originalUrl: '',
      canEmbed: false,
    };
  }

  const rawTrimmed = url.trim();

  // Bare 11-character YouTube video IDs
  if (/^[a-zA-Z0-9_-]{11}$/.test(rawTrimmed)) {
    return {
      type: 'video_embed',
      embedUrl: `https://www.youtube.com/embed/${rawTrimmed}?autoplay=1&playsinline=1&rel=0`,
      originalUrl: rawTrimmed,
      canEmbed: true,
      platform: 'youtube',
    };
  }

  const cleanUrl = normalizeSourceUrl(rawTrimmed);
  if (!cleanUrl) {
    return {
      type: 'iframe_web',
      embedUrl: '',
      originalUrl: '',
      canEmbed: false,
    };
  }

  // 1. Local Data URLs — strictly allowlist safe base64 MIME headers; block HTML, SVG, ZIP, or script payloads
  if (/^data:/i.test(cleanUrl)) {
    if (SAFE_IMAGE_DATA_URI_RE.test(cleanUrl)) {
      return { type: 'image', embedUrl: cleanUrl, originalUrl: cleanUrl, canEmbed: true, platform: 'direct_media' };
    }
    if (SAFE_VIDEO_DATA_URI_RE.test(cleanUrl)) {
      return { type: 'video_direct', embedUrl: cleanUrl, originalUrl: cleanUrl, canEmbed: true, platform: 'direct_media' };
    }
    if (SAFE_AUDIO_DATA_URI_RE.test(cleanUrl)) {
      return { type: 'audio', embedUrl: cleanUrl, originalUrl: cleanUrl, canEmbed: true, platform: 'direct_media' };
    }
    if (SAFE_PDF_DATA_URI_RE.test(cleanUrl)) {
      return { type: 'pdf_embed', embedUrl: cleanUrl, originalUrl: cleanUrl, canEmbed: true, platform: 'direct_media' };
    }
    // Disallow data:text/html, data:image/svg+xml, data:application/zip, or arbitrary non-PDF documents from active embedding
    return { type: 'pdf_embed', embedUrl: '', originalUrl: cleanUrl, canEmbed: false, platform: 'direct_media' };
  }

  if (/^blob:/i.test(cleanUrl)) {
    if (fallbackType === 'video') {
      return { type: 'video_direct', embedUrl: cleanUrl, originalUrl: cleanUrl, canEmbed: true, platform: 'direct_media' };
    }
    if (fallbackType === 'audio') {
      return { type: 'audio', embedUrl: cleanUrl, originalUrl: cleanUrl, canEmbed: true, platform: 'direct_media' };
    }
    return { type: 'pdf_embed', embedUrl: cleanUrl, originalUrl: cleanUrl, canEmbed: true, platform: 'direct_media' };
  }

  const httpInfo = parseSafeHttpHostname(cleanUrl);
  if (!httpInfo) {
    return {
      type: 'iframe_web',
      embedUrl: '',
      originalUrl: '',
      canEmbed: false,
    };
  }
  const { parsed: parsedUrl, host } = httpInfo;

  // 2. Google Docs / Sheets / Slides / Forms (strict hostname check)
  if (host === 'docs.google.com') {
    const docMatch = parsedUrl.pathname.match(/^\/document\/d\/([a-zA-Z0-9_-]+)/i);
    if (docMatch && docMatch[1]) {
      return {
        type: 'pdf_embed',
        embedUrl: `https://docs.google.com/document/d/${docMatch[1]}/preview`,
        originalUrl: cleanUrl,
        canEmbed: true,
        platform: 'google_docs',
      };
    }

    const sheetMatch = parsedUrl.pathname.match(/^\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/i);
    if (sheetMatch && sheetMatch[1]) {
      return {
        type: 'pdf_embed',
        embedUrl: `https://docs.google.com/spreadsheets/d/${sheetMatch[1]}/preview?widget=true&headers=false`,
        originalUrl: cleanUrl,
        canEmbed: true,
        platform: 'google_sheets',
      };
    }

    const slideMatch = parsedUrl.pathname.match(/^\/presentation\/d\/([a-zA-Z0-9_-]+)/i);
    if (slideMatch && slideMatch[1]) {
      return {
        type: 'pdf_embed',
        embedUrl: `https://docs.google.com/presentation/d/${slideMatch[1]}/preview`,
        originalUrl: cleanUrl,
        canEmbed: true,
        platform: 'google_slides',
      };
    }

    const formMatch = parsedUrl.pathname.match(/^\/forms\/d\/(?:e\/)?([a-zA-Z0-9_-]+)/i);
    if (formMatch && formMatch[1]) {
      const formId = formMatch[1];
      const isE = parsedUrl.pathname.includes('/forms/d/e/');
      const base = isE
        ? `https://docs.google.com/forms/d/e/${formId}/viewform`
        : `https://docs.google.com/forms/d/${formId}/viewform`;
      return {
        type: 'iframe_web',
        embedUrl: `${base}?embedded=true`,
        originalUrl: cleanUrl,
        canEmbed: true,
        platform: 'google_forms',
      };
    }
  }

  // 6. Google Drive file links (strict hostname check)
  if (host === 'drive.google.com') {
    const gdriveFileMatch = parsedUrl.pathname.match(/^\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (gdriveFileMatch && gdriveFileMatch[1]) {
      return {
        type: fallbackType === 'video' ? 'video_embed' : 'pdf_embed',
        embedUrl: `https://drive.google.com/file/d/${gdriveFileMatch[1]}/preview`,
        originalUrl: cleanUrl,
        canEmbed: true,
        platform: 'google_drive',
      };
    }
    const idParam = parsedUrl.searchParams.get('id') || '';
    if ((parsedUrl.pathname === '/open' || parsedUrl.pathname === '/uc') && /^[a-zA-Z0-9_-]+$/.test(idParam)) {
      return {
        type: fallbackType === 'video' ? 'video_embed' : 'pdf_embed',
        embedUrl: `https://drive.google.com/file/d/${idParam}/preview`,
        originalUrl: cleanUrl,
        canEmbed: true,
        platform: 'google_drive',
      };
    }
  }

  // 7. YouTube URLs
  const ytMatch = cleanUrl.match(
    /(?:(?:www\.|m\.|music\.)?youtube\.com\/(?:watch\?(?:.*&)?v=|live\/|embed\/|shorts\/|v\/)|(?:www\.)?youtube-nocookie\.com\/embed\/|studio\.youtube\.com\/video\/|youtu\.be\/)([a-zA-Z0-9_-]{11})(?=[/?#&]|$)/i
  );
  if (ytMatch && ytMatch[1]) {
    const videoId = ytMatch[1];
    return {
      type: 'video_embed',
      embedUrl: `https://www.youtube.com/embed/${videoId}?autoplay=1&playsinline=1&rel=0`,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'youtube',
    };
  }
  const ytLiveChannelMatch = !/studio\.youtube\.com\/channel\//i.test(cleanUrl)
    ? cleanUrl.match(/(?:^|\/\/)(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/(?:channel\/(UC[a-zA-Z0-9_-]+)\/live(?=[/?#]|$)|embed\/live_stream\?(?:.*&)?channel=(UC[a-zA-Z0-9_-]+)(?=[&#]|$))/i)
    : null;
  if (ytLiveChannelMatch && (ytLiveChannelMatch[1] || ytLiveChannelMatch[2])) {
    const channelId = ytLiveChannelMatch[1] || ytLiveChannelMatch[2];
    return {
      type: 'video_embed',
      embedUrl: `https://www.youtube.com/embed/live_stream?channel=${channelId}&autoplay=1&playsinline=1&rel=0`,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'youtube',
    };
  }

  // 8. Vimeo URLs
  if (host === 'vimeo.com' || host === 'www.vimeo.com' || host === 'player.vimeo.com') {
    const vimeoMatch = cleanUrl.match(/(?:vimeo\.com\/)(?:channels\/(?:\w+\/)?|groups\/([^\/]*)\/videos\/|album\/(\d+)\/video\/|)(\d+)(?:$|\/|\?)/i);
    if (vimeoMatch && vimeoMatch[3]) {
      const vimeoId = vimeoMatch[3];
      return {
        type: 'video_embed',
        embedUrl: `https://player.vimeo.com/video/${vimeoId}?autoplay=1&api=1&title=0&byline=0`,
        originalUrl: cleanUrl,
        canEmbed: true,
        platform: 'vimeo',
      };
    }
  }

  // 9. Dropbox preview (strict hostname check)
  if (host === 'dropbox.com' || host.endsWith('.dropbox.com')) {
    const dropboxUrl = cleanUrl.replace(/[?&]dl=0/, '').replace(/[?&]raw=1/, '');
    const separator = dropboxUrl.includes('?') ? '&' : '?';
    return {
      type: 'pdf_embed',
      embedUrl: `${dropboxUrl}${separator}raw=1`,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'web',
    };
  }

  // 10. Direct Video extensions
  if (/\.(mp4|webm|ogg|m4v)(\?.*)?$/i.test(cleanUrl)) {
    return {
      type: 'video_direct',
      embedUrl: cleanUrl,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'direct_media',
    };
  }

  // 11. Direct Audio extensions
  if (/\.(mp3|wav|ogg|m4a|aac)(\?.*)?$/i.test(cleanUrl)) {
    return {
      type: 'audio',
      embedUrl: cleanUrl,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'direct_media',
    };
  }

  // 12. Direct PDF
  if (/\.pdf(\?.*)?$/i.test(cleanUrl)) {
    return {
      type: 'pdf_embed',
      embedUrl: cleanUrl,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'direct_media',
    };
  }

  // 13. Microsoft Office documents (Word, PowerPoint, Excel)
  if (/\.(docx?|pptx?|xlsx?)(\?.*)?$/i.test(cleanUrl)) {
    return {
      type: 'office_embed',
      embedUrl: `https://docs.google.com/viewer?url=${encodeURIComponent(cleanUrl)}&embedded=true`,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'web',
    };
  }

  // 14. Images
  if (/\.(jpe?g|png|gif|webp|svg)(\?.*)?$/i.test(cleanUrl)) {
    return {
      type: 'image',
      embedUrl: cleanUrl,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'direct_media',
    };
  }

  // 15. Fallbacks based on declared material type
  if (fallbackType === 'video') {
    return {
      type: 'video_embed',
      embedUrl: cleanUrl,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'web',
    };
  }

  if (fallbackType === 'audio') {
    return {
      type: 'audio',
      embedUrl: cleanUrl,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'web',
    };
  }

  if (fallbackType === 'pdf' || fallbackType === 'slides' || fallbackType === 'doc' || fallbackType === 'sheet' || fallbackType === 'document') {
    return {
      type: 'pdf_embed',
      embedUrl: `https://docs.google.com/viewer?url=${encodeURIComponent(cleanUrl)}&embedded=true`,
      originalUrl: cleanUrl,
      canEmbed: true,
      platform: 'web',
    };
  }

  return {
    type: 'iframe_web',
    embedUrl: cleanUrl,
    originalUrl: cleanUrl,
    canEmbed: true,
    platform: 'web',
  };
}

