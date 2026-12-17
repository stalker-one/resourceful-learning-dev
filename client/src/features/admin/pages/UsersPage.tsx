import { useEffect, useMemo, useState } from 'react';
import {
  IoCreateOutline,
  IoDownloadOutline,
  IoTrashOutline,
  IoWalletOutline,
} from 'react-icons/io5';
import {
  createUser,
  deleteUser,
  getUsers,
  updateUser,
  updateUserRole,
} from '../../../utils/api.js';
import { DataTable } from '../../../ui/DataTable/DataTable';
import { IconButton } from '../../../ui/IconButton/IconButton';
import { PlanDialog, type PlanTarget } from '../components/PlanDialog';
import { FormField, SelectField, TextInput } from '../../../ui/FormField/FormField';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { useAdminAuth } from '../hooks/useAdminAuth';
import styles from './UsersPage.module.css';

const ROLE_OPTIONS = ['student', 'teacher', 'parent', 'school_admin', 'admin'] as const;

/** Rows a page of the table shows (#1136). */
const PAGE_SIZES = [15, 50, 100, 150, 200] as const;

type AdminRole = (typeof ROLE_OPTIONS)[number];

type AdminUser = {
  id: string;
  name?: string;
  email?: string;
  role?: string;
  createdAt?: string;
  plan?: string | null;
  planSubject?: string | null;
  planExpiresAt?: string | null;
  planActive?: boolean;
  stripe?: boolean;
  trialStatus?: string | null;
  trialDays?: number | null;
  freeTrialClaimed?: boolean;
};

function planLabel(user: AdminUser): string {
  if (!user.plan || !user.planActive) return '—';
  const parts = [user.plan];
  if (user.planSubject) parts.push(`(${user.planSubject})`);
  if (user.trialStatus === 'active') {
    const days = typeof user.trialDays === 'number' && user.trialDays > 0 ? `${user.trialDays}-day ` : '';
    const until = user.planExpiresAt
      ? ` until ${new Date(user.planExpiresAt).toLocaleDateString('en-GB')}`
      : '';
    parts.push(`· ${days}free trial${until}`);
  } else if (user.planExpiresAt) {
    parts.push(`until ${new Date(user.planExpiresAt).toLocaleDateString('en-GB')}`);
  }
  if (user.stripe) parts.push('· Stripe');
  return parts.join(' ');
}

function shortId(id: string): string {
  const value = String(id || '');
  if (value.length <= 10) return value;
  return `${value.slice(0, 8)}…`;
}

function formatDate(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function normalizeRole(role?: string): AdminRole {
  return ROLE_OPTIONS.includes(role as AdminRole) ? (role as AdminRole) : 'student';
}

export default function UsersPage() {
  const ready = useAdminAuth();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'student' });
  const [editingUserId, setEditingUserId] = useState('');
  const [editUser, setEditUser] = useState({ name: '', email: '', role: 'student', password: '' });
  const [planUser, setPlanUser] = useState<PlanTarget | null>(null);
  const [roleBusyId, setRoleBusyId] = useState('');

  const reload = async () => {
    const rows = await getUsers();
    setUsers(Array.isArray(rows) ? rows : []);
  };

  useEffect(() => {
    if (!ready) return;
    reload().catch(() => setUsers([]));
  }, [ready]);

  const [pageSize, setPageSize] = useState<number>(15);
  /** Everything about the users the table is showing, as a spreadsheet (#1136). */
  const exportHref = `/api/admin/users/export.csv?${new URLSearchParams({ q: query.trim(), role: roleFilter })}`;

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== 'all' && normalizeRole(user.role) !== roleFilter) return false;
      if (!needle) return true;
      const haystack = [user.id, user.name, user.email, user.role].filter(Boolean).join(' ').toLowerCase();
      return haystack.includes(needle);
    });
  }, [users, query, roleFilter]);

  async function onRoleChange(user: AdminUser, nextRole: string) {
    if (!user.id || normalizeRole(user.role) === nextRole) return;
    const previous = user.role;
    setRoleBusyId(user.id);
    setUsers((rows) => rows.map((row) => (row.id === user.id ? { ...row, role: nextRole } : row)));
    try {
      await updateUserRole(user.id, nextRole);
    } catch (err: unknown) {
      setUsers((rows) => rows.map((row) => (row.id === user.id ? { ...row, role: previous } : row)));
      alert(err instanceof Error ? err.message : 'Role update failed');
    } finally {
      setRoleBusyId('');
    }
  }

  if (!ready) return null;

  return (
    <AdminPage title="Users & roles" description="Create, update, and review accounts" width="wide">
      <form
        className={styles.createForm}
        onSubmit={async (event) => {
          event.preventDefault();
          try {
            await createUser(newUser);
            setNewUser({ name: '', email: '', password: '', role: 'student' });
            await reload();
            alert('User created');
          } catch (err: unknown) {
            alert(err instanceof Error ? err.message : 'Create failed');
          }
        }}
      >
        <FormField label="Name" htmlFor="user-name">
          <TextInput id="user-name" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} />
        </FormField>
        <FormField label="Email" htmlFor="user-email">
          <TextInput id="user-email" type="email" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} />
        </FormField>
        <FormField label="Password" htmlFor="user-password">
          <TextInput id="user-password" type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
        </FormField>
        <FormField label="Role" htmlFor="user-role">
          <SelectField id="user-role" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>{role}</option>
            ))}
          </SelectField>
        </FormField>
        <div className={styles.createSubmit}>
          <button type="submit" className="rounded-md bg-primary px-4 py-2 text-white">Add user</button>
        </div>
      </form>

      <div className={styles.toolbar}>
        <FormField label="Search" htmlFor="users-search" className={styles.filterField}>
          <TextInput
            id="users-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name, email, or id"
          />
        </FormField>
        <FormField label="Role" htmlFor="users-role-filter" className={styles.roleFilter}>
          <SelectField id="users-role-filter" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="all">All roles</option>
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>{role}</option>
            ))}
          </SelectField>
        </FormField>
        <FormField label="Rows per page" htmlFor="users-page-size" className={styles.roleFilter}>
          <SelectField id="users-page-size" value={String(pageSize)} onChange={(e) => setPageSize(Number(e.target.value))}>
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </SelectField>
        </FormField>
        <a className={styles.exportBtn} href={exportHref} download>
          <IoDownloadOutline aria-hidden /> Export CSV
        </a>
      </div>
      <p className={styles.filterCount}>
        Showing {filtered.length} of {users.length} users
      </p>

      <DataTable
        rows={filtered}
        rowKey={(row) => row.id}
        emptyTitle="No users match"
        emptyDescription={users.length === 0 ? 'Create a user to get started.' : 'Try a different search or role filter.'}
        pageSize={pageSize}
        columns={[
          {
            id: 'id',
            header: 'ID',
            sortable: true,
            sortValue: (row) => row.id || '',
            render: (row) => (
              <span className={styles.idCell} title={row.id}>{shortId(row.id)}</span>
            ),
          },
          {
            id: 'name',
            header: 'Name',
            sortable: true,
            sortValue: (row) => row.name || '',
            render: (row) => <span className={styles.nameCell}>{row.name || '—'}</span>,
          },
          {
            id: 'email',
            header: 'Email',
            sortable: true,
            sortValue: (row) => row.email || '',
            render: (row) => <span className={styles.emailCell}>{row.email || '—'}</span>,
          },
          {
            id: 'role',
            header: 'Role',
            sortable: true,
            sortValue: (row) => row.role || '',
            render: (row) => <span className={styles.roleCell}>{row.role || '—'}</span>,
          },
          {
            id: 'plan',
            header: 'Plan',
            render: (row) => <span className={styles.planCell}>{planLabel(row)}</span>,
          },
          {
            id: 'createdAt',
            header: 'Date',
            sortable: true,
            sortValue: (row) => row.createdAt || '',
            render: (row) => <span className={styles.dateCell}>{formatDate(row.createdAt)}</span>,
          },
        ]}
        actions={(user) => (
          <div className={styles.actions}>
            <select
              className={styles.roleSelect}
              aria-label={`Change role for ${user.name || user.email || user.id}`}
              value={normalizeRole(user.role)}
              disabled={roleBusyId === user.id}
              onChange={(e) => {
                void onRoleChange(user, e.target.value);
              }}
            >
              {ROLE_OPTIONS.map((role) => (
                <option key={role} value={role}>{role}</option>
              ))}
            </select>
            <IconButton
              size="sm"
              label={`Plan for ${user.name || user.email || 'user'}`}
              icon={<IoWalletOutline />}
              onClick={() => setPlanUser(user)}
            />
            <IconButton
              size="sm"
              label={`Edit ${user.name || user.email || 'user'}`}
              icon={<IoCreateOutline />}
              onClick={() => {
                setEditingUserId(user.id);
                setEditUser({
                  name: user.name || '',
                  email: user.email || '',
                  role: normalizeRole(user.role),
                  password: '',
                });
              }}
            />
            <IconButton
              size="sm"
              variant="danger"
              label={`Delete ${user.name || user.email || 'user'}`}
              icon={<IoTrashOutline />}
              onClick={async () => {
                if (!confirm('Delete this user? This cannot be undone.')) return;
                try {
                  await deleteUser(user.id);
                  await reload();
                  alert('User deleted');
                } catch (err: unknown) {
                  alert(err instanceof Error ? err.message : 'Delete failed');
                }
              }}
            />
          </div>
        )}
      />

      {editingUserId ? (
        <form
          className={styles.editForm}
          onSubmit={async (event) => {
            event.preventDefault();
            try {
              const payload: Record<string, string> = {
                name: editUser.name,
                email: editUser.email,
                role: editUser.role,
              };
              if (editUser.password) payload.password = editUser.password;
              await updateUser(editingUserId, payload);
              await reload();
              setEditingUserId('');
              alert('User updated');
            } catch (err: unknown) {
              alert(err instanceof Error ? err.message : 'Update failed');
            }
          }}
        >
          <TextInput value={editUser.name} onChange={(e) => setEditUser({ ...editUser, name: e.target.value })} placeholder="Name" />
          <TextInput type="email" value={editUser.email} onChange={(e) => setEditUser({ ...editUser, email: e.target.value })} placeholder="Email" />
          <TextInput type="password" value={editUser.password} onChange={(e) => setEditUser({ ...editUser, password: e.target.value })} placeholder="New password (optional)" />
          <SelectField value={editUser.role} onChange={(e) => setEditUser({ ...editUser, role: e.target.value })}>
            {ROLE_OPTIONS.map((role) => (
              <option key={role} value={role}>{role}</option>
            ))}
          </SelectField>
          <div className={styles.editActions}>
            <button type="submit" className="rounded bg-green-600 px-3 py-2 text-white">Save</button>
            <button type="button" className="rounded border px-3 py-2" onClick={() => setEditingUserId('')}>Cancel</button>
          </div>
        </form>
      ) : null}

      {planUser && (
        <PlanDialog
          user={planUser}
          onClose={() => setPlanUser(null)}
          onDone={() => { reload().catch(() => undefined); }}
        />
      )}
    </AdminPage>
  );
}
