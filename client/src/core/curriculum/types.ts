export type CurriculumValue = {
  keyStage?: string;
  yearGroup?: string;
  subjectId?: number;
  unitId?: number;
  topicId?: number;
  skill?: string;
  examBoard?: string;
  weakAreas?: boolean;
};

export type CurriculumLabels = {
  keyStage?: string;
  yearGroup?: string;
  subject?: string;
  unit?: string;
  topic?: string;
  skill?: string;
  examBoard?: string;
};

export type CurriculumOption<Id extends string | number = string> = {
  id: Id;
  name: string;
};

export type CurriculumTopicOption = CurriculumOption<number> & {
  unitId: number;
  skills?: string[];
};

export type LearnerDefaults = {
  keyStage?: string;
  yearGroup?: string;
  subjectId?: number;
};

export type WeakArea = CurriculumValue & {
  label: string;
};

export type CurriculumLoader = {
  listKeyStages: (signal?: AbortSignal) => Promise<CurriculumOption<string>[]>;
  listYears: (keyStage?: string, signal?: AbortSignal) => Promise<CurriculumOption<string>[]>;
  listSubjects: (
    query: { keyStage?: string; yearGroup?: string },
    signal?: AbortSignal,
  ) => Promise<CurriculumOption<number>[]>;
  listUnits: (
    query: { subjectId?: number; keyStage?: string; yearGroup?: string },
    signal?: AbortSignal,
  ) => Promise<CurriculumOption<number>[]>;
  listTopics: (unitId?: number, signal?: AbortSignal) => Promise<CurriculumTopicOption[]>;
};
