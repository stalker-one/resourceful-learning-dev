import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import { resultFor } from '../../../mock/fixtures/roulette';

let spins = 0;

export function resetRouletteMocks(): void {
  spins = 0;
}

export const revisionRouletteHandlers = [
  http.post(api('/api/roulette/spin'), async ({ request }) => {
    const body = (await request.json()) as { subjectIds?: number[]; minutes?: number };
    spins += 1;
    const subjectIds = body.subjectIds ?? [];
    const minutes = body.minutes ?? 10;
    return HttpResponse.json(resultFor(subjectIds, minutes, `spin_${spins}`), { status: 201 });
  }),
  http.post(api('/api/roulette/spins/:id/complete'), ({ params }) =>
    HttpResponse.json({ id: params.id, status: 'completed', xpEarned: 10 })),
  http.get(api('/api/roulette/history'), () => HttpResponse.json({ items: [] })),
];
