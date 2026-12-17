import { useState, type FormEvent } from 'react';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Button, Input, useToast } from '../../../ui';
import { useLinkStudent, useLinkedStudents, useUnlinkStudent } from '../hooks';
import styles from './TeacherHub.module.css';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || '?';
}

/** Link existing student accounts by email and manage the roster. */
export function StudentsPanel() {
  const students = useLinkedStudents();
  const link = useLinkStudent();
  const unlink = useUnlinkStudent();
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
      onSuccess: (student) => {
        toast.success(`${student.name} is on your list.`);
        setEmail('');
        setTouched(false);
        link.reset();
      },
    });
  };

  return (
    <section className={styles.panel} aria-labelledby="teacher-students-title">
      <h2 id="teacher-students-title" className={styles.panelTitle}>My students</h2>
      <p className={styles.panelLead}>
        Add students who already have accounts (even if they signed up on their own). You can then
        assign worksheets and follow their progress.
      </p>

      <form className={styles.linkForm} onSubmit={submit} noValidate>
        <Input
          label="Student email"
          type="email"
          value={email}
          autoComplete="off"
          placeholder="name@school.com"
          error={emailError ?? (link.isError ? link.error.message : undefined)}
          onChange={(event) => setEmail(event.target.value)}
        />
        <Button type="submit" loading={link.isPending}>Add student</Button>
      </form>

      {students.isError && (
        <p role="alert" className={styles.formError}>{students.error.message}</p>
      )}

      {students.isLoading && <AppLoadingScreen variant="section" />}

      {!students.isLoading && (students.data?.length ?? 0) === 0 && (
        <p className={styles.emptyStudents}>
          No students linked yet. Ask for their sign-in email and add them above.
        </p>
      )}

      {(students.data?.length ?? 0) > 0 && (
        <ul className={styles.studentList}>
          {students.data!.map((student) => (
            <li key={student.id} className={styles.studentRow}>
              <span className={styles.studentAvatar} aria-hidden>{initials(student.name)}</span>
              <div className={styles.studentMeta}>
                <p className={styles.studentName}>{student.name}</p>
                <p className={styles.studentEmail}>{student.email}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={unlink.isPending && unlink.variables === student.id}
                onClick={() =>
                  unlink.mutate(student.id, {
                    onSuccess: () => toast.success(`${student.name} was removed.`),
                  })
                }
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
