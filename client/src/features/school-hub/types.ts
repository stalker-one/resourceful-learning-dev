export type SchoolOverview = {
  name: string;
  teacherLicenceLimit: number;
  teacherLicenceUsed: number;
  teacherCount: number;
  classCount: number;
  studentCount: number;
  plan: string | null;
  hasActiveSubscription: boolean;
};

export type TeacherAccount = {
  id: string;
  name: string;
  email: string;
  linkedAt: string;
  classCode: string | null;
  studentCount: number;
};

export type TeachersResponse = { teachers: TeacherAccount[] };

export type SchoolClass = {
  teacherId: string;
  teacherName: string;
  code: string | null;
  studentCount: number;
};

export type ClassesResponse = { classes: SchoolClass[] };

export type StudentReport = {
  id: string;
  name: string;
  email: string;
  teacherName: string;
  topicsCompleted: number;
  activitiesWeek: number;
  minutesWeek: number;
};

export type ReportsResponse = { students: StudentReport[] };
