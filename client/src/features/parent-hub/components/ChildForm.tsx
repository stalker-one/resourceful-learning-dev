import { useState, type FormEvent } from 'react';
import { Button, Input, SegmentedChoice, Select } from '../../../ui';
import { useYearGroups } from '../hooks';
import type { ChildMode, NewChildInput } from '../types';
import { recommendedMinutes } from '../weeklyGoals';
import styles from './ParentHub.module.css';
import { WeeklyGoalPicker } from './WeeklyGoalPicker';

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

export function ChildForm({
  initial,
  submitLabel,
  submitting,
  error,
  onSubmit,
  onCancel,
}: {
  initial: NewChildInput;
  submitLabel: string;
  submitting: boolean;
  error?: string;
  onSubmit: (value: NewChildInput) => void;
  onCancel: () => void;
}) {
  const [value, setValue] = useState<NewChildInput>(initial);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState(false);
  const years = useYearGroups();

  const nameError = touched && !value.name.trim() ? 'Enter a name.' : undefined;
  const password = value.password;
  const passwordError = touched
    ? (!password
      ? 'Set a password for them.'
      : password.length < 4
        ? 'Use at least 4 characters.'
        : undefined)
    : undefined;
  const confirmError = touched
    ? (!confirmPassword
      ? 'Type the password again.'
      : confirmPassword !== password
        ? 'Passwords do not match.'
        : undefined)
    : undefined;
  const yearError = touched && !value.yearGroup ? 'Choose a year group.' : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (
      !value.name.trim()
      || !password
      || password.length < 4
      || confirmPassword !== password
      || !value.yearGroup
    ) {
      return;
    }
    onSubmit({ ...value, name: value.name.trim(), password });
  };

  const setYearGroup = (yearGroup: string) => {
    setValue((current) => ({
      ...current,
      yearGroup,
      weeklyGoalMinutes: recommendedMinutes(yearGroup),
    }));
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <Input
        label="Name"
        value={value.name}
        maxLength={40}
        autoComplete="off"
        error={nameError}
        onChange={(event) => setValue({ ...value, name: event.target.value })}
      />
      <Input
        label="Password"
        type="password"
        value={value.password}
        autoComplete="new-password"
        hint="They pick their name after you sign in, then enter this password. No email needed."
        error={passwordError}
        onChange={(event) => setValue({ ...value, password: event.target.value })}
      />
      <Input
        label="Confirm password"
        type="password"
        value={confirmPassword}
        autoComplete="new-password"
        error={confirmError}
        onChange={(event) => setConfirmPassword(event.target.value)}
      />
      <Select
        label="Year group"
        placeholder={years.isLoading ? 'Loading year groups…' : 'Choose a year group'}
        options={(years.data ?? []).map((year) => ({ value: year.id, label: year.name }))}
        value={value.yearGroup}
        disabled={years.isLoading}
        error={yearError ?? (years.isError ? 'Year groups could not be loaded. Try again shortly.' : undefined)}
        onChange={(event) => setYearGroup(event.target.value)}
      />
      <SegmentedChoice<ChildMode>
        label="How they learn"
        options={MODE_OPTIONS}
        value={value.mode}
        onChange={(mode) => setValue({ ...value, mode })}
      />
      <WeeklyGoalPicker
        childName={value.name}
        yearGroup={value.yearGroup}
        value={value.weeklyGoalMinutes}
        onChange={(weeklyGoalMinutes) => setValue({ ...value, weeklyGoalMinutes })}
      />
      {error && <p role="alert" className={styles.formError}>{error}</p>}
      <div className={styles.formActions}>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={submitting}>{submitLabel}</Button>
      </div>
    </form>
  );
}
