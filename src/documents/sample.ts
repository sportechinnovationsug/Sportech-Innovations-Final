import type { IssuedCertificate, ServiceId } from '../types';
import { ACADEMY_CERTIFICATE_THEMES, SAMPLE_CERTIFICATE_COURSES } from '../utils/certificateConfig';

/** Only to see how a certificate looks. It is in no register. */
export function sampleCertificate(serviceId: ServiceId): IssuedCertificate {
  const course = SAMPLE_CERTIFICATE_COURSES[serviceId];
  const number = `SPT-${ACADEMY_CERTIFICATE_THEMES[serviceId].shortCode}-SAMPLE00-000000000000`;
  return {
    id: number, verificationId: number, userId: 'sample', recipientName: 'Name of the Learner', courseId: course.id, courseTitle: course.title, serviceId,
    category: course.category, subcategory: course.subcategory, level: course.level, completedUnitsCount: 24, totalUnitsCount: 24, cgpa: 4.52, awardClass: 'First Class (Distinction)',
    status: 'active', issuedAt: new Date().toISOString(), issuedBy: 'system_completion', securityFingerprint: '',
  };
}
