// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DataTable } from './DataTable';

afterEach(() => cleanup());

const rows = [
  { id: '1', name: 'Beta', count: 2 },
  { id: '2', name: 'Alpha', count: 9 },
  { id: '3', name: 'Gamma', count: 1 },
];

describe('DataTable', () => {
  it('shows an empty state', () => {
    render(
      <DataTable
        columns={[{ id: 'name', header: 'Name', render: (row) => row.name }]}
        rows={[] as typeof rows}
        rowKey={(row) => row.id}
        emptyTitle="No rows"
      />,
    );
    expect(screen.getByText('No rows')).toBeInTheDocument();
  });

  it('sorts and paginates with row actions', () => {
    render(
      <DataTable
        columns={[
          {
            id: 'name',
            header: 'Name',
            sortable: true,
            sortValue: (row) => row.name,
            render: (row) => row.name,
          },
        ]}
        rows={rows}
        rowKey={(row) => row.id}
        pageSize={2}
        actions={(row) => <button type="button">Edit {row.name}</button>}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(screen.getByText('Alpha')).toBeInTheDocument();
    expect(screen.queryByText('Gamma')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Alpha' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByText('Gamma')).toBeInTheDocument();
  });
});
