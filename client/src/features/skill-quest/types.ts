export type SkillQuestUnit = {
  id: string;
  name?: string;
};

export type SkillQuestSubject = {
  id: string;
  key?: string;
  name?: string;
  imageUrl?: string;
  unitObjs?: SkillQuestUnit[];
};

export type SkillQuestSkill = {
  id: string;
  name?: string;
  status?: string;
  trophyImageUrl?: string;
  /**
   * The topic's own media, as `GET /api/skillquest/subjects` has always sent it. Undeclared until
   * the engagement gating in #639 started reading it, which is why the build broke rather than the
   * behaviour — the data was there all along (#647).
   */
  resources?: {
    videoUrl?: string;
    videos?: unknown[];
    worksheets?: unknown[];
  };
};

export type GradeOption = {
  id: string;
  name?: string;
  /** Key stage this year belongs to, so the picker can group every year on offer. */
  keyStage?: string;
};
