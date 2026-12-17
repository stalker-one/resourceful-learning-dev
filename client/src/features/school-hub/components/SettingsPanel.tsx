import { useEffect, useState, type FormEvent } from 'react';
import { Button, ButtonLink, Input, useToast } from '../../../ui';
import { useSchoolOverview, useUpdateSchool } from '../hooks';
import styles from './SchoolHub.module.css';

export function SettingsPanel() {
  const overview = useSchoolOverview();
  const update = useUpdateSchool();
  const toast = useToast();
  const [name, setName] = useState('');

  useEffect(() => {
    if (overview.data?.name) setName(overview.data.name);
  }, [overview.data?.name]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (!next) return;
    update.mutate(next, {
      onSuccess: (saved) => toast.success(`${saved.name} is saved.`),
    });
  };

  const plan = overview.data?.plan?.replace(/-/g, ' ') || 'No school plan yet';
  const billed = overview.data?.hasActiveSubscription ? 'Active subscription' : 'No active school subscription';

  return (
    <section className={styles.panel} aria-labelledby="school-settings-title">
      <h2 id="school-settings-title" className={styles.panelTitle}>Organisation settings</h2>
      <p className={styles.panelLead}>
        Rename the school or tuition centre. School subscriptions are managed from Pricing.
      </p>
      <form className={styles.settingsForm} onSubmit={submit}>
        <Input
          label="Organisation name"
          value={name}
          maxLength={120}
          autoComplete="organization"
          onChange={(event) => setName(event.target.value)}
        />
        <Button type="submit" loading={update.isPending}>Save name</Button>
      </form>
      {update.isError && <p role="alert" className={styles.formError}>{update.error.message}</p>}
      <p className={styles.hint}>
        {plan} · {billed}
      </p>
      <p>
        <ButtonLink to="/billing" variant="secondary">Manage school subscription</ButtonLink>
      </p>
    </section>
  );
}
