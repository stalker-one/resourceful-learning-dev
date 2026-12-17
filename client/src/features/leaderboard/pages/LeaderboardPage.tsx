import {
  IoBusiness,
  IoGlobeOutline,
  IoPeople,
  IoRibbon,
  IoSchool,
  IoShieldCheckmark,
  IoSparkles,
} from 'react-icons/io5';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Avatar, RankBadge } from '../components/RankBadge';
import { useLeaderboard } from '../hooks/useLeaderboard';
import styles from '../Leaderboard.module.css';
import type { LeaderboardEntry, LeaderboardScope } from '../types';

const CATEGORIES: Array<{ id: LeaderboardScope; title: string; blurb: string; icon: typeof IoPeople }> = [
  { id: 'friends', title: 'Friends', blurb: 'Compare XP with approved friends only.', icon: IoPeople },
  { id: 'class', title: 'My Class', blurb: 'Students who belong to the same class.', icon: IoBusiness },
  { id: 'year', title: 'My Year', blurb: 'Students in the same school year or grade.', icon: IoSchool },
  { id: 'all', title: 'All Students', blurb: 'Platform rankings with privacy and eligibility rules.', icon: IoGlobeOutline },
];

const EMPTY: Record<string, string> = {
  no_friends: 'No approved friends to compare yet. Add friends from your profile — they appear here once they add you back.',
  no_class: 'You are not linked to a class yet. Ask your teacher for a class invite.',
  no_year: 'Set your year group on your profile to join the year leaderboard.',
  no_students: 'No rankings yet. Start learning to earn XP.',
  no_students_year: 'Be the first in your year on the board — keep learning to climb the ranks.',
};

function formatXp(value: number) {
  return `${Number(value || 0).toLocaleString()} XP`;
}

function rankLabel(rank: number | null) {
  if (!rank) return 'Unranked';
  const suffix = ['th', 'st', 'nd', 'rd'];
  const value = rank % 100;
  return `${rank}${suffix[(value - 20) % 10] || suffix[value] || suffix[0]}`;
}

function podiumOrder(entries: LeaderboardEntry[]) {
  const top = entries.slice(0, 3);
  if (top.length < 2) return top.map((entry, index) => ({ entry, place: index }));
  if (top.length === 2) return [{ entry: top[1], place: 1 }, { entry: top[0], place: 0 }];
  return [
    { entry: top[1], place: 1 },
    { entry: top[0], place: 0 },
    { entry: top[2], place: 2 },
  ];
}

export default function LeaderboardPage() {
  const vm = useLeaderboard();
  const board = vm.board;
  const viewer = board?.viewer || (vm.role === 'parent' || vm.role === 'teacher' ? vm.role : 'student');
  const youId = board?.me?.id || board?.child?.id;
  const title = CATEGORIES.find((item) => item.id === vm.scope)?.title || 'Friends';

  return (
    <section className={styles.page}>
      <div className={styles.inner}>
        <header className={styles.heading}>
          <span className={styles.headingIcon} aria-hidden>
            <IoRibbon />
          </span>
          <div>
            <h1>Student Leaderboards</h1>
            <p>
              Compare progress with friends, classmates and other students while keeping personal
              information safe. Only display names, avatars, rank and XP are shown.
            </p>
          </div>
        </header>

        <div className={styles.grid}>
          <aside className={`${styles.panel} ${styles.panelPad}`}>
            <p className={styles.panelTitle}>Leaderboard categories</p>
            <div className={styles.categories}>
              {CATEGORIES.map((item) => {
                const Icon = item.icon;
                const active = vm.scope === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`${styles.category} ${active ? styles.categoryActive : ''}`}
                    onClick={() => vm.setScope(item.id)}
                    aria-label={item.title}
                    aria-pressed={active}
                  >
                    <span className={styles.catIcon}><Icon /></span>
                    <span className={styles.catCopy}>
                      <strong>{item.title}</strong>
                      <span>{item.blurb}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {viewer === 'parent' && (board?.watchables.length ?? 0) > 0 && (
              <div className={styles.watch}>
                <label htmlFor="leaderboard-child">Viewing child</label>
                <select
                  id="leaderboard-child"
                  value={board?.subjectId || ''}
                  onChange={(event) => vm.setChild(event.target.value)}
                >
                  {board?.watchables.map((child) => (
                    <option key={child.id} value={child.id}>{child.displayName}</option>
                  ))}
                </select>
              </div>
            )}
          </aside>

          <div>
            <div className={`${styles.panel} ${styles.panelPad}`}>
              <div className={styles.rankHead}>
                <h2>{title}</h2>
                <span className={styles.live}>Live XP</span>
              </div>

              {vm.error ? (
                <p className={`${styles.status} ${styles.error}`}>{vm.error}</p>
              ) : vm.loading && !board ? (
                <AppLoadingScreen variant="section" />
              ) : !board?.entries.length ? (
                <p className={styles.status}>
                  {EMPTY[board?.emptyReason || '']
                    || (board?.scope === 'year' ? EMPTY.no_students_year : EMPTY.no_students)}
                </p>
              ) : (
                <>
                  <div className={styles.podium}>
                    {podiumOrder(board.entries).map(({ entry, place }) => (
                      <div
                        key={entry.id}
                        className={`${styles.podiumCard} ${place === 0 ? styles.podiumFirst : ''}`}
                      >
                        <RankBadge rank={entry.rank} />
                        <div className={styles.podiumAvatar}>
                          <Avatar entry={entry} />
                        </div>
                        <strong>{entry.id === youId ? 'You' : entry.displayName}</strong>
                        <span>{formatXp(entry.xp)}</span>
                      </div>
                    ))}
                  </div>
                  <ul className={styles.rows}>
                    {board.entries.map((entry) => {
                      const mine = entry.id === youId;
                      return (
                        <li key={entry.id} className={`${styles.row} ${mine ? styles.rowYou : ''}`}>
                          <RankBadge rank={entry.rank} />
                          <Avatar entry={entry} />
                          <span className={styles.rowName}>
                            {mine ? `${entry.displayName} (You)` : entry.displayName}
                          </span>
                          <span className={styles.rowXp}>{formatXp(entry.xp)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </>
              )}
            </div>

            {viewer === 'student' && board?.me && (
              <div className={styles.yourRank}>
                <div>
                  <p>Your rank</p>
                  <strong>
                    {board.me.hidden ? 'Hidden from this board' : rankLabel(board.me.rank)}
                    {' · '}
                    {formatXp(board.me.xp)}
                  </strong>
                </div>
                {board.me.hidden && <span className={styles.hiddenNote}>XP and trophies are unchanged.</span>}
              </div>
            )}

            {viewer === 'parent' && board?.child && (
              <div className={styles.yourRank}>
                <div>
                  <p>{board.child.displayName}&apos;s rank</p>
                  <strong>
                    {rankLabel(board.child.rank)} · {formatXp(board.child.xp)}
                  </strong>
                </div>
              </div>
            )}

            {viewer === 'teacher' && (
              <div className={styles.yourRank}>
                <div>
                  <p>Class view</p>
                  <strong>Teachers monitor authorised classes and do not compete.</strong>
                </div>
              </div>
            )}

            {viewer === 'student' && board && (
              <div className={`${styles.panel} ${styles.panelPad} ${styles.settings}`}>
                <p className={styles.panelTitle}>Leaderboard settings</p>
                <div className={styles.toggleList}>
                  {([
                    ['all', 'All Students', 'Appear on the platform-wide board.'],
                    ['year', 'My Year', 'Appear with students in your year group.'],
                    ['class', 'My Class', 'Appear with students in your class.'],
                  ] as const).map(([key, label, hint]) => {
                    const on = board.privacy[key];
                    return (
                      <div key={key} className={styles.toggleRow}>
                        <div className={styles.toggleCopy}>
                          {label}
                          <span>{hint}</span>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={on}
                          aria-label={label}
                          className={`${styles.switch} ${on ? styles.switchOn : ''}`}
                          onClick={() => vm.togglePrivacy(key)}
                          disabled={vm.saving}
                        >
                          <span className={styles.switchThumb} />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <p className={styles.hint}>
                  Friends only includes approved friends. Turning a board off hides you from that
                  list without changing XP, levels or trophies.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className={styles.notes}>
          <article className={styles.note}>
            <h3 className={styles.green}><IoShieldCheckmark /> Privacy and safety</h3>
            <p>
              Boards show an approved display name, avatar, rank and XP only. Email, passwords and
              private profile details stay off the leaderboard, and opt-outs are enforced on the server.
            </p>
          </article>
          <article className={styles.note}>
            <h3><IoPeople /> Parent and teacher controls</h3>
            <p>
              Parents and teachers can view authorised children or classes. They cannot earn XP,
              collect trophies, keep streaks or appear as ranked competitors.
            </p>
          </article>
          <article className={styles.note}>
            <h3><IoSparkles /> Student-only XP</h3>
            <p>
              Only student accounts earn XP and take part in the competition. Rankings use real
              Skill Quest totals, highest to lowest, with tied scores sharing a rank.
            </p>
          </article>
        </div>
      </div>
    </section>
  );
}
