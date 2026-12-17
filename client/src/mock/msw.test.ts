import { describe, expect, it } from 'vitest';
import { curriculumKeyStages, curriculumSubjects, topicsFor, unitsFor } from './fixtures/curriculum';
import { testMeQuestions, testMeSession } from './fixtures/test-me';
import { worksheetCreateRequest, worksheetDocument } from './fixtures/worksheet';
import { collectSseEvents, createSseResponse, WORKSHEET_PROGRESS } from './sse';

const api = (path: string) => `http://localhost${path}`;

describe('fixtures match tool contracts', () => {
  it('covers KS3/KS4 Maths and Biology trees', () => {
    expect(curriculumKeyStages.map((item) => item.id)).toEqual(['KS3', 'KS4']);
    expect(curriculumSubjects.map((item) => item.name).sort()).toEqual(['Biology', 'Mathematics']);
    expect(unitsFor(12, 'KS4', 'Year 10').some((unit) => unit.id === 88)).toBe(true);
    expect(topicsFor(88).some((topic) => topic.id === 431)).toBe(true);
    expect(topicsFor(50).some((topic) => topic.id === 210)).toBe(true);
  });

  it('keeps the worksheet JSON examples', () => {
    expect(worksheetCreateRequest.curriculum.topicId).toBe(431);
    expect(worksheetDocument.sections[0]?.questions[0]?.topicRef).toBe(431);
  });

  it('has a five-question Test Me session without answers on the wire', () => {
    expect(testMeQuestions).toHaveLength(5);
    expect(testMeSession.questions).toHaveLength(5);
    expect(testMeSession.questions[0]).not.toHaveProperty('answer');
  });
});

describe('MSW handlers', () => {
  it('serves curriculum, tools and generation APIs without a real server', async () => {
    const keyStages = await fetch(api('/api/curriculum/key-stages')).then((res) => res.json());
    const units = await fetch(api('/api/curriculum/units?subjectId=12&keyStage=KS4&yearGroup=Year%2010')).then((res) => res.json());
    const created = await fetch(api('/api/worksheets'), { method: 'POST', body: '{}' }).then((res) => res.json());
    const worksheet = await fetch(api(`/api/worksheets/${created.id}`)).then((res) => res.json());
    const examPlans = await fetch(api('/api/exam-plans')).then((res) => res.json());
    const session = await fetch(api('/api/test-me/sessions'), { method: 'POST', body: '{}' }).then((res) => res.json());
    const mark = await fetch(api('/api/test-me/sessions/tm_cells_5/answers'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId: 'q1', answer: 'a' }),
    }).then((res) => res.json());
    const flags = await fetch(api('/api/features')).then((res) => res.json());
    const me = await fetch(api('/api/auth/me')).then((res) => res.json());
    const admin = await fetch(api('/api/admin/me')).then((res) => res.json());

    expect(keyStages).toHaveLength(2);
    expect(units[0].id).toBe(88);
    expect(worksheet.title).toBe('Quadratic Equations');
    expect(examPlans.plans[0].exams.length).toBeGreaterThan(0);
    expect(session.questions).toHaveLength(5);
    expect(mark.correct).toBe(true);
    expect(flags.features['worksheet-builder'].enabled).toBe(true);
    expect(me).toMatchObject({ loggedIn: true, user: { role: 'student' } });
    expect(admin.loggedIn).toBe(true);
  });

  it('streams generation progress then ready', async () => {
    const response = await fetch(api('/api/worksheets/ws_quad_20/events'));
    expect(response.headers.get('content-type')).toContain('text/event-stream');
    const events = await collectSseEvents(response);
    // The worksheet handler transforms 'done' to 'ready' to match the server's SSE events
    expect(events.map((item) => item.event)).toEqual(['progress', 'progress', 'progress', 'progress', 'progress', 'ready']);
    expect(events.at(-1)?.data).toMatchObject({ id: 'ws_quad_20', status: 'ready' });
  });

  it('rejects unhandled network calls', async () => {
    await expect(fetch('https://example.com/should-not-hit')).rejects.toThrow();
  });
});

describe('SSE helper', () => {
  it('emits progress and done frames on a timer', async () => {
    const response = createSseResponse(WORKSHEET_PROGRESS, 0);
    const events = await collectSseEvents(response);
    expect(events[0]?.event).toBe('progress');
    expect(events.at(-1)?.event).toBe('done');
  });
});
