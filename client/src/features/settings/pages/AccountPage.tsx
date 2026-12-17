import { ButtonLink } from '../../../ui';
import { useSession } from '../../../core/session';
import { SettingsChrome } from '../components/SettingsChrome';
import styles from '../Settings.module.css';

function roleLabel(role?: string) {
  if (role === 'parent') return 'Parent';
  if (role === 'teacher') return 'Teacher';
  if (role === 'school_admin') return 'School admin';
  if (role === 'platform_admin') return 'Admin';
  return 'Student';
}

export default function SettingsAccountPage() {
  const { user } = useSession();
  const student = !user?.role || user.role === 'student';

  return (
    <SettingsChrome
      title={student ? 'Account & Security' : 'My Account'}
      subtitle="Your sign-in details. Passwords are changed through a reset email."
    >
      <div className={styles.panel}>
        <div className={styles.row}>
          <span className={styles.rowLabel}>Name</span>
          <p className={styles.rowValue}>{user?.name || '—'}</p>
        </div>
        {user?.displayName ? (
          <div className={styles.row}>
            <span className={styles.rowLabel}>Display name</span>
            <p className={styles.rowValue}>{user.displayName}</p>
          </div>
        ) : null}
        <div className={styles.row}>
          <span className={styles.rowLabel}>Email</span>
          <p className={styles.rowValue}>{user?.email || '—'}</p>
        </div>
        <div className={styles.row}>
          <span className={styles.rowLabel}>Role</span>
          <p className={styles.rowValue}>{roleLabel(user?.role)}</p>
        </div>
        <p className={styles.hint}>
          We never show your password here. Use a reset email if you need a new one.
        </p>
        <ButtonLink to="/forgot-password" variant="secondary">
          Reset password
        </ButtonLink>
        {student ? (
          <ButtonLink to="/profile" variant="ghost">
            Edit profile and year group
          </ButtonLink>
        ) : null}
      </div>
    </SettingsChrome>
  );
}
