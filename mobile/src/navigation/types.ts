export type AuthStackParams = { Welcome: undefined; Login: { mode?: 'new' | 'existing' } | undefined };
export type TabParams = { Home: undefined; Learn: undefined; AskRiley: undefined; Explore: undefined; Profile: undefined };

export type LearnStackParams = {
  LearnHome: undefined;
  Subject: { subjectId: number; name: string };
  Unit: { unitId: number; name: string; subject: string; index: number };
  Topic: { id: number; name: string; subject: string; unit: string };
};
