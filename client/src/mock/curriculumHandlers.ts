import { http, HttpResponse } from 'msw';
import { api } from './apiPath';
import {
  curriculumKeyStages,
  subjectsFor,
  topicsFor,
  unitsFor,
  yearsFor,
} from './fixtures/curriculum';

function num(value: string | null): number | undefined {
  if (value == null || value === '') return undefined;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? undefined : parsed;
}

export const curriculumHandlers = [
  http.get(api('/api/curriculum/key-stages'), () => HttpResponse.json(curriculumKeyStages)),
  http.get(api('/api/curriculum/keystages'), () => HttpResponse.json(curriculumKeyStages)),
  http.get(api('/api/curriculum/years'), ({ request }) => {
    const keyStage = new URL(request.url).searchParams.get('keyStage') ?? undefined;
    return HttpResponse.json(yearsFor(keyStage));
  }),
  http.get(api('/api/curriculum/subjects'), ({ request }) => {
    const params = new URL(request.url).searchParams;
    return HttpResponse.json(subjectsFor(params.get('keyStage') ?? undefined, params.get('yearGroup') ?? undefined));
  }),
  http.get(api('/api/curriculum/units'), ({ request }) => {
    const params = new URL(request.url).searchParams;
    return HttpResponse.json(unitsFor(
      num(params.get('subjectId')),
      params.get('keyStage') ?? undefined,
      params.get('yearGroup') ?? undefined,
    ));
  }),
  http.get(api('/api/curriculum/topics'), ({ request }) => {
    const unitId = num(new URL(request.url).searchParams.get('unitId'));
    return HttpResponse.json(topicsFor(unitId));
  }),
  http.get(api('/api/curriculum/skills'), ({ request }) => {
    const topicId = num(new URL(request.url).searchParams.get('topicId'));
    const topic = topicsFor().find((item) => item.id === topicId);
    return HttpResponse.json(topic?.skills ?? []);
  }),
];
