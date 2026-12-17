import {
  CourseInteraction,
  EducatorAccount,
  LearningMaterial,
  Submission,
} from '../types';

/**
 * Legacy Admin-created records do not always have explicit approvalStatus fields.
 * Undefined approval status is treated as already approved for backward compatibility.
 */
export function isMaterialApproved(
  material: Pick<LearningMaterial, 'approvalStatus'>
): boolean {
  return (
    material.approvalStatus === undefined ||
    material.approvalStatus === 'approved'
  );
}

export function isMaterialVisibleToLearner(
  material: Pick<LearningMaterial, 'publicationStatus' | 'approvalStatus'>
): boolean {
  return material.publicationStatus === 'published' && isMaterialApproved(material);
}

export function isGradeApprovedForLearner(
  submission: Pick<Submission, 'status' | 'gradeApprovalStatus'>
): boolean {
  return (
    submission.status === 'graded' &&
    (submission.gradeApprovalStatus === undefined ||
      submission.gradeApprovalStatus === 'approved')
  );
}

export function isGradeRevisionApproved(
  submission: Pick<Submission, 'status' | 'gradeApprovalStatus'>
): boolean {
  return (
    submission.status === 'revision_requested' &&
    (submission.gradeApprovalStatus === undefined ||
      submission.gradeApprovalStatus === 'approved')
  );
}

export function isInteractionReplyApproved(
  interaction: Pick<CourseInteraction, 'instructorReply' | 'replyApprovalStatus'>
): boolean {
  return (
    Boolean(interaction.instructorReply) &&
    (interaction.replyApprovalStatus === undefined ||
      interaction.replyApprovalStatus === 'approved')
  );
}

export function isInteractionAddressedToEducator(
  interaction: CourseInteraction,
  currentUser: {
    uid?: string;
    email?: string | null;
    displayName?: string | null;
  },
  educatorRecord?: EducatorAccount
): boolean {
  const uid = currentUser.uid?.trim();
  const eduId = educatorRecord?.id?.trim();
  const eduUid = educatorRecord?.uid?.trim();
  const emailLower = (currentUser.email || '').trim().toLowerCase();
  const eduEmailLower = (educatorRecord?.email || '').trim().toLowerCase();

  if (interaction.instructorId) {
    const instrId = interaction.instructorId.trim();
    if (uid && instrId === uid) return true;
    if (eduId && instrId === eduId) return true;
    if (eduUid && instrId === eduUid) return true;
  }

  if (interaction.instructorEmail) {
    const instrEmailLower = interaction.instructorEmail.trim().toLowerCase();
    if (emailLower && instrEmailLower === emailLower) return true;
    if (eduEmailLower && instrEmailLower === eduEmailLower) return true;
  }

  // Fallback only when both instructorId and instructorEmail are absent
  if (!interaction.instructorId && !interaction.instructorEmail && interaction.instructorName) {
    const targetName = interaction.instructorName.trim().toLowerCase();
    const userDisplayLower = (currentUser.displayName || '').trim().toLowerCase();
    const eduDisplayLower = (educatorRecord?.displayName || '').trim().toLowerCase();
    if (userDisplayLower && targetName === userDisplayLower) return true;
    if (eduDisplayLower && targetName === eduDisplayLower) return true;
  }

  return false;
}
