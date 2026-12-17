import { FormEvent, useEffect, useState } from 'react';
import { IoLinkOutline, IoPeople } from 'react-icons/io5';
import { joinClassroom, listMyClassrooms, type ClassroomMembership } from '../../classrooms/api';
import styles from './JoinClassroomCard.module.css';

export function JoinClassroomCard() {
  const [code, setCode] = useState('');
  const [rooms, setRooms] = useState<ClassroomMembership[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [manageOpen, setManageOpen] = useState(false);

  const refresh = () => listMyClassrooms().then(setRooms).catch(() => {});

  useEffect(() => {
    void refresh();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await joinClassroom(trimmed);
      if (res.alreadyMember) {
        setNotice(`You are already in ${res.name}.`);
      } else {
        setNotice(`Joined ${res.name}.`);
      }
      setCode('');
      await refresh();
      setManageOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join that class.');
    } finally {
      setLoading(false);
    }
  };

  const showJoinForm = rooms.length === 0 || manageOpen;

  return (
    <section className={styles.section} aria-labelledby="join-class-title">
      <div className={styles.head}>
        <span className={styles.icon} aria-hidden>
          <IoPeople />
        </span>
        <div>
          <h2 className={styles.title} id="join-class-title">Join your class</h2>
          <p className={styles.lede}>
            Enter your class code to let your teacher see your progress and join your class leaderboard.
          </p>
        </div>
      </div>

      {rooms.length > 0 && !manageOpen ? (
        <>
          <ul className={styles.roomList}>
            {rooms.map((room) => (
              <li key={room.id} className={styles.room}>
                <span className={styles.roomName}>{room.name}</span>
                <span className={styles.roomMeta}>
                  Teacher: {room.teacherName ?? 'Teacher'}
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className={styles.manageBtn}
            onClick={() => setManageOpen(true)}
          >
            Manage classes
          </button>
        </>
      ) : null}

      {showJoinForm ? (
        <form onSubmit={submit} className={styles.form}>
          <div className={styles.inputWrap}>
            <IoLinkOutline className={styles.inputIcon} aria-hidden />
            <input
              id="class-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Enter class code…"
              maxLength={24}
              autoComplete="off"
              spellCheck={false}
              className={styles.input}
              aria-describedby={error ? 'join-class-error' : undefined}
            />
          </div>
          <button type="submit" disabled={loading} className={styles.joinBtn}>
            {loading ? 'Joining…' : 'Join'}
          </button>
        </form>
      ) : null}

      {error ? (
        <p id="join-class-error" className={`${styles.message} ${styles.error}`} role="alert">
          {error}
        </p>
      ) : null}
      {notice ? <p className={`${styles.message} ${styles.notice}`}>{notice}</p> : null}

      <p className={styles.privacy}>
        Joining links your learning progress to your teacher&apos;s class. Teachers cannot see your password
        or change your account settings.
      </p>
    </section>
  );
}
