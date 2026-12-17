import { describe, expect, it } from 'vitest';
import { homeworkByDate, mapAssignedHomework } from '../homework';

describe('assigned homework', () => {
  it('maps a teacher assignment onto the due date', () => {
    const items = mapAssignedHomework([
      {
        id: 'ws_cells_10',
        title: 'Cell structure',
        subtitle: 'KS3 Biology · Year 8',
        meta: { topic: 'Cells' },
        lengthMinutes: 10,
        assignments: [{ dueAt: '2026-10-30T12:00:00.000Z', message: 'For Friday' }],
      },
    ]);
    expect(items[0]).toMatchObject({
      id: 'ws_cells_10',
      subject: 'KS3 Biology',
      topic: 'Cells',
      dueDate: '2026-10-30',
      minutes: 10,
      message: 'For Friday',
    });
    expect(homeworkByDate(items)[items[0].dueDate || '']).toHaveLength(1);
  });
});
