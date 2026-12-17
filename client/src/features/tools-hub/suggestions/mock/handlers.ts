import { http, HttpResponse } from 'msw';
import { api } from '../../../../mock/apiPath';
import { mockLearner } from '../../../../mock/fixtures/session';
import type { ModerationSuggestion, SuggestionComment, ToolSuggestion } from '../types';
import { seedComments, seedSuggestions } from './fixtures';

const ideas: ToolSuggestion[] = seedSuggestions.map((item) => ({ ...item }));
const moderated = new Set(ideas.map((i) => i.id));
const comments: Record<string, SuggestionComment[]> = Object.fromEntries(
  Object.entries(seedComments).map(([k, v]) => [k, v.map((c) => ({ ...c }))]),
);
const pending: ToolSuggestion[] = [];

function titleOf(body: string) {
  const line = body.trim().split(/\n/)[0] ?? '';
  return line.length > 80 ? `${line.slice(0, 77)}…` : line || 'New idea';
}

function sortPopular(list: ToolSuggestion[]) {
  return [...list].sort((a, b) => b.upvotes - a.upvotes || b.createdAt.localeCompare(a.createdAt));
}

function sortLatest(list: ToolSuggestion[]) {
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function publicList(tab: string) {
  const visible = ideas.filter((i) => moderated.has(i.id));
  if (tab === 'mine') {
    return sortLatest([...pending, ...visible.filter((i) => i.mine)]);
  }
  if (tab === 'latest') return sortLatest(visible);
  return sortPopular(visible);
}

export const toolSuggestionsHandlers = [
  http.get(api('/api/tool-suggestions'), ({ request }) => {
    const url = new URL(request.url);
    const tab = url.searchParams.get('tab') ?? 'popular';
    const items = publicList(tab).slice(0, 8);
    return HttpResponse.json({ items, hasMore: publicList(tab).length > items.length });
  }),

  http.post(api('/api/tool-suggestions'), async ({ request }) => {
    const body = ((await request.json()) as { body?: string }).body?.trim() ?? '';
    if (!body) return HttpResponse.json({ code: 'BODY_REQUIRED', message: 'Write your idea first.' }, { status: 400 });
    if (body.length > 300) {
      return HttpResponse.json({ code: 'BODY_TOO_LONG', message: 'Keep it under 300 characters.' }, { status: 400 });
    }
    const idea: ToolSuggestion = {
      id: `local-${Date.now()}`,
      title: titleOf(body),
      body,
      category: 'general',
      status: 'pending',
      upvotes: 0,
      voted: false,
      commentCount: 0,
      createdAt: new Date().toISOString(),
      mine: true,
    };
    pending.push(idea);
    return HttpResponse.json(idea, { status: 201 });
  }),

  http.post(api('/api/tool-suggestions/:id/upvote'), ({ params }) => {
    const id = String(params.id);
    const idea = ideas.find((i) => i.id === id);
    if (!idea) return HttpResponse.json({ code: 'NOT_FOUND', message: 'Not found.' }, { status: 404 });
    if (idea.voted) {
      idea.upvotes -= 1;
      idea.voted = false;
    } else {
      idea.upvotes += 1;
      idea.voted = true;
    }
    return HttpResponse.json(idea);
  }),

  http.get(api('/api/tool-suggestions/:id/comments'), ({ params }) => {
    const id = String(params.id);
    const items = (comments[id] ?? []).filter((c) => !c.hidden);
    return HttpResponse.json({ items });
  }),

  http.post(api('/api/tool-suggestions/:id/comments'), async ({ params, request }) => {
    const id = String(params.id);
    const idea = ideas.find((i) => i.id === id);
    if (!idea || !moderated.has(id)) {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Not found.' }, { status: 404 });
    }
    const body = ((await request.json()) as { body?: string }).body?.trim() ?? '';
    if (!body) return HttpResponse.json({ code: 'BODY_REQUIRED', message: 'Write a comment.' }, { status: 400 });
    const row: SuggestionComment = {
      id: `c-${Date.now()}`,
      body,
      authorLabel: mockLearner.name ?? 'Learner',
      createdAt: new Date().toISOString(),
    };
    comments[id] = [...(comments[id] ?? []), row];
    idea.commentCount += 1;
    return HttpResponse.json(row, { status: 201 });
  }),

  http.get(api('/api/admin/tool-suggestions'), () => {
    const items: ModerationSuggestion[] = [
      ...pending.map((p) => ({ ...p, moderated: false })),
      ...ideas.map((i) => ({ ...i, moderated: moderated.has(i.id) })),
    ];
    return HttpResponse.json({ items });
  }),

  http.patch(api('/api/admin/tool-suggestions/:id'), async ({ params, request }) => {
    const id = String(params.id);
    const patch = (await request.json()) as { status?: string; moderated?: boolean };
    let idea = ideas.find((i) => i.id === id);
    const fromPending = pending.find((i) => i.id === id);
    if (fromPending && patch.moderated) {
      const approved = { ...fromPending, status: (patch.status as ToolSuggestion['status']) ?? 'under_review' };
      ideas.push(approved);
      moderated.add(id);
      pending.splice(pending.indexOf(fromPending), 1);
      idea = approved;
    } else if (idea) {
      if (patch.status) idea.status = patch.status as ToolSuggestion['status'];
      if (patch.moderated === false) moderated.delete(id);
      if (patch.moderated === true) moderated.add(id);
    } else {
      return HttpResponse.json({ code: 'NOT_FOUND', message: 'Not found.' }, { status: 404 });
    }
    return HttpResponse.json({ ...idea!, moderated: moderated.has(id) });
  }),

  http.patch(api('/api/admin/tool-suggestions/comments/:id'), async ({ params, request }) => {
    const patch = (await request.json()) as { hidden?: boolean };
    const id = String(params.id);
    for (const list of Object.values(comments)) {
      const row = list.find((c) => c.id === id);
      if (row) {
        row.hidden = Boolean(patch.hidden);
        return HttpResponse.json(row);
      }
    }
    return HttpResponse.json({ code: 'NOT_FOUND', message: 'Not found.' }, { status: 404 });
  }),
];
