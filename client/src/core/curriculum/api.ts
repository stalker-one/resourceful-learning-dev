import type { CurriculumLoader, CurriculumOption, CurriculumTopicOption } from './types';

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { credentials: 'include', signal });
  if (!response.ok) {
    throw new Error(`Curriculum request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value != null && value !== '') {
      search.set(key, String(value));
    }
  });
  const encoded = search.toString();
  return encoded ? `?${encoded}` : '';
}

async function getJsonOrEmpty<T>(path: string, signal?: AbortSignal): Promise<T | []> {
  const response = await fetch(path, { credentials: 'include', signal });
  // Unknown key stages (client-injected EYFS) 404 from the mirror — treat as no years (#794).
  if (response.status === 404) return [];
  if (!response.ok) {
    throw new Error(`Curriculum request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

/**
 * What a learner calls a key stage, where the hub's name is not it (#939). Display only: the id
 * sent to the server stays the hub's `KS4` / `KS5`.
 */
const KEY_STAGE_DISPLAY_NAMES: Record<string, string> = {
  KS4: 'GCSE',
  KS5: 'A Level',
};

export function withKeyStageDisplayNames(stages: CurriculumOption<string>[]): CurriculumOption<string>[] {
  return stages.map((stage) => {
    const name = KEY_STAGE_DISPLAY_NAMES[String(stage.id).toUpperCase()];
    return name ? { ...stage, name } : stage;
  });
}

/** Default loader: `GET /api/curriculum/*` (MSW in #14, live proxy in Sprint 4). */
export function createFetchLoader(): CurriculumLoader {
  return {
    listKeyStages: (signal) => getJson<CurriculumOption<string>[]>('/api/curriculum/key-stages', signal)
      .then((stages) => withKeyStageDisplayNames(Array.isArray(stages) ? stages : [])),
    listYears: (keyStage, signal) => getJsonOrEmpty<CurriculumOption<string>[]>(
      `/api/curriculum/years${query({ keyStage })}`,
      signal,
    ).then((rows) => (Array.isArray(rows) ? rows : [])),
    listSubjects: (params, signal) => getJson(
      `/api/curriculum/subjects${query(params)}`,
      signal,
    ),
    listUnits: (params, signal) => getJson(`/api/curriculum/units${query(params)}`, signal),
    listTopics: (unitId, signal) => getJson<CurriculumTopicOption[]>(
      `/api/curriculum/topics${query({ unitId })}`,
      signal,
    ),
  };
}

export function createMemoryLoader(options: {
  keyStages: CurriculumOption<string>[];
  years: CurriculumOption<string>[];
  subjects: CurriculumOption<number>[];
  units: Array<CurriculumOption<number> & { subjectId: number; keyStageIds: string[]; yearIds: string[] }>;
  topics: CurriculumTopicOption[];
  yearsByStage?: Record<string, CurriculumOption<string>[]>;
}): CurriculumLoader {
  return {
    listKeyStages: async () => options.keyStages,
    listYears: async (keyStage) => {
      if (keyStage && options.yearsByStage?.[keyStage]) {
        return options.yearsByStage[keyStage];
      }
      return keyStage
        ? options.years.filter((year) => year.id.startsWith('Year') && (
          (keyStage === 'KS3' && ['Year 7', 'Year 8', 'Year 9'].includes(year.id))
          || (keyStage === 'KS4' && ['Year 10', 'Year 11'].includes(year.id))
        ))
        : options.years;
    },
    listSubjects: async () => options.subjects,
    listUnits: async ({ subjectId, keyStage, yearGroup }) => options.units.filter((unit) => {
      const subjectOk = subjectId == null || unit.subjectId === subjectId;
      const keyOk = !keyStage || unit.keyStageIds.includes(keyStage);
      const yearOk = !yearGroup || unit.yearIds.includes(yearGroup);
      return subjectOk && keyOk && yearOk;
    }),
    listTopics: async (unitId) => (
      unitId == null ? options.topics : options.topics.filter((topic) => topic.unitId === unitId)
    ),
  };
}
