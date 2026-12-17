/**
 * MSW handlers for worksheet builder API endpoints.
 * These enable the UI to work without a running server/engine (VITE_MOCK_API=true).
 */

import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import { createSseResponse, WORKSHEET_PROGRESS } from '../../../mock/sse';
import { worksheetDocument } from '../../../mock/fixtures/worksheet';
import type { WorksheetListItem, WorksheetRecord, CreateWorksheetResponse, QuotaResponse, WorksheetListResponse } from '../types';

const cellsDoc = {
  ...worksheetDocument,
  id: 'ws_cells_10',
  title: 'Cell structure',
  subtitle: 'KS3 Biology · Year 8',
  meta: { ...worksheetDocument.meta, topic: 'Cells', skill: 'Cell structure', timeMinutes: 10 },
};

// Simulated store
const store = new Map<string, typeof worksheetDocument>([
  [worksheetDocument.id, worksheetDocument],
  [cellsDoc.id, cellsDoc],
]);

let quotaUsed = 2;

function toListItem(doc: typeof worksheetDocument): WorksheetListItem {
  return {
    id: doc.id,
    status: 'ready',
    title: doc.title,
    subtitle: doc.subtitle,
    meta: doc.meta,
    curriculum: {
      keyStage: doc.id === 'ws_cells_10' ? 'KS3' : 'KS4',
      yearGroup: doc.id === 'ws_cells_10' ? 'Year 8' : 'Year 10',
      subjectId: doc.id === 'ws_cells_10' ? 5 : 12,
      topicId: doc.id === 'ws_cells_10' ? 201 : 431,
    },
    purpose: doc.id === 'ws_cells_10' ? 'homework' : 'practice',
    lengthMinutes: doc.meta.timeMinutes,
    difficulty: 'mixed',
    style: 'colourful',
    jobId: null,
    error: null,
    assignments: [],
    readyAt: doc.id === 'ws_cells_10' ? '2026-09-10T09:00:00.000Z' : '2026-09-13T12:00:00.000Z',
    createdAt: doc.id === 'ws_cells_10' ? '2026-09-10T09:00:00.000Z' : '2026-09-13T12:00:00.000Z',
    updatedAt: doc.id === 'ws_cells_10' ? '2026-09-10T09:00:00.000Z' : '2026-09-13T12:00:00.000Z',
  };
}

function toRecord(doc: typeof worksheetDocument, withDocument = false): WorksheetRecord {
  const item = toListItem(doc);
  return {
    ...item,
    ...(withDocument ? { document: doc } : {}),
  };
}

export const worksheetBuilderHandlers = [
  // POST /api/worksheets - create
  http.post(api('/api/worksheets'), async () => {
    quotaUsed++;
    const newId = `ws_${Date.now()}`;
    const response: CreateWorksheetResponse = {
      id: newId,
      jobId: `job_${newId}`,
      status: 'queued',
    };
    // Simulate storing it (ready state for demo)
    store.set(newId, { ...worksheetDocument, id: newId });
    return HttpResponse.json(response, { status: 202 });
  }),

  // GET /api/worksheets - list
  http.get(api('/api/worksheets'), ({ request }) => {
    const url = new URL(request.url);
    const page = parseInt(url.searchParams.get('page') ?? '1', 10);
    const limit = parseInt(url.searchParams.get('limit') ?? '20', 10);
    const q = url.searchParams.get('q')?.toLowerCase();
    const keyStage = url.searchParams.get('keyStage');
    const status = url.searchParams.get('status');

    let items = Array.from(store.values()).map(toListItem);

    if (url.searchParams.get('scope') === 'assigned') {
      const now = new Date();
      const mondayOffset = (now.getUTCDay() + 6) % 7;
      const friday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - mondayOffset + 4, 12, 0, 0));
      items = items
        .filter((item) => item.purpose === 'homework')
        .map((item) => ({
          ...item,
          assignments: [{
            studentId: 'student',
            assignedBy: 'teacher',
            assignedAt: item.createdAt,
            dueAt: friday.toISOString(),
            message: null,
          }],
        }));
    }

    // Apply filters
    if (q) {
      items = items.filter((item) => item.title?.toLowerCase().includes(q));
    }
    if (keyStage) {
      items = items.filter((item) => item.curriculum.keyStage === keyStage);
    }
    if (status) {
      items = items.filter((item) => item.status === status);
    }

    // Sort by createdAt desc
    items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const total = items.length;
    const start = (page - 1) * limit;
    const paged = items.slice(start, start + limit);

    const response: WorksheetListResponse = {
      items: paged,
      page,
      limit,
      total,
    };
    return HttpResponse.json(response);
  }),

  // GET /api/worksheets/quota
  http.get(api('/api/worksheets/quota'), () => {
    const response: QuotaResponse = {
      used: quotaUsed,
      limit: 10,
      remaining: Math.max(0, 10 - quotaUsed),
      resetsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      plan: 'full-access',
    };
    return HttpResponse.json(response);
  }),

  // GET /api/worksheets/:id/events - SSE progress
  http.get(api('/api/worksheets/:id/events'), ({ params }) => {
    const events = WORKSHEET_PROGRESS.map((item) => {
      if (item.event === 'done') {
        return { ...item, event: 'ready', data: { id: params.id, status: 'ready', document: worksheetDocument } };
      }
      return item;
    });
    return createSseResponse(events, 70);
  }),

  // GET /api/worksheets/:id/html - the printed page, for the preview
  http.get(api('/api/worksheets/:id/html'), ({ request }) => {
    const answers = new URL(request.url).searchParams.get('answers') === 'true';
    return new HttpResponse(
      `<!DOCTYPE html><html><body><h1>Adding Within 20${answers ? ' — Answers' : ''}</h1></body></html>`,
      { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
    );
  }),

  // GET /api/worksheets/:id/pdf
  http.get(api('/api/worksheets/:id/pdf'), () => {
    return new HttpResponse('%PDF-1.4 mock', {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="worksheet.pdf"',
      },
    });
  }),

  // GET /api/worksheets/:id
  http.get(api('/api/worksheets/:id'), ({ params }) => {
    const doc = store.get(String(params.id)) ?? worksheetDocument;
    return HttpResponse.json(toRecord(doc, true));
  }),

  // DELETE /api/worksheets/:id
  http.delete(api('/api/worksheets/:id'), ({ params }) => {
    store.delete(String(params.id));
    return new HttpResponse(null, { status: 204 });
  }),
];
