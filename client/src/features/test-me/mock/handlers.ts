import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import { testMeQuestions, testMeRecommendation, testMeSession } from '../../../mock/fixtures/test-me';

type StoredAnswer = { questionId: string; answer: string; correct: boolean };

let answers: StoredAnswer[] = [];
let startedAt = Date.now();

function publicSession() {
  return {
    id: testMeSession.id,
    mode: testMeSession.mode,
    status: answers.length === testMeQuestions.length ? 'complete' : 'in_progress',
    answered: answers.map((item) => item.questionId),
    questions: testMeSession.questions,
    // The real session carries these and the runner shows them; the mock left them out, so the
    // page under test was a page the server never serves.
    labels: { subject: 'Biology', topic: 'Cell structure' },
    curriculum: { keyStage: 'KS3' },
  };
}

export function resetTestMeMocks(): void {
  answers = [];
  startedAt = Date.now();
}

export const testMeHandlers = [
  http.post(api('/api/test-me/sessions'), async () => {
    resetTestMeMocks();
    return HttpResponse.json(publicSession(), { status: 201 });
  }),
  http.get(api('/api/test-me/sessions/:id'), () => HttpResponse.json(publicSession())),
  http.post(api('/api/test-me/sessions/:id/answers'), async ({ request }) => {
    const body = await request.json() as { questionId?: string; answer?: string };
    const question = testMeQuestions.find((item) => item.id === body.questionId);
    const expected = String(question?.answer ?? '').trim().toLowerCase();
    const given = String(body.answer ?? '').trim().toLowerCase();
    const correct = Boolean(expected) && expected === given;
    answers = answers.filter((item) => item.questionId !== body.questionId);
    answers.push({ questionId: String(body.questionId), answer: given, correct });
    return HttpResponse.json({
      correct,
      explanation: question?.explanation ?? '',
      expected: question?.answer ?? '',
      answered: answers.length,
      total: testMeQuestions.length,
      complete: answers.length === testMeQuestions.length,
    });
  }),
  http.get(api('/api/test-me/sessions/:id/results'), ({ params }) => {
    const score = answers.filter((item) => item.correct).length;
    const timeSeconds = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
    return HttpResponse.json({
      sessionId: params.id,
      mode: testMeSession.mode,
      score,
      total: testMeQuestions.length,
      timeSeconds,
      xpEarned: score * 10,
      streak: score > 0 ? 3 : 0,
      questions: testMeQuestions.map((question) => {
        const given = answers.find((item) => item.questionId === question.id);
        return {
          id: question.id,
          stem: question.stem,
          correct: Boolean(given?.correct),
          expected: question.answer,
          given: given?.answer ?? '',
          explanation: question.explanation,
          topicName: 'Cell structure',
        };
      }),
      recommendation: testMeRecommendation,
    });
  }),
  http.get(api('/api/test-me/weaknesses'), () => HttpResponse.json({
    items: [
      { topicId: 210, topicName: 'Cell structure', accuracy: 0.45, attempts: 11 },
      { topicId: 214, topicName: 'Photosynthesis', accuracy: 0.6, attempts: 5 },
    ],
  })),
  http.get(api('/api/test-me/history'), () => HttpResponse.json({
    items: [
      {
        id: testMeSession.id,
        mode: 'topic',
        status: 'complete',
        score: 4,
        total: 5,
        xpEarned: 40,
        topic: 'Cell structure',
        createdAt: new Date(Date.now() - 86_400_000).toISOString(),
      },
    ],
  })),
];
