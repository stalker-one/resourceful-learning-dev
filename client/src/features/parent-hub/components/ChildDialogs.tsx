import { useState, type FormEvent, type ReactNode } from 'react';
import { IoLockClosedOutline, IoSettingsOutline } from 'react-icons/io5';
import { Button, Checkbox, Drawer, Input, Modal, SegmentedChoice, Select, Tabs, useToast } from '../../../ui';
import { useAddChild, useDeleteChild, useUpdateChild, useYearGroups } from '../hooks';
import { firstName } from '../format';
import { recommendedMinutes } from '../weeklyGoals';
import type { ChildMode, ChildSummary, NewChildInput, NewChildResponse } from '../types';
import { accountDraftErrors, ChildAccountPanel, type AccountDraft } from './ChildAccountPanel';
import { ChildForm } from './ChildForm';
import { ShareCredentialsDialog } from './ShareCredentialsDialog';
import { WeeklyGoalPicker } from './WeeklyGoalPicker';
import styles from './ParentHub.module.css';

/** Default to the mid-band recommended goal (3 hours) until a year group is chosen (#422). */
const EMPTY_CHILD: NewChildInput = {
  name: '',
  password: '',
  yearGroup: '',
  mode: 'supervised',
  weeklyGoalMinutes: 180,
};

const MODE_OPTIONS = [
  {
    value: 'supervised' as const,
    label: 'Supervised',
    description: 'They learn with your guidance.',
  },
  {
    value: 'independent' as const,
    label: 'Independent',
    description: 'They learn on their own. You can check their progress.',
  },
];

export function AddChildDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const add = useAddChild();
  const toast = useToast();
  const [created, setCreated] = useState<NewChildResponse | null>(null);

  const close = () => {
    add.reset();
    setCreated(null);
    onClose();
  };

  return (
    <>
      <Modal
        open={open && !created}
        onClose={close}
        title="Add a child"
        description="They get their own account, progress and streak."
      >
        <ChildForm
          initial={EMPTY_CHILD}
          submitLabel="Add child"
          submitting={add.isPending}
          error={add.isError ? add.error.message : undefined}
          onCancel={close}
          onSubmit={(input) => add.mutate(input, {
            onSuccess: (child) => {
              toast.success(`${firstName(child.name)} has been added.`);
              if (child.temporaryPassword) {
                setCreated(child);
              } else {
                close();
              }
            },
          })}
        />
      </Modal>

      {created?.temporaryPassword && (
        <ShareCredentialsDialog
          open
          mode="created"
          childName={created.name}
          temporaryPassword={created.temporaryPassword}
          onClose={close}
        />
      )}
    </>
  );
}

export function ManageChildDrawer({ child, onClose }: { child: ChildSummary | null; onClose: () => void }) {
  return (
    <Drawer
      open={Boolean(child)}
      onClose={onClose}
      title={child ? `Manage ${firstName(child.name)}` : 'Manage child'}
      description="Changes apply the next time they sign in."
    >
      {/* Keyed so reopening for another child starts from that child's values. */}
      {child && <ManageChildForm key={child.id} child={child} onClose={onClose} />}
    </Drawer>
  );
}

function ManageChildForm({ child, onClose }: { child: ChildSummary; onClose: () => void }) {
  const update = useUpdateChild(child.id);
  const remove = useDeleteChild(child.id);
  const toast = useToast();
  const years = useYearGroups();
  const [tab, setTab] = useState<'learning' | 'account'>('learning');
  const [learning, setLearning] = useState({
    name: child.name,
    yearGroup: child.yearGroup,
    mode: child.mode,
    weeklyGoalMinutes: child.weeklyGoalMinutes,
    allowFriendRequests: child.allowFriendRequests !== false,
  });
  const [account, setAccount] = useState<AccountDraft>({
    username: child.username || '',
    email: child.email ?? '',
  });
  const [touched, setTouched] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const nameError = touched && !learning.name.trim() ? 'Enter a name.' : undefined;
  const yearError = touched && !learning.yearGroup ? 'Choose a year group.' : undefined;
  const accountError = touched ? accountDraftErrors(account) : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (!learning.name.trim() || !learning.yearGroup) {
      setTab('learning');
      return;
    }
    const accountIssue = accountDraftErrors(account);
    if (accountIssue) {
      setTab('account');
      return;
    }
    update.mutate(
      {
        ...learning,
        name: learning.name.trim(),
        username: account.username.trim(),
        email: account.email.trim() || null,
      },
      {
        onSuccess: (saved) => {
          toast.success(`${firstName(saved.name)}'s settings are saved.`);
          onClose();
        },
      },
    );
  };

  const setYearGroup = (yearGroup: string) => {
    setLearning((current) => ({
      ...current,
      yearGroup,
      weeklyGoalMinutes: recommendedMinutes(yearGroup),
    }));
  };

  const tabLabel = (icon: ReactNode, text: string) => (
    <span className={styles.manageTabLabel}>
      {icon}
      {text}
    </span>
  );

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <Tabs
        aria-label="Child settings"
        variant="underline"
        value={tab}
        onChange={setTab}
        tabs={[
          {
            value: 'learning',
            label: tabLabel(<IoSettingsOutline aria-hidden />, 'Learning Settings'),
            content: (
              <div className={styles.form}>
                <Input
                  label="Child's name"
                  value={learning.name}
                  maxLength={40}
                  autoComplete="off"
                  error={nameError}
                  onChange={(event) => setLearning({ ...learning, name: event.target.value })}
                />
                <Select
                  label="Year group"
                  placeholder={years.isLoading ? 'Loading year groups…' : 'Choose a year group'}
                  options={(years.data ?? []).map((year) => ({ value: year.id, label: year.name }))}
                  value={learning.yearGroup}
                  disabled={years.isLoading}
                  error={yearError ?? (years.isError ? 'Year groups could not be loaded. Try again shortly.' : undefined)}
                  onChange={(event) => setYearGroup(event.target.value)}
                />
                <SegmentedChoice<ChildMode>
                  label="How they learn"
                  options={MODE_OPTIONS}
                  value={learning.mode}
                  onChange={(mode) => setLearning({ ...learning, mode })}
                />
                <WeeklyGoalPicker
                  childName={learning.name}
                  yearGroup={learning.yearGroup}
                  value={learning.weeklyGoalMinutes}
                  onChange={(weeklyGoalMinutes) => setLearning({ ...learning, weeklyGoalMinutes })}
                />
                <Checkbox
                  label="Allow friend requests"
                  hint="They can send and accept requests using a private friend code. Never a public student list."
                  checked={learning.allowFriendRequests}
                  onChange={(event) => setLearning({ ...learning, allowFriendRequests: event.target.checked })}
                />
              </div>
            ),
          },
          {
            value: 'account',
            label: tabLabel(<IoLockClosedOutline aria-hidden />, 'Account & Login'),
            content: (
              <ChildAccountPanel child={child} value={account} onChange={setAccount} />
            ),
          },
        ]}
      />

      {(update.isError || remove.isError || accountError) && (
        <p role="alert" className={styles.formError}>
          {update.isError
            ? update.error.message
            : remove.isError
              ? remove.error.message
              : accountError}
        </p>
      )}

      <div className={styles.formActions}>
        <Button type="button" variant="danger" onClick={() => setConfirmDelete(true)}>
          Delete child
        </Button>
        <span className={styles.formActionsSpacer} />
        <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
        <Button type="submit" loading={update.isPending}>Save settings</Button>
      </div>

      {confirmDelete && (
        <Modal
          open
          onClose={() => setConfirmDelete(false)}
          title={`Delete ${firstName(child.name)}?`}
          description="Their account and learning progress will be removed. This cannot be undone."
          size="sm"
        >
          <div className={styles.credentialsActions}>
            <Button type="button" variant="ghost" onClick={() => setConfirmDelete(false)}>
              Keep child
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={remove.isPending}
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: () => {
                    toast.success(`${firstName(child.name)} has been removed.`);
                    setConfirmDelete(false);
                    onClose();
                  },
                })
              }
            >
              Delete permanently
            </Button>
          </div>
        </Modal>
      )}
    </form>
  );
}
