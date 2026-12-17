import type { LearnerRole } from '../types';
import styles from './signupRoleCards.module.css';

const ROLES: {
  value: LearnerRole;
  title: string;
  description: string;
  image: string;
}[] = [
  {
    value: 'student',
    title: 'Student',
    description: 'Learn, practise and earn rewards.',
    image: '/images/profile-1.jpeg',
  },
  {
    value: 'parent',
    title: 'Parent',
    description: "Manage your children's learning and progress.",
    image: '/images/profile-2.jpeg',
  },
  {
    value: 'teacher',
    title: 'Teacher',
    description: "Create classes and track your students' progress.",
    image: '/images/profile-3.jpeg',
  },
];

export function SignupRoleCards({
  value,
  onChange,
}: {
  value: LearnerRole;
  onChange: (role: LearnerRole) => void;
}) {
  return (
    <div className={styles.wrap}>
      <p className={styles.legend} id="signup-role-label">I am a…</p>
      <div className={styles.grid} role="radiogroup" aria-labelledby="signup-role-label">
        {ROLES.map((role) => {
          const selected = value === role.value;
          return (
            <button
              key={role.value}
              type="button"
              role="radio"
              aria-checked={selected}
              className={`${styles.card} ${selected ? styles.cardActive : ''}`}
              onClick={() => onChange(role.value)}
            >
              <span className={styles.radio} aria-hidden />
              <img src={role.image} alt="" className={styles.avatar} />
              <span className={styles.cardTitle}>{role.title}</span>
              <span className={styles.cardDesc}>{role.description}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
