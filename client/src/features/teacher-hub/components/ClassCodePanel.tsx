import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Button, useToast } from '../../../ui';
import { useClassCode, useRotateClassCode } from '../hooks';
import styles from './TeacherHub.module.css';

export function ClassCodePanel() {
  const klass = useClassCode();
  const rotate = useRotateClassCode();
  const toast = useToast();

  const copy = async () => {
    const code = klass.data?.code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Class code copied.');
    } catch {
      toast.error('Could not copy the code.');
    }
  };

  return (
    <section className={styles.panel} aria-labelledby="teacher-class-code-title">
      <h2 id="teacher-class-code-title" className={styles.panelTitle}>Class code</h2>
      <p className={styles.panelLead}>
        Share this code so students can join your class. Rotating it does not remove students already linked.
      </p>
      {klass.isLoading && <AppLoadingScreen variant="section" />}
      {klass.isError && <p role="alert" className={styles.formError}>{klass.error.message}</p>}
      {klass.data && (
        <>
          <p className={styles.classCode}>{klass.data.code}</p>
          <p className={styles.panelLead}>
            {klass.data.studentCount} student{klass.data.studentCount === 1 ? '' : 's'} linked
          </p>
          <div className={styles.classActions}>
            <Button type="button" variant="secondary" onClick={() => void copy()}>Copy code</Button>
            <Button
              type="button"
              variant="ghost"
              loading={rotate.isPending}
              onClick={() => rotate.mutate(undefined, { onSuccess: () => toast.success('New class code ready.') })}
            >
              New code
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
