export type Exam = {
  id: string;
  subject: string;
  paper: string;
  /** What it covers, by name; empty when the learner did not say. */
  unitName?: string;
  topic?: string;
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM, 24 hour */
  startTime: string;
  durationMinutes: number;
};

export type ExamPlan = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  /** The Resource Hub key stage (`KS4`); empty until some device knows the learner's year. */
  keyStage?: string;
  exams: Exam[];
};

export type PlanInput = Pick<ExamPlan, 'name' | 'startDate' | 'endDate' | 'keyStage'>;
export type ExamInput = Omit<Exam, 'id'>;

/** Who the server says the planner is open to. `exam-years` is Years 10 to 13. */
export type PlannerAccess = 'everyone' | 'exam-years';

export type PlannerView = 'all' | 'month' | 'week' | 'day';

/** One thing on the learner's Revision Planner, as this page draws it. */
export type RevisionItem = {
  key: string;
  /** A session the learner planned here. */
  source: 'plan';
  /** The session's id on the Revision Planner. */
  planId?: string;
  date: string;
  /** HH:MM, or empty when it has a day but no time. */
  startTime: string;
  durationMinutes: number;
  subject: string;
  title: string;
  /** The unit and topic as they were saved; empty when none was. */
  unitName?: string;
  topic?: string;
  /** It opens a Skill Quest topic or a past paper, so what it covers is not ours to change. */
  linked?: boolean;
  done: boolean;
};

export type RevisionInput = {
  date: string;
  time: string;
  duration: number;
  /** Absent on a linked session, which only moves. */
  subject?: string;
  unitName?: string;
  topic?: string;
};
