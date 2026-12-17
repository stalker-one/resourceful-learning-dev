import { apiRequest } from '../../core/api';
import type { Board, BoardOption, Calculation, CalculateInput, Qualification, SpecDetail, SpecSummary } from './types';

const BASE = '/api/target-grade';

export async function getOptions(): Promise<BoardOption[]> {
  const body = await apiRequest<{ boards?: BoardOption[] }>(`${BASE}/options`);
  return Array.isArray(body?.boards) ? body.boards : [];
}

export async function searchSpecs(board: Board, qualification: Qualification, year: number, q: string): Promise<SpecSummary[]> {
  const params = new URLSearchParams({ board, qualification, year: String(year), q });
  const body = await apiRequest<{ specs?: SpecSummary[] }>(`${BASE}/specs?${params}`);
  return Array.isArray(body?.specs) ? body.specs : [];
}

export const getSpec = (board: Board, qualification: Qualification, year: number, code: string) =>
  apiRequest<SpecDetail>(`${BASE}/specs/${board}/${qualification}/${year}/${encodeURIComponent(code)}`);

export const calculate = (input: CalculateInput) =>
  apiRequest<Calculation>(`${BASE}/calculate`, { method: 'POST', body: JSON.stringify(input) });
