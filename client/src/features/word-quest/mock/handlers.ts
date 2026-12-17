import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import {
  getMockGame,
  guessMock,
  hintMock,
  nextMock,
  startMockGame,
} from '../../../mock/fixtures/word-quest';
import type { WordQuestDifficulty, WordQuestMode } from '../types';

export const wordQuestHandlers = [
  http.post(api('/api/word-quest/games'), async ({ request }) => {
    const body = await request.json() as { mode?: WordQuestMode; difficulty?: WordQuestDifficulty };
    return HttpResponse.json(startMockGame(body.mode, body.difficulty), { status: 201 });
  }),
  http.get(api('/api/word-quest/games/:id'), ({ params }) => {
    const game = getMockGame(String(params.id));
    if (!game) return HttpResponse.json({ message: 'Game not found' }, { status: 404 });
    return HttpResponse.json(game);
  }),
  http.post(api('/api/word-quest/games/:id/guess'), async ({ params, request }) => {
    const body = await request.json() as { letter?: string };
    const game = guessMock(String(params.id), body.letter ?? '');
    if (!game) return HttpResponse.json({ message: 'Game not found' }, { status: 404 });
    return HttpResponse.json(game);
  }),
  http.post(api('/api/word-quest/games/:id/hint'), ({ params }) => {
    const game = hintMock(String(params.id));
    if (!game) return HttpResponse.json({ message: 'Game not found' }, { status: 404 });
    return HttpResponse.json(game);
  }),
  http.post(api('/api/word-quest/games/:id/next'), ({ params }) => {
    const game = nextMock(String(params.id));
    if (!game) return HttpResponse.json({ message: 'Game not found' }, { status: 404 });
    return HttpResponse.json(game);
  }),
];
