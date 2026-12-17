import { cx } from '../../../ui/cx';
import t from './TimedText.module.css';

/** "10–15 min: …", "10-15 mins — …" or "5 min: …" at the start of a line. */
const CHUNK = /^(\d+\s*[–-]\s*\d+\s*mins?|\d+\s*mins?)\s*[:—–-]\s*(.+)$/i;

/**
 * A part of the lesson as the AI writes it (#1269): a detailed main part comes as one line per
 * time chunk, shown as a list with each chunk's time in bold so the breakdown is easy to follow.
 * Other text shows as it is, line breaks kept.
 */
export function TimedText({ text, label, className }: { text: string; label?: string; className?: string }) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const timed = lines.filter((line) => CHUNK.test(line)).length >= 2;
  if (!timed) {
    return (
      <p className={className}>
        {label ? <strong>{label}:</strong> : null} {text}
      </p>
    );
  }
  return (
    <div className={cx(t.timed, className)}>
      {label ? <p className={t.label}>{label}</p> : null}
      <ul className={t.chunks}>
        {lines.map((line, index) => {
          const match = CHUNK.exec(line);
          return (
            <li key={index} className={t.chunk}>
              {match ? (
                <>
                  <strong className={t.time}>{match[1]}</strong>
                  <span>{match[2]}</span>
                </>
              ) : (
                <span className={t.note}>{line}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
