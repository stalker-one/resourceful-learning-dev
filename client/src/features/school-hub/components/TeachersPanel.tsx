import { useState, type FormEvent } from 'react';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Button, Input, useToast } from '../../../ui';
import { useLinkTeacher, useSchoolTeachers, useUnlinkTeacher } from '../hooks';
import styles from './SchoolHub.module.css';

export function TeachersPanel() {
  const teachers = useSchoolTeachers();
  const link = useLinkTeacher();
  const unlink = useUnlinkTeacher();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [touched, setTouched] = useState(false);
  const emailError = touched && !email.trim() ? 'Enter their email.' : undefined;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    const next = email.trim().toLowerCase();
    if (!next) return;
    link.mutate(next, {
      onSuccess: (teacher) => {
        toast.success(`${teacher.name} is on your staff list.`);
        setEmail('');
        setTouched(false);
        link.reset();
      },
    });
  };

  return (
    <section className={styles.panel} aria-labelledby="school-teachers-title">
      <h2 id="school-teachers-title" className={styles.panelTitle}>Teacher accounts</h2>
      <p className={styles.panelLead}>
        Add teachers who already have accounts. Each one uses a teacher licence and can run their own class.
      </p>
      <form className={styles.linkForm} onSubmit={submit} noValidate>
        <Input
          label="Teacher email"
          type="email"
          value={email}
          autoComplete="off"
          placeholder="teacher@school.com"
          error={emailError ?? (link.isError ? link.error.message : undefined)}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" loading={link.isPending}>Add teacher</Button>
      </form>
      {teachers.isError && <p role="alert" className={styles.formError}>{teachers.error.message}</p>}
      {teachers.isLoading && <AppLoadingScreen variant="section" />}
      {!teachers.isLoading && (teachers.data?.length ?? 0) === 0 && (
        <p className={styles.empty}>No teachers linked yet. Ask for their sign-in email and add them above.</p>
      )}
      {(teachers.data?.length ?? 0) > 0 && (
        <ul className={styles.list}>
          {teachers.data!.map((teacher) => (
            <li key={teacher.id} className={styles.row}>
              <div className={styles.meta}>
                <p className={styles.name}>{teacher.name}</p>
                <p className={styles.hint}>
                  {teacher.email}
                  {teacher.classCode ? ` · ${teacher.classCode}` : ''}
                  {` · ${teacher.studentCount} student${teacher.studentCount === 1 ? '' : 's'}`}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={() => unlink.mutate(teacher.id, {
                  onSuccess: () => toast.success(`${teacher.name} was removed.`),
                })}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
