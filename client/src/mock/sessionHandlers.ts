import { http, HttpResponse } from 'msw';
import { api } from './apiPath';
import { mockAdminMe, mockAuthMe, mockSkillQuestSummary } from './fixtures/session';

/** Legacy cookie endpoints the shells call on boot (`core/session`, `AdminShell`, XP pill). */
export const sessionHandlers = [
  http.get(api('/api/auth/me'), () => HttpResponse.json(mockAuthMe)),
  http.post(api('/api/auth/logout'), () => HttpResponse.json({ success: true })),
  http.get(api('/api/admin/me'), () => HttpResponse.json(mockAdminMe)),
  http.get(api('/api/skillquest/summary'), () => HttpResponse.json(mockSkillQuestSummary)),
];
