import styles from './WordQuest.module.css';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export function OnScreenKeyboard({
  guessed,
  correctLetters,
  disabled,
  onGuess,
}: {
  guessed: string[];
  correctLetters: string[];
  disabled: boolean;
  onGuess: (letter: string) => void;
}) {
  return (
    <div className={styles.keyboard} role="group" aria-label="Letters">
      {LETTERS.map((letter) => {
        const used = guessed.includes(letter);
        const hit = correctLetters.includes(letter);
        return (
          <button
            key={letter}
            type="button"
            className={`${styles.key} ${hit ? styles.keyOn : ''} ${used && !hit ? styles.keyMiss : ''}`}
            disabled={disabled || used}
            aria-pressed={used}
            onClick={() => onGuess(letter)}
          >
            {letter}
          </button>
        );
      })}
    </div>
  );
}
