import { Course, ServiceId } from '../types';
import { CarouselCourseItem } from '../components/courses/CourseHorizontalCarousel';
import { getCourseCoverImage } from './courseImages';

/**
 * Maps live Firestore courses (added by Admin/Educators) for a given academy.
 * No dummy or pre-populated courses are injected.
 */
export function getCarouselItemsForService(serviceId: ServiceId, liveCourses: Course[] = []): CarouselCourseItem[] {
  const matched = liveCourses.filter((c) => c.serviceId === serviceId && c.publicationStatus !== 'draft');

  return matched.map((c) => {
    const isFreeCourse = Boolean(c.isFree) || c.priceUgx === 0 || c.priceUgx == null;
    const price = isFreeCourse ? 0 : Math.max(0, Math.round(Number(c.priceUgx) || 0));

    return {
      id: c.id,
      title: c.title,
      category:
        c.category ||
        (serviceId === 'code-academy'
          ? 'Software'
          : serviceId === 'athlete-education'
          ? 'Athlete'
          : serviceId === 'referees-academy'
          ? 'Referee'
          : 'Coaching'),
      thumbnail: getCourseCoverImage(c, serviceId),
      rating: 0,
      reviewCount: 0,
      isFree: isFreeCourse,
      priceUgx: price,
      originalPriceUgx: price,
      discountPercentage: 0,
      serviceId: c.serviceId,
      courseRef: c,
    };
  });
}

export interface AppSectionConfig {
  title: string;
  subtitle: string;
  badgeText: string;
  courses: CarouselCourseItem[];
}

/**
 * Distributes real admin-added courses of a specific app across up to three sections
 * for when a learner signs into that app, without duplicating courses.
 */
export function distributeAppCoursesIntoThreeSections(
  serviceId: ServiceId,
  allAppCourses: CarouselCourseItem[]
): {
  section1: AppSectionConfig;
  section2: AppSectionConfig;
  section3: AppSectionConfig;
} {
  const meta = {
    'code-academy': {
      s1: {
        title: 'Sportech Code Academy — Track 1',
        subtitle: '',
        badgeText: 'CODE ACADEMY',
      },
      s2: {
        title: 'Sportech Code Academy — Track 2',
        subtitle: '',
        badgeText: 'CODE ACADEMY',
      },
      s3: {
        title: 'Sportech Code Academy — Track 3',
        subtitle: '',
        badgeText: 'CODE ACADEMY',
      },
    },
    'athlete-education': {
      s1: {
        title: 'Sportech Athlete Academy — Track 1',
        subtitle: '',
        badgeText: 'ATHLETE ACADEMY',
      },
      s2: {
        title: 'Sportech Athlete Academy — Track 2',
        subtitle: '',
        badgeText: 'ATHLETE ACADEMY',
      },
      s3: {
        title: 'Sportech Athlete Academy — Track 3',
        subtitle: '',
        badgeText: 'ATHLETE ACADEMY',
      },
    },
    'coach-education': {
      s1: {
        title: 'Sportech Coaches Academy — Track 1',
        subtitle: '',
        badgeText: 'COACHES ACADEMY',
      },
      s2: {
        title: 'Sportech Coaches Academy — Track 2',
        subtitle: '',
        badgeText: 'COACHES ACADEMY',
      },
      s3: {
        title: 'Sportech Coaches Academy — Track 3',
        subtitle: '',
        badgeText: 'COACHES ACADEMY',
      },
    },
    'referees-academy': {
      s1: {
        title: 'Sportech Referees Academy — Track 1',
        subtitle: '',
        badgeText: 'REFEREES ACADEMY',
      },
      s2: {
        title: 'Sportech Referees Academy — Track 2',
        subtitle: '',
        badgeText: 'REFEREES ACADEMY',
      },
      s3: {
        title: 'Sportech Referees Academy — Track 3',
        subtitle: '',
        badgeText: 'REFEREES ACADEMY',
      },
    },
  }[serviceId] || {
    s1: {
      title: 'Courses — Track 1',
      subtitle: '',
      badgeText: 'COURSES',
    },
    s2: {
      title: 'Courses — Track 2',
      subtitle: '',
      badgeText: 'COURSES',
    },
    s3: {
      title: 'Courses — Track 3',
      subtitle: '',
      badgeText: 'COURSES',
    },
  };

  // Distribute real courses round-robin without cloning/duplicating any course
  const g1: CarouselCourseItem[] = [];
  const g2: CarouselCourseItem[] = [];
  const g3: CarouselCourseItem[] = [];

  allAppCourses.forEach((course, idx) => {
    const mod = idx % 3;
    if (mod === 0) g1.push(course);
    else if (mod === 1) g2.push(course);
    else g3.push(course);
  });

  return {
    section1: {
      title: meta.s1.title,
      subtitle: meta.s1.subtitle,
      badgeText: meta.s1.badgeText,
      courses: g1,
    },
    section2: {
      title: meta.s2.title,
      subtitle: meta.s2.subtitle,
      badgeText: meta.s2.badgeText,
      courses: g2,
    },
    section3: {
      title: meta.s3.title,
      subtitle: meta.s3.subtitle,
      badgeText: meta.s3.badgeText,
      courses: g3,
    },
  };
}
