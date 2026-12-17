import styles from './PlayfulBlocksDoodle.module.css';

function SparkBurst({ className, stroke }: { className: string; stroke: string }) {
  return (
    <svg className={`${styles.sparks} ${className}`} viewBox="0 0 24 16" aria-hidden>
      <path d="M4 14 L6 4" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M10 15 L11 5" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
      <path d="M16 13 L18 3" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

type PlayfulBlocksDoodleProps = {
  /** In-flow column beside the title — text keeps its own width (#511). */
  layout?: 'overlay' | 'inline';
};

/** Decorative 1-2-3 blocks on the resume topic card (matches marketing mock). */
export function PlayfulBlocksDoodle({ layout = 'overlay' }: PlayfulBlocksDoodleProps) {
  return (
    <div className={layout === 'inline' ? styles.rootInline : styles.root} aria-hidden>
      <div className={styles.base} />
      <div className={styles.stack}>
        <div className={`${styles.block} ${styles.block1}`}>1</div>
        <div className={`${styles.block} ${styles.block2}`}>
          2
          <SparkBurst className={styles.sparksYellow} stroke="#f6d453" />
        </div>
        <div className={`${styles.block} ${styles.block3}`}>
          3
          <SparkBurst className={styles.sparksPurple} stroke="#7c6cf0" />
        </div>
      </div>
    </div>
  );
}
