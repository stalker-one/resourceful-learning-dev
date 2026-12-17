export type BannerKind = 'primary' | 'exam';

export type BannerFeature = {
  label: string;
  text: string;
};

export type BannerCopy = {
  kind: BannerKind;
  image: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  flourish: string[];
  note?: string;
  features: BannerFeature[];
};

const PRIMARY_FEATURES: BannerFeature[] = [
  { label: 'Learn', text: 'Discover new topics' },
  { label: 'Practise', text: 'Try fun activities' },
  { label: 'Earn Rewards', text: 'Collect points & trophies' },
  { label: 'Progress', text: 'See how far you have come' },
];

const EXAM_FEATURES: BannerFeature[] = [
  { label: 'Learn', text: 'Clear and easy lessons' },
  { label: 'Practise', text: 'Build your skills' },
  { label: 'Track Progress', text: 'Earn rewards' },
  { label: 'Get Exam Ready', text: 'Past papers and more' },
];

function blobOf(gradeName?: string, keyStage?: string): string {
  return `${keyStage || ''} ${gradeName || ''}`.toLowerCase();
}

/** GCSE and A Level use the older-learner scene; every earlier year keeps the cartoon pair. */
export function inferBannerKind(gradeName?: string, keyStage?: string): BannerKind {
  const blob = blobOf(gradeName, keyStage);
  if (/a\s*level|year\s*1[23]\b/.test(blob)) return 'exam';
  if (/gcse|ks4|ks 4|year\s*1[01]\b/.test(blob)) return 'exam';
  return 'primary';
}

function primaryStageLabel(gradeName?: string, keyStage?: string): string {
  const blob = blobOf(gradeName, keyStage);
  if (/early|eyfs/.test(blob)) return 'EARLY YEARS';
  if (/ks1|ks 1|year\s*[12]\b/.test(blob)) return 'KEY STAGE 1';
  if (/ks3|ks 3|year\s*[789]\b/.test(blob)) return 'KEY STAGE 3';
  return 'KEY STAGE 2';
}

function examLabel(gradeName?: string, keyStage?: string): 'GCSE' | 'A Level' {
  const blob = blobOf(gradeName, keyStage);
  return /a\s*level|year\s*1[23]\b/.test(blob) ? 'A Level' : 'GCSE';
}

/** GCSE resource hub (not A Level) gets the two pictured strips above Skill Quest (#377). */
export function isGcseHub(gradeName?: string, keyStage?: string): boolean {
  return inferBannerKind(gradeName, keyStage) === 'exam' && examLabel(gradeName, keyStage) === 'GCSE';
}

function primaryAudience(gradeName?: string, keyStage?: string): string {
  const blob = blobOf(gradeName, keyStage);
  if (/early|eyfs/.test(blob)) return 'Early Years';
  if (/ks1|ks 1|year\s*[12]\b/.test(blob)) return 'Years 1 and 2';
  if (/ks3|ks 3|year\s*[789]\b/.test(blob)) return 'Years 7, 8 and 9';
  if (/ks2|ks 2|year\s*[3-6]\b/.test(blob)) return 'Years 3, 4, 5 and 6';
  return String(gradeName || '').trim() || 'your year';
}

/** EYFS–KS3 sit the cartoon strip above Skill Quest (#379). GCSE / A Level do not. */
export function isLowerYearsHub(gradeName?: string, keyStage?: string): boolean {
  return inferBannerKind(gradeName, keyStage) === 'primary';
}

/** Years 3–6 use the KS2 adventure art (#432). */
export function isKs2Hub(gradeName?: string, keyStage?: string): boolean {
  return /ks2|ks 2|year\s*[3-6]\b/.test(blobOf(gradeName, keyStage));
}

/** Years 7–9 use the classroom portal art (#403). */
export function isKs3Hub(gradeName?: string, keyStage?: string): boolean {
  return /ks3|ks 3|year\s*[789]\b/.test(blobOf(gradeName, keyStage));
}

function primaryBannerImage(gradeName?: string, keyStage?: string): string {
  if (isKs3Hub(gradeName, keyStage)) return '/images/ks3-banner.jpeg';
  if (isKs2Hub(gradeName, keyStage)) return '/images/ks2-banner.png';
  return '/images/lower-years-banner.png';
}

/** Title, eyebrow and art for the Skill Quest banner, from the year the learner is on. */
export function bannerCopy(gradeName?: string, keyStage?: string): BannerCopy {
  const kind = inferBannerKind(gradeName, keyStage);

  if (kind === 'exam') {
    const exam = examLabel(gradeName, keyStage);
    return {
      kind,
      image: '/art/banners/skill-quest-exam.jpg',
      eyebrow: `${exam} RESOURCE HUB`,
      title: `Your ${exam} Success Starts Here`,
      subtitle: `Everything you need to learn, revise and prepare for your ${exam}s. All in one place.`,
      flourish: ['Plan', 'Revise', 'Practise', 'Achieve'],
      note: 'Same Small Steps Big Results',
      features: EXAM_FEATURES,
    };
  }

  return {
    kind,
    image: primaryBannerImage(gradeName, keyStage),
    eyebrow: `${primaryStageLabel(gradeName, keyStage)} LEARNING HUB`,
    title: 'Learn, Practise and Achieve!',
    subtitle: `Fun Maths, English and Science lessons, games and activities for ${primaryAudience(gradeName, keyStage)}. Build your skills, earn rewards and reach your goals!`,
    flourish: ['Build Confidence', 'Achieve More!'],
    features: PRIMARY_FEATURES,
  };
}
