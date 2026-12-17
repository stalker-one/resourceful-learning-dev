/**
 * Commercial account types, prices, and hard limits.
 * Business logic reads from here — not scattered literals.
 */

export const ACCOUNT_PLANS = {
  student: { priceMonthlyGbp: 10.99, label: 'Student' },
  parent: { priceMonthlyGbp: 10.99, maxChildren: 1, label: 'Parent' },
  family: { priceMonthlyGbp: 15.99, maxChildren: 3, label: 'Family' },
  teacherIndividual: {
    priceOneTimeGbp: 120,
    maxClassrooms: 1,
    maxStudentsPerClassroom: 30,
    label: 'Individual teacher',
  },
  /** Schools / tuition centres — Pro Teacher licence bundle. */
  schoolProTeacher: {
    label: 'School account (Pro Teacher)',
    bundleLicenses: 4,
    priceBundleGbp: 349,
    priceBundleAed: 1750,
    additionalLicenseGbp: 80,
    maxClassroomsPerTeacher: 5,
    maxStudentsPerClassroom: 30,
    resourcesAccess: true,
  },
} as const;

export type TeacherClassroomTier = 'individual' | 'school';

export const SCHOOL_PRO_TEACHER_PLAN = 'school-pro-teacher' as const;

export function classroomLimitForTeacher(tier: TeacherClassroomTier): number {
  return tier === 'school'
    ? ACCOUNT_PLANS.schoolProTeacher.maxClassroomsPerTeacher
    : ACCOUNT_PLANS.teacherIndividual.maxClassrooms;
}

export function studentsPerClassroomLimit(): number {
  return ACCOUNT_PLANS.schoolProTeacher.maxStudentsPerClassroom;
}

export function familyChildLimit(): number {
  return ACCOUNT_PLANS.family.maxChildren;
}

export function parentChildLimit(): number {
  return ACCOUNT_PLANS.parent.maxChildren;
}

export function additionalSchoolLicensePriceGbp(extraLicenses: number): number {
  if (extraLicenses <= 0) return 0;
  return extraLicenses * ACCOUNT_PLANS.schoolProTeacher.additionalLicenseGbp;
}

export function schoolBundlePriceGbp(totalLicenses: number): number {
  const base = ACCOUNT_PLANS.schoolProTeacher.bundleLicenses;
  if (totalLicenses <= base) return ACCOUNT_PLANS.schoolProTeacher.priceBundleGbp;
  return (
    ACCOUNT_PLANS.schoolProTeacher.priceBundleGbp
    + additionalSchoolLicensePriceGbp(totalLicenses - base)
  );
}
