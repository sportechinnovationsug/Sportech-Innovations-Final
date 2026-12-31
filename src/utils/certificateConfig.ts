import { Course, IssuedCertificate, ServiceId } from '../types';
import {
  BrandingConfig,
  DEFAULT_BRANDING,
  ServiceBranding,
  clampLogoOffset,
  clampLogoScale,
  getCustomBranding,
} from './branding';
import { getSiteOrigin } from './siteOrigin';

export interface AcademyCertificateTheme {
  serviceId: ServiceId;
  shortCode: string;
  academyDefaultName: string;
  facultyTitle: string;
  credentialClassification: string;
  awardHeading: string;
  accentHex: string;
  accentRgb: [number, number, number];
  accentDarkHex: string;
  accentDarkRgb: [number, number, number];
  goldHex: string;
  goldRgb: [number, number, number];
  tintBgHex: string;
  tintBgRgb: [number, number, number];
  credentialNote: string;
}

export const ACADEMY_CERTIFICATE_THEMES: Record<ServiceId, AcademyCertificateTheme> = {
  'code-academy': {
    serviceId: 'code-academy',
    shortCode: 'COD',
    academyDefaultName: 'Sportech Code Academy',
    facultyTitle: 'School of Sports Software Engineering & Telemetry Analytics',
    credentialClassification: 'Professional Technical Credential',
    awardHeading: 'Certificate of Achievement',
    accentHex: '#1D4ED8',
    accentRgb: [29, 78, 216],
    accentDarkHex: '#1E3A8A',
    accentDarkRgb: [30, 58, 138],
    goldHex: '#B4832C',
    goldRgb: [180, 131, 44],
    tintBgHex: '#EFF6FF',
    tintBgRgb: [239, 246, 255],
    credentialNote:
      'Internal technical & sports engineering completion credential conferred by Sportech Code Academy under Sportech Education.',
  },
  'athlete-education': {
    serviceId: 'athlete-education',
    shortCode: 'ATH',
    academyDefaultName: 'Sportech Athlete Academy',
    facultyTitle: 'School of Dual-Career Readiness & Athlete Leadership',
    credentialClassification: 'Dual-Career Achievement Credential',
    awardHeading: 'Certificate of Completion',
    accentHex: '#4338CA',
    accentRgb: [67, 56, 202],
    accentDarkHex: '#312E81',
    accentDarkRgb: [49, 46, 129],
    goldHex: '#B4832C',
    goldRgb: [180, 131, 44],
    tintBgHex: '#EEF2FF',
    tintBgRgb: [238, 242, 255],
    credentialNote:
      'Internal athlete dual-career readiness & leadership development certificate conferred by Sportech Athlete Academy under Sportech Education.',
  },
  'coach-education': {
    serviceId: 'coach-education',
    shortCode: 'CCH',
    academyDefaultName: 'Sportech Coaches Academy',
    facultyTitle: 'School of Scientific Coaching Pedagogy & Methodology',
    credentialClassification: 'Continuing Professional Development (CPD)',
    awardHeading: 'Certificate of Completion',
    accentHex: '#0369A1',
    accentRgb: [3, 105, 161],
    accentDarkHex: '#0C4A6E',
    accentDarkRgb: [12, 74, 110],
    goldHex: '#B4832C',
    goldRgb: [180, 131, 44],
    tintBgHex: '#F0F9FF',
    tintBgRgb: [240, 249, 255],
    credentialNote:
      'Internal CPD coaching methodology & scientific pedagogy certificate conferred under Sportech Education. Distinct from official national federation licences.',
  },
  'referees-academy': {
    serviceId: 'referees-academy',
    shortCode: 'REF',
    academyDefaultName: 'Sportech Referees Academy',
    facultyTitle: 'School of Match Officiating, Laws of the Game & VAR Protocol',
    credentialClassification: 'Officiating & Match Protocol Credential',
    awardHeading: 'Certificate of Completion',
    accentHex: '#1E40AF',
    accentRgb: [30, 64, 175],
    accentDarkHex: '#0F172A',
    accentDarkRgb: [15, 23, 42],
    goldHex: '#B4832C',
    goldRgb: [180, 131, 44],
    tintBgHex: '#EFF6FF',
    tintBgRgb: [239, 246, 255],
    credentialNote:
      'Internal match officiating methodology & laws of the game completion credential conferred by Sportech Referees Academy under Sportech Education.',
  },
};

export interface ResolvedCertificateBranding {
  global: ServiceBranding;
  academy: ServiceBranding;
  theme: AcademyCertificateTheme;
  globalDisplayName: string;
  academyDisplayName: string;
}

export function resolveCertificateBranding(
  serviceId: ServiceId,
  brandingOverride?: BrandingConfig
): ResolvedCertificateBranding {
  const config = brandingOverride || getCustomBranding();
  const theme = ACADEMY_CERTIFICATE_THEMES[serviceId] || ACADEMY_CERTIFICATE_THEMES['coach-education'];

  const globalRaw = config.global || DEFAULT_BRANDING.global;
  const academyRaw = config[serviceId] || DEFAULT_BRANDING[serviceId] || DEFAULT_BRANDING.global;

  const global: ServiceBranding = {
    logoUrl: globalRaw.logoUrl || DEFAULT_BRANDING.global.logoUrl,
    mainTitle: globalRaw.mainTitle || 'SPORTECH',
    serviceText: globalRaw.serviceText || 'EDUCATION',
    slogan: globalRaw.slogan || DEFAULT_BRANDING.global.slogan,
    objectFit: globalRaw.objectFit || 'contain',
    logoScale: clampLogoScale(globalRaw.logoScale, 1),
    offsetX: clampLogoOffset(globalRaw.offsetX, 0),
    offsetY: clampLogoOffset(globalRaw.offsetY, 0),
  };

  const academy: ServiceBranding = {
    logoUrl: academyRaw.logoUrl || DEFAULT_BRANDING[serviceId]?.logoUrl || global.logoUrl,
    mainTitle: academyRaw.mainTitle || 'SPORTECH',
    serviceText:
      academyRaw.serviceText ||
      DEFAULT_BRANDING[serviceId]?.serviceText ||
      theme.academyDefaultName.toUpperCase(),
    slogan: academyRaw.slogan || DEFAULT_BRANDING[serviceId]?.slogan || global.slogan,
    objectFit: academyRaw.objectFit || 'contain',
    logoScale: clampLogoScale(academyRaw.logoScale, 1),
    offsetX: clampLogoOffset(academyRaw.offsetX, 0),
    offsetY: clampLogoOffset(academyRaw.offsetY, 0),
  };

  const globalDisplayName = `${global.mainTitle} ${global.serviceText}`.replace(/\s+/g, ' ').trim();
  const academyDisplayName = `${academy.mainTitle} ${academy.serviceText}`.replace(/\s+/g, ' ').trim();

  return {
    global,
    academy,
    theme,
    globalDisplayName,
    academyDisplayName,
  };
}

/** The words on a certificate. That of one module says so clearly, so that nobody takes it for the whole course. */
export function certificateWords(
  theme: AcademyCertificateTheme,
  courseTitle: string,
  module?: Pick<IssuedCertificate, 'moduleTitle' | 'moduleCode' | 'moduleTerm'> | null
): { heading: string; statement: string; title: string; partOf: string } {
  return module?.moduleTitle
    ? {
        heading: 'Certificate of Module Completion',
        statement: 'has completed all the notes, practical work and assessments of the module',
        title: module.moduleTitle,
        partOf: [[module.moduleCode, module.moduleTerm].filter(Boolean).join(', '), `One module of the course: ${courseTitle}`].filter(Boolean).join('\n'),
      }
    : { heading: theme.awardHeading, statement: 'has completed all the modules, practical work and assessments of the course', title: courseTitle, partOf: '' };
}

function fnv1a32(input: string, seedOffset = 0x811c9dc5): number {
  let hash = seedOffset >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Generates a deterministic, canonical, collision-resistant Verification ID
 * strictly mapped 1-to-1 to (serviceId, userId, courseId) so duplicate records
 * cannot exist in Firestore for the same learner + course completion.
 * Matches Firestore safe ID regex: ^[a-zA-Z0-9_-]+$
 */
export function buildCertificateVerificationId(
  serviceId: ServiceId,
  userId: string,
  courseId: string
): string {
  const shortCode = ACADEMY_CERTIFICATE_THEMES[serviceId]?.shortCode || 'EDU';
  const cleanUid = (userId || 'SCHOLAR').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const cleanCourse = (courseId || 'COURSE').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

  const uidPart = cleanUid.slice(0, 4).padEnd(4, 'X');
  const coursePart = cleanCourse.slice(0, 4).padEnd(4, '0');

  const canonicalSeed = `${serviceId}::${userId || 'SCHOLAR'}::${courseId || 'COURSE'}`;
  const digestA = fnv1a32(canonicalSeed, 0x811c9dc5).toString(36).toUpperCase().padStart(6, '0').slice(0, 4);
  const digestB = fnv1a32(`SPT-SEAL::${canonicalSeed}`, 0x9e3779b9).toString(36).toUpperCase().padStart(6, '0').slice(0, 4);

  return `SPT-${shortCode}-${uidPart}${coursePart}-${digestA}${digestB}`;
}

/**
 * Accepts either a raw Certificate ID or a scanned verification URL (?verify=...)
 * and returns the normalized uppercase Certificate ID.
 */
export function normalizeCertificateId(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';

  // Handle full QR URLs pasted into the manual verifier input
  if (trimmed.includes('verify=')) {
    try {
      const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://verify.local/${trimmed}`);
      const qVal = parsed.searchParams.get('verify');
      if (qVal) {
        return qVal.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      }
    } catch {
      const match = trimmed.match(/verify=([a-zA-Z0-9_-]+)/i);
      if (match?.[1]) {
        return match[1].toUpperCase();
      }
    }
  }

  return trimmed.toUpperCase().replace(/\s+/g, '');
}

export function isValidCertificateIdFormat(certId: string): boolean {
  const clean = normalizeCertificateId(certId);
  return /^SPT-(COD|ATH|CCH|REF|EDU)-[A-Z0-9]{6,12}-[A-Z0-9]{4,12}$/.test(clean) && clean.length <= 64;
}

export function buildCertificateVerifyUrl(verificationId: string): string {
  const cleanId = normalizeCertificateId(verificationId);
  const origin = getSiteOrigin();
  return `${origin}/?verify=${encodeURIComponent(cleanId)}`;
}

/**
 * Deterministic integrity fingerprint stored with the certificate record so any
 * tampering with recipientName, courseId, userId, or issuedAt is immediately flagged.
 */
export function computeCertificateSecurityFingerprint(input: {
  verificationId: string;
  userId: string;
  courseId: string;
  serviceId: ServiceId;
  recipientName: string;
  issuedAt: string;
}): string {
  const canonical = [
    normalizeCertificateId(input.verificationId),
    (input.userId || '').trim(),
    (input.courseId || '').trim(),
    (input.serviceId || '').trim(),
    (input.recipientName || '').trim().toUpperCase(),
    (input.issuedAt || '').trim(),
  ].join('|');

  const p1 = fnv1a32(canonical, 0x811c9dc5).toString(16).toUpperCase().padStart(8, '0');
  const p2 = fnv1a32(`SIG2::${canonical}`, 0x050c5d1f).toString(16).toUpperCase().padStart(8, '0');
  return `${p1}-${p2}`;
}


/** A course that has nothing to do with a sport, such as Mathematics. */
export const NO_SPORT_ID = 'no-sport';

export function formatSportDisciplineLabel(sportId?: string): string | null {
  if (!sportId || !sportId.trim() || sportId === NO_SPORT_ID) return null;
  return sportId
    .trim()
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

export const SAMPLE_CERTIFICATE_COURSES: Record<ServiceId, Course> = {
  'code-academy': {
    id: 'sample-code-telemetry-101',
    title: 'Sports Performance Telemetry & TypeScript Analytics Engineering',
    slug: 'sports-performance-telemetry-analytics',
    serviceId: 'code-academy',
    category: 'Sports Software Engineering',
    subcategory: 'Telemetry & Match Data Systems',
    year: 'Year 1',
    semester: 'Semester 1',
    description: 'Full-stack engineering of athlete telemetry dashboards and real-time analytics pipelines.',
    learningObjectives: ['Build real-time sports analytics interfaces', 'Model athlete workload telemetry'],
    level: 'Intermediate',
    duration: '8 Weeks',
    prerequisites: 'Foundational Programming',
    deliveryMode: 'Hybrid Studio & Online',
    thumbnail: '',
    publicationStatus: 'published',
    instructorName: 'Academy Lead Instructor',
    instructorRole: 'Lead Sports Software Architect',
  },
  'athlete-education': {
    id: 'sample-athlete-dualcareer-101',
    title: 'Dual-Career Excellence, Financial Literacy & Post-Sport Transition',
    slug: 'dual-career-excellence-transition',
    serviceId: 'athlete-education',
    category: 'Athlete Transition & Leadership',
    subcategory: 'Career & Financial Stewardship',
    year: 'Year 1',
    semester: 'Semester 1',
    description: 'Preparing high-performance athletes for sustainable careers beyond active competition.',
    learningObjectives: ['Develop a dual-career roadmap', 'Apply athlete contract and wealth principles'],
    level: 'All Levels',
    duration: '6 Weeks',
    prerequisites: 'Active or Retired Athlete Pathway',
    deliveryMode: 'Online Seminar & Mentorship',
    thumbnail: '',
    publicationStatus: 'published',
    instructorName: 'Academy Program Director',
    instructorRole: 'Director of Athlete Welfare',
  },
  'coach-education': {
    id: 'sample-coach-periodisation-101',
    title: 'Scientific Tactical Periodisation & Youth Player Development',
    slug: 'scientific-tactical-periodisation',
    serviceId: 'coach-education',
    sportId: 'football',
    category: 'Coaching Methodology',
    subcategory: 'Tactical & Physical Periodisation',
    year: 'Year 1',
    semester: 'Semester 2',
    description: 'Evidence-based training microcycle design for regional academy coaches.',
    learningObjectives: ['Design weekly tactical microcycles', 'Integrate sports science load tracking'],
    level: 'Intermediate',
    duration: '10 Weeks',
    prerequisites: 'Foundational Coaching Experience',
    deliveryMode: 'Field Practicum & Digital Lab',
    thumbnail: '',
    publicationStatus: 'published',
    instructorName: 'Head of Coaching Pedagogy',
    instructorRole: 'Sportech Coaches Academy',
  },
  'referees-academy': {
    id: 'sample-referee-ifab-var-101',
    title: 'Match Control, IFAB Laws Interpretation & Video Review Protocol',
    slug: 'match-control-ifab-var-protocol',
    serviceId: 'referees-academy',
    sportId: 'football',
    category: 'Match Officiating',
    subcategory: 'Laws of the Game & VAR Decision Mechanics',
    year: 'Year 1',
    semester: 'Semester 1',
    description: 'Precision positioning, critical incident analysis, and high-pressure match governance.',
    learningObjectives: ['Apply IFAB incident frameworks accurately', 'Execute clear VAR communication protocol'],
    level: 'Advanced',
    duration: '8 Weeks',
    prerequisites: 'Active Match Official Pathway',
    deliveryMode: 'Video Incident Lab & Field Assessment',
    thumbnail: '',
    publicationStatus: 'published',
    instructorName: 'Chief Officiating Instructor',
    instructorRole: 'Sportech Referees Academy',
  },
};
