import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import type { WorksheetTemplateView } from '../api';

/**
 * The stubs both template pages are tested against (#240, #241).
 *
 * They live here rather than in either test file because the list and the builder are two views
 * of the same API, and a fixture that drifted between them would hide exactly the kind of bug
 * this split could introduce.
 */

export const OAKWOOD: WorksheetTemplateView = {
  id: 't1',
  schoolId: 'oakwood',
  name: 'Oakwood house style',
  version: 2,
  keyStage: 'KS3',
  yearGroup: '',
  subjectId: null,
  isDefault: false,
  overrides: { type: { bodyPt: 13 }, show: { marks: false } },
};

export const PLATFORM: WorksheetTemplateView = {
  ...OAKWOOD,
  id: 't2',
  schoolId: null,
  name: 'Platform default',
  version: 1,
  keyStage: 'KS1',
  overrides: { blocks: [{ id: 'picture-question', kind: 'picture-question', span: 'full' }] },
};

export const BLOCKS = [
  { kind: 'title', label: 'Title / Header', description: 'Name, date, subject', group: 'support' },
  { kind: 'worked-example', label: 'Worked Example', description: 'Step by step', group: 'support' },
  { kind: 'multiple-choice', label: 'Multiple Choice', description: 'Pick one', group: 'questions' },
  { kind: 'short-questions', label: 'Short Questions', description: 'E.g. 4 + 5', group: 'questions' },
  { kind: 'picture-question', label: 'Picture Question', description: 'Use images', group: 'questions' },
  { kind: 'well-done', label: 'Well Done Panel', description: 'End of worksheet', group: 'fun' },
];

export type Recorded = {
  previews: Array<Record<string, unknown>>;
  saved: Array<Record<string, unknown>>;
  deleted: string[];
  duplicated: string[];
};

/** Installs the handlers and returns what the page asked the API to do. */
export function useTemplateApi(): Recorded {
  const recorded: Recorded = { previews: [], saved: [], deleted: [], duplicated: [] };

  server.use(
    http.get(api('/api/worksheet-templates'), () =>
      HttpResponse.json({ items: [OAKWOOD, PLATFORM] }),
    ),
    // The real router matches /blocks before /:id, so the stubs must too.
    http.get(api('/api/worksheet-templates/blocks'), () => HttpResponse.json({ blocks: BLOCKS })),
    http.get(api('/api/worksheet-templates/:id'), ({ params }) =>
      HttpResponse.json(params.id === 't1' ? OAKWOOD : PLATFORM),
    ),
    http.post(api('/api/worksheet-templates/preview'), async ({ request }) => {
      recorded.previews.push((await request.json()) as Record<string, unknown>);
      return HttpResponse.json({ html: '<html><body>Sample sheet</body></html>', keyStage: 'KS3' });
    }),
    http.post(api('/api/worksheet-templates/:id/duplicate'), ({ params }) => {
      recorded.duplicated.push(String(params.id));
      return HttpResponse.json({ ...OAKWOOD, id: 't9', name: 'Copy' }, { status: 201 });
    }),
    http.patch(api('/api/worksheet-templates/:id'), async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      recorded.saved.push(body);
      return HttpResponse.json({ ...OAKWOOD, ...body, version: 3 });
    }),
    http.delete(api('/api/worksheet-templates/:id'), ({ params }) => {
      recorded.deleted.push(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(api('/api/curriculum/years'), ({ request }) => {
      const keyStage = new URL(request.url).searchParams.get('keyStage');
      return HttpResponse.json(
        keyStage === 'KS3'
          ? [{ id: 'Year 7', name: 'Year 7' }, { id: 'Year 8', name: 'Year 8' }]
          : [{ id: 'Year 1', name: 'Year 1' }],
      );
    }),
    http.get(api('/api/curriculum/subjects'), ({ request }) => {
      const year = new URL(request.url).searchParams.get('yearGroup');
      return HttpResponse.json(
        year === 'Year 8'
          ? [{ id: 9, name: 'Maths' }]
          : [{ id: 9, name: 'Maths' }, { id: 13, name: 'Science' }],
      );
    }),
    http.post(api('/api/worksheet-templates'), async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      recorded.saved.push(body);
      return HttpResponse.json({ ...OAKWOOD, ...body, id: 't3', version: 1 }, { status: 201 });
    }),
  );

  return recorded;
}
