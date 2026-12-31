/** The grades of Sportech Education. The database gives them (private.grade_letter_for); the screens use the same table. */
export type GradeLetter = 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C' | 'D' | 'F';

export const GRADES: { grade: GradeLetter; from: number; to: number; points: number; meaning: string }[] = [
  { grade: 'A+', from: 90, to: 100, points: 5, meaning: 'Exceptional' },
  { grade: 'A', from: 80, to: 89, points: 5, meaning: 'Excellent' },
  { grade: 'B+', from: 75, to: 79, points: 4.5, meaning: 'Very good' },
  { grade: 'B', from: 70, to: 74, points: 4, meaning: 'Good' },
  { grade: 'C+', from: 65, to: 69, points: 3.5, meaning: 'Fairly good' },
  { grade: 'C', from: 60, to: 64, points: 3, meaning: 'Fair' },
  { grade: 'D', from: 50, to: 59, points: 2, meaning: 'Pass' },
  { grade: 'F', from: 0, to: 49, points: 0, meaning: 'Not passed: retake' },
];

/** The classes of an award, by CGPA. */
export const AWARD_CLASSES: { from: number; name: string }[] = [
  { from: 4.4, name: 'First Class (Distinction)' },
  { from: 3.6, name: 'Second Class, Upper Division (Credit)' },
  { from: 2.8, name: 'Second Class, Lower Division (Credit)' },
  { from: 2, name: 'Pass' },
];

export const PASS_MARK = 50;
export const MOST_POINTS = 5;

export const gradeLetter = (percent: number): GradeLetter => GRADES.find((g) => Math.round(percent) >= g.from)?.grade ?? 'F';
/** "3.91 of 5.00" */
export const gpaLabel = (gpa: number): string => `${Number(gpa).toFixed(2)} of ${MOST_POINTS.toFixed(2)}`;
