import { IssuedTranscript, ServiceId } from '../types';
import {
  formatEpisodeNumberTag,
  getPodcastCategoryLabel,
  inferTalkCategory,
  inferTalkFormat,
  inferTalkLanguage,
  inferTalkMediaKind,
  inferTalkSportTopic,
} from './talkHelpers';
import { buildCertificateVerifyUrl } from './certificateConfig';
import { buildTranscriptVerifyUrl } from './transcriptConfig';
import { getSiteHostLabel, getSiteOrigin } from './siteOrigin';

export type ShareContentKind =
  | 'podcast_episode'
  | 'podcast_clip'
  | 'podcast_portal'
  | 'course'
  | 'academy'
  | 'certificate'
  | 'transcript'
  | 'innovations'
  | 'fitness';

export type ShareBrandSection =
  | 'sportech-innovations'
  | 'sportech-education'
  | 'sportech-podcast'
  | 'sportech-fitness';

export interface ShareHookVariant {
  id: string;
  label: string;
  caption: string;
}

export interface SharePayload {
  kind: ShareContentKind;
  brandSection?: ShareBrandSection;
  serviceId?: ServiceId;
  title: string;
  subtitle?: string;
  description?: string;
  metaLine?: string;
  ctaLabel?: string;
  url: string;
  imageUrl?: string;
  badgeText?: string;
  hashtags?: string[];
  defaultCaption: string;
  hookVariants?: ShareHookVariant[];
}

export interface ShareBrandTheme {
  section: ShareBrandSection;
  brandName: string;
  shortLabel: string;
  displayUrlLabel: string;
  accentHex: string;
  secondaryHex: string;
  surfaceClass: string;
  accentTextClass: string;
  ctaClass: string;
  headerBgClass: string;
  cardDarkBg: string;
}

export function getAcademyDisplayName(serviceId?: ServiceId): string {
  switch (serviceId) {
    case 'code-academy':
      return 'Sportech Code Academy';
    case 'athlete-education':
      return 'Sportech Athlete Academy';
    case 'coach-education':
      return 'Sportech Coaches Academy';
    case 'referees-academy':
      return 'Sportech Referees Academy';
    default:
      return 'Sportech Education';
  }
}

export function inferBrandSection(payload: SharePayload): ShareBrandSection {
  if (payload.brandSection) return payload.brandSection;
  if (
    payload.kind === 'podcast_episode' ||
    payload.kind === 'podcast_clip' ||
    payload.kind === 'podcast_portal'
  ) {
    return 'sportech-podcast';
  }
  if (payload.kind === 'innovations') {
    return 'sportech-innovations';
  }
  return 'sportech-education';
}

export function getShareBrandTheme(payload: SharePayload): ShareBrandTheme {
  const section = inferBrandSection(payload);

  if (payload.kind === 'certificate' || payload.kind === 'transcript') {
    return {
      section: 'sportech-education',
      brandName:
        payload.serviceId
          ? getAcademyDisplayName(payload.serviceId)
          : 'Sportech Education Registry',
      shortLabel:
        payload.kind === 'transcript' ? 'Official Transcript' : 'Verified Credential',
      displayUrlLabel: getSiteHostLabel(),
      accentHex: '#059669',
      secondaryHex: '#0F172A',
      surfaceClass: 'bg-slate-950 text-white',
      accentTextClass: 'text-emerald-300',
      ctaClass: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
      headerBgClass: 'bg-slate-950',
      cardDarkBg: '#06151B',
    };
  }

  if (section === 'sportech-podcast') {
    return {
      section: 'sportech-podcast',
      brandName: 'Sportech Podcast',
      shortLabel: 'Studio Broadcast',
      displayUrlLabel: getSiteHostLabel(),
      accentHex: '#6366F1',
      secondaryHex: '#090D16',
      surfaceClass: 'bg-[#090D16] text-white',
      accentTextClass: 'text-indigo-300',
      ctaClass: 'bg-indigo-500 hover:bg-indigo-400 text-white',
      headerBgClass: 'bg-[#090D16]',
      cardDarkBg: '#090D16',
    };
  }

  if (section === 'sportech-innovations') {
    return {
      section: 'sportech-innovations',
      brandName: 'Sportech Innovations',
      shortLabel: 'Parent Portal',
      displayUrlLabel: getSiteHostLabel(),
      accentHex: '#E11D48',
      secondaryHex: '#0B0F1A',
      surfaceClass: 'bg-[#0B0F1A] text-white',
      accentTextClass: 'text-rose-300',
      ctaClass: 'bg-rose-600 hover:bg-rose-500 text-white',
      headerBgClass: 'bg-[#0B0F1A]',
      cardDarkBg: '#0B0F1A',
    };
  }

  if (section === 'sportech-fitness') {
    return {
      section: 'sportech-fitness',
      brandName: 'Sportech Fitness',
      shortLabel: 'Training',
      displayUrlLabel: getSiteHostLabel(),
      accentHex: '#245BFF',
      secondaryHex: '#0B0B0C',
      surfaceClass: 'bg-[#0B0B0C] text-white',
      accentTextClass: 'text-blue-300',
      ctaClass: 'bg-[#245BFF] hover:bg-blue-500 text-white',
      headerBgClass: 'bg-[#0B0B0C]',
      cardDarkBg: '#0B0B0C',
    };
  }

  // Sportech Education — academy-tuned accent
  const academyAccent =
    payload.serviceId === 'athlete-education'
      ? { hex: '#4F46E5', cta: 'bg-indigo-600 hover:bg-indigo-500 text-white', text: 'text-indigo-300' }
      : payload.serviceId === 'coach-education'
      ? { hex: '#0D9488', cta: 'bg-teal-600 hover:bg-teal-500 text-white', text: 'text-teal-300' }
      : payload.serviceId === 'referees-academy'
      ? { hex: '#D97706', cta: 'bg-amber-500 hover:bg-amber-400 text-slate-950', text: 'text-amber-300' }
      : { hex: '#245BFF', cta: 'bg-[#245BFF] hover:bg-blue-500 text-white', text: 'text-blue-300' };

  return {
    section: 'sportech-education',
    brandName: getAcademyDisplayName(payload.serviceId),
    shortLabel: 'Sportech Academy',
    displayUrlLabel: getSiteHostLabel(),
    accentHex: academyAccent.hex,
    secondaryHex: '#0F172A',
    surfaceClass: 'bg-slate-950 text-white',
    accentTextClass: academyAccent.text,
    ctaClass: academyAccent.cta,
    headerBgClass: 'bg-slate-950',
    cardDarkBg: '#0B1224',
  };
}

function getOrigin(): string {
  return getSiteOrigin();
}

export function buildPodcastPortalShareUrl(talkId?: string, showcaseId?: string): string {
  const base = `${getOrigin()}/?section=sportech-podcast`;
  if (talkId) return `${base}&talk=${encodeURIComponent(talkId)}`;
  if (showcaseId) return `${base}&showcase=${encodeURIComponent(showcaseId)}`;
  return base;
}

export function buildCourseShareUrl(courseId: string, serviceId?: ServiceId): string {
  const params = new URLSearchParams({ section: 'sportech-education', course: courseId });
  if (serviceId) params.set('service', serviceId);
  return `${getOrigin()}/?${params.toString()}`;
}

export function buildInnovationsShareUrl(divisionSlug?: string, storySlug?: string): string {
  const params = new URLSearchParams({ section: 'sportech-innovations' });
  if (divisionSlug) params.set('division', divisionSlug);
  if (storySlug) params.set('story', storySlug);
  return `${getOrigin()}/?${params.toString()}`;
}

/** Sportech Fitness (piece F17b): the whole service, or one programme. */
export function buildFitnessSharePayload(programme?: { id: string; name: string; summary: string; imageUrl?: string; facts: string }): SharePayload {
  const url = `${getOrigin()}/?section=sportech-fitness${programme ? `&programme=${encodeURIComponent(programme.id)}` : ''}`;
  const caption = programme
    ? `Train with me: "${programme.name}" on Sportech Fitness.`
    : 'Training programmes with videos, and fitness tests, on Sportech Fitness.';
  return {
    kind: 'fitness',
    brandSection: 'sportech-fitness',
    title: programme?.name || 'Sportech Fitness',
    subtitle: programme?.facts || 'Training programmes and fitness tests',
    metaLine: programme?.facts,
    description: programme?.summary || 'Programmes checked by trainers, for everyday people, athletes and teams.',
    ctaLabel: programme ? 'See the programme' : 'Open Sportech Fitness',
    url,
    imageUrl: programme?.imageUrl,
    badgeText: 'Sportech Fitness',
    hashtags: ['SportechFitness', 'Uganda'],
    defaultCaption: caption,
  };
}

export function buildCourseSharePayload(opts: {
  id: string;
  serviceId?: ServiceId;
  title: string;
  category: string;
  level?: string;
  duration?: string;
  description?: string;
  imageUrl?: string;
}): SharePayload {
  const academyName = getAcademyDisplayName(opts.serviceId);
  const url = buildCourseShareUrl(opts.id, opts.serviceId);
  const metaLine = [opts.category, opts.level, opts.duration].filter(Boolean).join(' · ');

  return {
    kind: 'course',
    brandSection: 'sportech-education',
    serviceId: opts.serviceId,
    title: opts.title,
    subtitle: `${academyName} · ${metaLine}`,
    metaLine,
    description: opts.description,
    ctaLabel: 'Explore Course & Syllabus',
    url,
    imageUrl: opts.imageUrl,
    badgeText: academyName,
    hashtags: ['SportechEducation', 'SportsTech', 'LearnWithSportech'],
    defaultCaption: `Level up with "${opts.title}" inside ${academyName}. Full syllabus, hands-on modules & verifiable credential inside:`,
    hookVariants: [
      {
        id: 'curiosity',
        label: 'Curiosity Hook',
        caption: `Level up with "${opts.title}" inside ${academyName}. Full syllabus, hands-on modules & verifiable credential inside:`,
      },
      {
        id: 'outcome',
        label: 'Career Focus',
        caption: `Building real skills in ${opts.category}? "${opts.title}" (${opts.duration || 'Self-paced'}) is open now on ${academyName}:`,
      },
      {
        id: 'invite',
        label: 'Direct Invite',
        caption: `Join me on ${academyName} for "${opts.title}" — check out the course units and enrol directly:`,
      },
    ],
  };
}

export function buildInnovationsSharePayload(opts: {
  divisionLabel?: string;
  divisionSlug?: string;
  storySlug?: string;
  eyebrow?: string;
  headline?: string;
  summary?: string;
  imageUrl?: string;
}): SharePayload {
  const url = buildInnovationsShareUrl(opts.divisionSlug, opts.storySlug);
  const hasDiv = Boolean(opts.divisionLabel);
  const title = opts.storySlug && opts.headline
    ? `${opts.headline} — Sportech Newsroom`
    : hasDiv
    ? `${opts.divisionLabel} — Sportech Innovations`
    : 'Sportech Innovations · Sports Tech, Education & Podcast';
  const desc = opts.summary || opts.headline || 'Uniting sports technology, academy training, and studio broadcasting.';

  return {
    kind: 'innovations',
    brandSection: 'sportech-innovations',
    title,
    subtitle: hasDiv ? opts.eyebrow || 'Sportech Innovations Division' : 'Official Sportech Ecosystem',
    metaLine: hasDiv ? 'Official Division · Sportech Innovations' : 'Technology · Education · Podcast',
    description: desc,
    ctaLabel: hasDiv ? `Open ${opts.divisionLabel}` : 'Explore Sportech Ecosystem',
    url,
    imageUrl: opts.imageUrl,
    badgeText: hasDiv ? opts.divisionLabel : 'Sportech Innovations',
    hashtags: ['SportechInnovations', 'SportsTech', 'SportechEducation'],
    defaultCaption: hasDiv
      ? `Inside ${opts.divisionLabel} at Sportech Innovations — see how we are shaping sports tech, education & media:`
      : 'See what Sportech Innovations is building across Sports Technology, Sportech Academies & Sportech Podcast:',
    hookVariants: [
      {
        id: 'curiosity',
        label: 'Ecosystem Hook',
        caption: hasDiv
          ? `Inside ${opts.divisionLabel} at Sportech Innovations — see how we are shaping sports tech, education & media:`
          : 'See what Sportech Innovations is building across Sports Technology, Sportech Academies & Sportech Podcast:',
      },
      {
        id: 'impact',
        label: 'Impact Story',
        caption: `From grassroots athletes to sports engineers and broadcasters — explore ${hasDiv ? opts.divisionLabel : 'Sportech Innovations'} here:`,
      },
      {
        id: 'invite',
        label: 'Quick Link',
        caption: `Tap to visit ${hasDiv ? `${opts.divisionLabel} at ` : ''}Sportech Innovations:`,
      },
    ],
  };
}

export function buildCertificateSharePayload(opts: {
  verificationId: string;
  courseTitle: string;
  recipientName: string;
  academyName: string;
  serviceId?: ServiceId;
}): SharePayload {
  const url = buildCertificateVerifyUrl(opts.verificationId);
  return {
    kind: 'certificate',
    brandSection: 'sportech-education',
    serviceId: opts.serviceId,
    title: `${opts.recipientName} — ${opts.courseTitle}`,
    subtitle: `${opts.academyName} · ID ${opts.verificationId}`,
    metaLine: `Verified Credential · ${opts.verificationId}`,
    description: `Official academic credential issued by ${opts.academyName} and verifiable via QR & registry lookup.`,
    ctaLabel: 'Verify Official Certificate',
    url,
    badgeText: 'Verified Credential',
    hashtags: ['SportechEducation', 'SportsTech', 'VerifiedCredential'],
    defaultCaption: `Proud to share my verified ${opts.courseTitle} certificate from ${opts.academyName}! Tap to verify authenticity on the official registry:`,
    hookVariants: [
      {
        id: 'curiosity',
        label: 'Milestone',
        caption: `Proud to share my verified ${opts.courseTitle} certificate from ${opts.academyName}! Tap to verify authenticity on the official registry:`,
      },
      {
        id: 'verified',
        label: 'Recruiter Ready',
        caption: `Official Sportech Education Credential (${opts.verificationId}) for ${opts.courseTitle}. Instant QR & registry verification:`,
      },
      {
        id: 'invite',
        label: 'Short Note',
        caption: `Completed ${opts.courseTitle} with ${opts.academyName}. Verify my certificate here:`,
      },
    ],
  };
}

export function buildTranscriptSharePayload(transcript: IssuedTranscript): SharePayload {
  const url = buildTranscriptVerifyUrl(transcript.verificationId);
  const typeLabel =
    transcript.transcriptType === 'full'
      ? 'Full Academic Transcript'
      : 'Partial Academic Transcript';
  const cgpaText =
    transcript.cgpa !== undefined
      ? `CGPA ${transcript.cgpa.toFixed(2)} / 4.00`
      : `${transcript.completedUnitsTotal}/${transcript.totalUnitsAcrossScope} Units Completed`;

  return {
    kind: 'transcript',
    brandSection: 'sportech-education',
    title: `${transcript.studentName} — Official ${typeLabel}`,
    subtitle: `${cgpaText} · ID ${transcript.verificationId}`,
    metaLine: `${typeLabel} · ${cgpaText}`,
    description: `${transcript.scopeLabel} · Tap to inspect verified unit grades, GPA & official registry status.`,
    ctaLabel: 'Verify Official Transcript',
    url,
    badgeText: typeLabel,
    hashtags: ['SportechEducation', 'AcademicTranscript', 'VerifiedGPA'],
    defaultCaption: `Sharing my official ${typeLabel} from Sportech Education (${cgpaText}). Click to verify course unit grades & authenticity:`,
    hookVariants: [
      {
        id: 'curiosity',
        label: 'Academic Record',
        caption: `Sharing my official ${typeLabel} from Sportech Education (${cgpaText}). Click to verify course unit grades & authenticity:`,
      },
      {
        id: 'admissions',
        label: 'Admissions / Employer',
        caption: `Verified ${typeLabel} (${transcript.verificationId}) · ${cgpaText}. Inspect authentic unit-by-unit grades on the Sportech Registry:`,
      },
      {
        id: 'short',
        label: 'Direct Verify',
        caption: `Verify my Sportech Education ${typeLabel} (${cgpaText}) here:`,
      },
    ],
  };
}

export function buildPodcastEpisodeSharePayload(talk: {
  id: string;
  title: string;
  speakerName: string;
  speakerRole?: string;
  topicTheme?: string;
  description?: string;
  thumbnailUrl?: string;
  mediaKind?: string;
  podcastFormat?: string;
  seasonNumber?: number;
  episodeNumber?: number;
  language?: string;
  podcastCategory?: string;
  sportTopic?: string;
  domain?: string;
}): SharePayload {
  const mediaKind = inferTalkMediaKind(talk as never);
  const fmt = inferTalkFormat(talk as never);
  const epTag = formatEpisodeNumberTag(talk as never);
  const lang = inferTalkLanguage(talk as never);
  const category = inferTalkCategory(talk as never);
  const categoryShort = getPodcastCategoryLabel(category, true);
  const sportTopic = inferTalkSportTopic(talk as never);
  const kindLabel =
    mediaKind === 'audio'
      ? 'Audio Podcast'
      : fmt === 'short'
      ? 'Video Short'
      : fmt === 'reel'
      ? 'Creator Reel'
      : 'Video Podcast';
  const metaLine = [epTag, lang, categoryShort, sportTopic, kindLabel, talk.speakerName]
    .filter(Boolean)
    .join(' · ');

  return {
    kind: 'podcast_episode',
    brandSection: 'sportech-podcast',
    title: talk.title,
    subtitle: [epTag, lang, categoryShort, sportTopic, `${talk.speakerName}${talk.speakerRole ? ` · ${talk.speakerRole}` : ''}`]
      .filter(Boolean)
      .join(' · '),
    metaLine,
    description: talk.description || talk.topicTheme || 'Streaming inside Sportech Podcast Studio.',
    ctaLabel: mediaKind === 'audio' ? 'Listen to Episode' : 'Watch Episode Now',
    url: buildPodcastPortalShareUrl(talk.id),
    imageUrl: talk.thumbnailUrl,
    badgeText: `Sportech Podcast · ${lang} · ${categoryShort}`,
    hashtags: ['SportechPodcast', 'SportsTech', 'CreatorEconomy', 'Coaching'],
    defaultCaption: `Don't miss "${talk.title}" (${lang}${sportTopic ? ` · ${sportTopic}` : ''}) with ${talk.speakerName} on Sportech Podcast. Tap to ${
      mediaKind === 'audio' ? 'listen' : 'watch'
    } now:`,
    hookVariants: [
      {
        id: 'curiosity',
        label: 'Curiosity Hook',
        caption: `Don't miss "${talk.title}" with ${talk.speakerName} on Sportech Podcast. Tap to ${
          mediaKind === 'audio' ? 'listen' : 'watch'
        } now:`,
      },
      {
        id: 'takeaway',
        label: 'Key Insight',
        caption: `New ${kindLabel} drop: "${talk.title}" featuring ${talk.speakerName}${
          talk.topicTheme ? ` — ${talk.topicTheme}` : ''
        }. Stream the full conversation here:`,
      },
      {
        id: 'invite',
        label: 'Quick Drop',
        caption: `Now streaming on Sportech Podcast — "${talk.title}" (${talk.speakerName}). Click to open:`,
      },
    ],
  };
}

export function buildPodcastClipSharePayload(opts: {
  id?: string;
  title: string;
  kindLabel: string;
  speakerName?: string;
  domainLabel?: string;
  description?: string;
  imageUrl?: string;
  url: string;
}): SharePayload {
  const metaLine = [opts.kindLabel, opts.speakerName, opts.domainLabel].filter(Boolean).join(' · ');
  return {
    kind: 'podcast_clip',
    brandSection: 'sportech-podcast',
    title: opts.title,
    subtitle: metaLine,
    metaLine,
    description: opts.description || 'Featured highlight inside Sportech Podcast.',
    ctaLabel: `Open ${opts.kindLabel}`,
    url: opts.url,
    imageUrl: opts.imageUrl,
    badgeText: `Sportech Podcast · ${opts.kindLabel}`,
    hashtags: ['SportechPodcast', 'SportsTech', 'CreatorEconomy'],
    defaultCaption: `Wait till you see this ${opts.kindLabel.toLowerCase()} — "${opts.title}" on Sportech Podcast. Watch it right here:`,
    hookVariants: [
      {
        id: 'curiosity',
        label: 'Curiosity Hook',
        caption: `Wait till you see this ${opts.kindLabel.toLowerCase()} — "${opts.title}" on Sportech Podcast. Watch it right here:`,
      },
      {
        id: 'takeaway',
        label: 'Highlight Drop',
        caption: `Featured ${opts.kindLabel}${
          opts.speakerName ? ` by ${opts.speakerName}` : ''
        }: "${opts.title}". Tap to stream on Sportech Podcast:`,
      },
      {
        id: 'invite',
        label: 'Quick Share',
        caption: `Streaming on Sportech Podcast — "${opts.title}":`,
      },
    ],
  };
}

export function buildPodcastPortalSharePayload(opts: {
  subtitle?: string;
  imageUrl?: string;
}): SharePayload {
  const url = buildPodcastPortalShareUrl();
  return {
    kind: 'podcast_portal',
    brandSection: 'sportech-podcast',
    title: 'Sportech Podcast — Video, Shorts, Reels & Audio Studio',
    subtitle: 'Conversations with Hosts, Athletes, Coaches & Sports Tech Leaders',
    metaLine: 'Video Podcasts · 9:16 Reels · Studio Audio',
    description:
      opts.subtitle ||
      'Stream live YouTube studio stages, 9:16 creator shorts, and audio episodes inside Sportech Podcast.',
    ctaLabel: 'Enter Sportech Podcast',
    url,
    imageUrl: opts.imageUrl,
    badgeText: 'Sportech Podcast',
    hashtags: ['SportechPodcast', 'SportsTech', 'CreatorEconomy'],
    defaultCaption:
      'Step inside Sportech Podcast — live studio conversations, 9:16 creator reels, and on-demand audio episodes. Start streaming:',
    hookVariants: [
      {
        id: 'curiosity',
        label: 'Studio Hook',
        caption:
          'Step inside Sportech Podcast — live studio conversations, 9:16 creator reels, and on-demand audio episodes. Start streaming:',
      },
      {
        id: 'formats',
        label: 'Multi-Format',
        caption:
          'Whether you prefer full video broadcasts, quick 9:16 reels, or studio audio on the move — stream Sportech Podcast here:',
      },
      {
        id: 'invite',
        label: 'Direct Invite',
        caption: 'Join me on Sportech Podcast for new video and audio episodes:',
      },
    ],
  };
}

export interface SocialShareChannel {
  id: 'whatsapp' | 'x' | 'linkedin' | 'telegram' | 'facebook' | 'email';
  label: string;
  href: string;
}

export function buildSocialShareChannels(payload: SharePayload, customMessage?: string): SocialShareChannel[] {
  const text = (customMessage || payload.defaultCaption).trim();
  const hashTail = payload.hashtags?.length
    ? `\n${payload.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ')}`
    : '';
  const combinedText = `${text}${hashTail}`.trim();
  const encodedUrl = encodeURIComponent(payload.url);
  const encodedCombined = encodeURIComponent(`${text}\n${payload.url}${hashTail ? `\n\n${payload.hashtags?.map((h) => `#${h.replace(/^#/, '')}`).join(' ')}` : ''}`);
  const encodedTextOnly = encodeURIComponent(combinedText);
  const encodedTitle = encodeURIComponent(payload.title);

  return [
    {
      id: 'whatsapp',
      label: 'WhatsApp',
      href: `https://wa.me/?text=${encodedCombined}`,
    },
    {
      id: 'x',
      label: 'X / Twitter',
      href: `https://twitter.com/intent/tweet?text=${encodedTextOnly}&url=${encodedUrl}`,
    },
    {
      id: 'linkedin',
      label: 'LinkedIn',
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
    },
    {
      id: 'telegram',
      label: 'Telegram',
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedTextOnly}`,
    },
    {
      id: 'facebook',
      label: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`,
    },
    {
      id: 'email',
      label: 'Email',
      href: `mailto:?subject=${encodedTitle}&body=${encodedCombined}`,
    },
  ];
}
