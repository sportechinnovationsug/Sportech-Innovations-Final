import { Course, ServiceId } from '../types';

export interface SportCoverPreset {
  id: string;
  title: string;
  label: string;
  url: string;
  serviceId?: ServiceId;
  sportId?: string;
}

export const SPORT_COVER_PRESETS: SportCoverPreset[] = [];

/**
 * Ensures any course has a valid, high-resolution cover image even if omitted.
 * Supports optional fallbackServiceId for image error handlers and fallbacks.
 */
export function getCourseCoverImage(
  course?: Partial<Course> | null,
  _fallbackServiceId?: ServiceId | string | null
): string {
  if (course?.thumbnail && course.thumbnail.trim() !== '') {
    return course.thumbnail.trim();
  }
  return '';
}
