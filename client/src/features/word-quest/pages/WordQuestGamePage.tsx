import { useCallback, useEffect, useState } from 'react';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { useNavigate, useParams } from 'react-router-dom';
import { getGame, guessLetter, nextRound, requestHint } from '../api';
import { GameSummary } from '../components/GameSummary';
import { KnowledgeCore } from '../components/KnowledgeCore';
import { LetterTiles } from '../components/LetterTiles';
import { OnScreenKeyboard } from '../components/OnScreenKeyboard';
import { RoundResultBanner } from '../components/RoundResult';
import styles from '../components/WordQuest.module.css';
import type { PublicGame } from '../types';

function announceFor(game: PublicGame, lastLetter?: string): string {
  if (game.status === 'round_end' && game.roundResult) {
    return game.roundResult.won
      ? `You found ${game.roundResult.term}. +${game.roundResult.xpEarned} XP.`
      : `Out of attempts. The word was ${game.roundResult.term}.`;
  }
  if (game.status === 'complete' && game.summary) {
    return `Quest complete. ${game.summary.score} out of ${game.summary.total}.`;
  }
  if (lastLetter && game.correctLetters.includes(lastLetter)) {
    return `${lastLetter} is in the word.`;
  }
  if (lastLetter) {
    return `${lastLetter} is not in the word.`;
  }
  return `Round ${game.round} of ${game.totalRounds}.`;
}

export default function WordQuestGamePage() {
  const { gameId = '' } = useParams();
  const navigate = useNavigate();
  const [game, setGame] = useState<PublicGame | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('Loading quest…');
  const locked = game?.status !== 'playing';

  useEffect(() => {
    let cancelled = false;
    getGame(gameId)
      .then((payload) => {
        if (cancelled) return;
        setGame(payload);
        setStatus(announceFor(payload));
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load this quest.');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [gameId]);

  const apply = useCallback((payload: PublicGame, letter?: string) => {
    setGame(payload);
    setStatus(announceFor(payload, letter));
  }, []);

  const guess = useCallback(async (letter: string) => {
    if (locked) return;
    try {
      apply(await guessLetter(gameId, letter), letter.toUpperCase());
    } catch {
      setError('Could not send that guess.');
    }
  }, [apply, gameId, locked]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const letter = event.key.toUpperCase();
      if (letter.length === 1 && letter >= 'A' && letter <= 'Z') {
        void guess(letter);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guess]);

  const hint = async () => {
    if (locked) return;
    try {
      apply(await requestHint(gameId));
    } catch {
      setError('Could not use a hint.');
    }
  };

  const advance = async () => {
    try {
      apply(await nextRound(gameId));
    } catch {
      setError('Could not go to the next word.');
    }
  };

  if (error) {
    return (
      <section className={styles.arena}><div className={styles.arenaInner}>
        <p className={styles.error}>{error}</p>
        <button type="button" className={styles.secondary} onClick={() => navigate('/word-quest')}>
          Back
        </button>
      </div></section>
    );
  }

  if (!game) {
    return <section className={styles.arena}><div className={styles.arenaInner}><AppLoadingScreen variant="section" /></div></section>;
  }

  return (
    <section className={styles.arena}><div className={styles.arenaInner}>
      <div className={styles.bar}>
        <p className={styles.progress}>{`Round ${game.round}/${game.totalRounds}`}</p>
        <div className={styles.hud}>
          <span className={styles.badge}>{`${game.xp} XP`}</span>
        </div>
      </div>
      <div className={styles.hud} aria-label="Context">
        <span className={styles.context}>{game.context.subject}</span>
        <span className={styles.context}>{game.context.keyStage}</span>
        <span className={styles.context}>{game.context.unit}</span>
      </div>
      <p className={styles.clue}>{game.clue}</p>
      <LetterTiles tiles={game.tiles} />
      <OnScreenKeyboard
        guessed={game.guessed}
        correctLetters={game.correctLetters}
        disabled={locked}
        onGuess={(letter) => void guess(letter)}
      />
      <KnowledgeCore game={game} />
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.hint}
          disabled={locked || game.hintsLeft <= 0}
          onClick={() => void hint()}
        >
          {`Hint (${game.hintsLeft})`}
        </button>
      </div>
      <p className={styles.status} aria-live="polite">{status}</p>
      {game.roundResult && (
        <RoundResultBanner
          result={game.roundResult}
          lastRound={game.round >= game.totalRounds}
          onNext={() => void advance()}
        />
      )}
      {game.summary && <GameSummary summary={game.summary} />}
    </div></section>
  );
}
