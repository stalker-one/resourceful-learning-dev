export type LinkedStudent = {
  id: string;
  name: string;
  email: string;
  linkedAt: string;
};

export type StudentsResponse = { students: LinkedStudent[] };

export type ClassCode = {
  code: string;
  studentCount: number;
};

export type StudentReport = {
  id: string;
  name: string;
  email: string;
  topicsCompleted: number;
  activitiesWeek: number;
  minutesWeek: number;
};

export type ReportsResponse = { students: StudentReport[] };
