import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  IoCopyOutline,
  IoEllipsisHorizontal,
  IoInformationCircleOutline,
  IoNotifications,
  IoPeople,
  IoSearchOutline,
  IoShareSocialOutline,
  IoTicket,
} from 'react-icons/io5';
import { ApiRequestError } from '../../../core/api';
import { cx } from '../../../ui/cx';
import {
  acceptFriendRequest,
  blockFriendship,
  copyText,
  declineFriendRequest,
  loadFriends,
  regenerateFriendCode,
  removeFriendship,
  sendFriendRequest,
  shareFriendCode,
  type FriendRow,
  type FriendsGraph,
} from '../friendsApi';
import styles from './FriendsPanel.module.css';

type Tab = 'friends' | 'requests' | 'add';

const EMPTY: FriendsGraph = {
  me: { displayName: '', friendCode: '', friendRequestsEnabled: true },
  friends: [],
  incoming: [],
  outgoing: [],
};

function avatarSrc(row: FriendRow) {
  return row.avatarUrl || '/images/profile-1.jpeg';
}

export function FriendsPanel({ onChange }: { onChange?: () => void }) {
  const [tab, setTab] = useState<Tab>('friends');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [menuId, setMenuId] = useState('');
  const [graph, setGraph] = useState<FriendsGraph>(EMPTY);

  const flash = (message: string, isError = false) => {
    setError(isError ? message : '');
    setNotice(isError ? '' : message);
    window.setTimeout(() => {
      setNotice('');
      setError('');
    }, 2800);
  };

  const refresh = useCallback(async () => {
    try {
      const next = await loadFriends();
      setGraph(next);
      onChange?.();
    } catch (err) {
      flash(err instanceof ApiRequestError ? err.message : 'Could not load friends.', true);
    }
  }, [onChange]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = async (work: () => Promise<void>, ok?: string) => {
    if (busy) return;
    setBusy(true);
    try {
      await work();
      await refresh();
      if (ok) flash(ok);
    } catch (err) {
      flash(err instanceof ApiRequestError ? err.message : 'That did not work.', true);
    } finally {
      setBusy(false);
    }
  };

  const onFind = (event: FormEvent) => {
    event.preventDefault();
    const value = query.trim();
    if (!value) {
      flash('Enter a username or friend code.', true);
      return;
    }
    void run(async () => {
      const result = await sendFriendRequest(value);
      setQuery('');
      if (result.status === 'accepted') flash(`You and ${result.peer.displayName} are now friends.`);
      else flash('Friend request sent.');
    });
  };

  const allowed = graph.me.friendRequestsEnabled !== false;

  const friendRows = (people: FriendRow[], withMenu: boolean) => (
    <ul className={styles.list}>
      {people.map((person) => (
        <li key={person.id} className={styles.row}>
          <img src={avatarSrc(person)} alt="" className={styles.avatar} />
          <span className={styles.name}>{person.displayName}</span>
          <span className={styles.xp}>{Number(person.xp || 0).toLocaleString()} XP</span>
          {withMenu ? (
            <div className={styles.menu}>
              <button
                type="button"
                className={styles.menuBtn}
                aria-label={`More for ${person.displayName}`}
                onClick={() => setMenuId((id) => (id === person.id ? '' : person.id))}
              >
                <IoEllipsisHorizontal />
              </button>
              {menuId === person.id ? (
                <ul className={styles.menuList}>
                  <li>
                    <button type="button" onClick={() => void run(async () => { await removeFriendship(person.id); setMenuId(''); }, `${person.displayName} was removed.`)}>
                      Remove
                    </button>
                  </li>
                  <li>
                    <button
                      type="button"
                      className={styles.danger}
                      onClick={() => void run(async () => { await blockFriendship(person.id); setMenuId(''); }, `${person.displayName} cannot send you further requests.`)}
                    >
                      Block
                    </button>
                  </li>
                </ul>
              ) : null}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );

  const requestRow = (person: FriendRow) => (
    <li key={person.id} className={styles.row}>
      <img src={avatarSrc(person)} alt="" className={styles.avatar} />
      <span className={styles.name}>{person.displayName}</span>
      <span className={styles.reqActions}>
        <button type="button" className={styles.decline} disabled={busy} onClick={() => void run(async () => { await declineFriendRequest(person.id); }, 'Request declined.')}>
          Decline
        </button>
        <button type="button" className={styles.accept} disabled={busy || !allowed} onClick={() => void run(async () => { await acceptFriendRequest(person.id); }, `${person.displayName} is now on your friends list.`)}>
          Accept
        </button>
      </span>
    </li>
  );

  const codeCard = (
    <section className={styles.codeCard} aria-labelledby="friend-code-title">
      <div className={styles.miniHead}>
        <span className={styles.miniIcon} aria-hidden>
          <IoTicket />
        </span>
        <div>
          <h3 className={styles.miniTitle} id="friend-code-title">Your friend code</h3>
          <p className={styles.miniLede}>Share this code with friends so they can add you.</p>
        </div>
      </div>
      <div className={styles.codeRow}>
        <p className={styles.codeValue}>{graph.me.friendCode || '—'}</p>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Copy friend code"
          onClick={() => void copyText(graph.me.friendCode).then((ok) => flash(ok ? 'Friend code copied.' : 'Could not copy the code.', !ok))}
        >
          <IoCopyOutline aria-hidden />
        </button>
        <button
          type="button"
          className={styles.iconBtn}
          aria-label="Share friend code"
          onClick={() => void shareFriendCode(graph.me.friendCode).then((result) => {
            if (result === 'copied') flash('Friend code copied.');
            if (result === 'failed') flash('Sharing unavailable — copy the code instead.', true);
          })}
        >
          <IoShareSocialOutline aria-hidden />
        </button>
      </div>
      <button
        type="button"
        className={styles.regen}
        onClick={() => void run(async () => { await regenerateFriendCode(); }, 'New friend code ready. The old one no longer works.')}
      >
        Get a new code
      </button>
    </section>
  );

  const requestsCard = (
    <section className={styles.requestsCard} aria-labelledby="friend-requests-title">
      <div className={styles.miniHead}>
        <span className={cx(styles.miniIcon, styles.miniIconOrange)} aria-hidden>
          <IoNotifications />
        </span>
        <h3 className={styles.miniTitle} id="friend-requests-title">
          Friend requests{graph.incoming.length ? ` (${graph.incoming.length})` : ''}
        </h3>
      </div>
      {graph.incoming.length ? <ul className={styles.list}>{graph.incoming.map(requestRow)}</ul> : (
        <p className={styles.miniLede}>No pending requests.</p>
      )}
    </section>
  );

  const noFriends = (
    <div className={styles.emptyState}>
      <span className={styles.emptyArt} aria-hidden>
        <svg viewBox="0 0 120 70" width="120" height="70">
          <path d="M28 58h66a18 18 0 0 0 0-36 26 26 0 0 0-50-6 20 20 0 0 0-16 42z" fill="#efeaff" />
          <circle cx="50" cy="34" r="8" fill="none" stroke="#8b5cf6" strokeWidth="3.5" />
          <path d="M36 54c2-8 8-12 14-12s12 4 14 12" fill="none" stroke="#8b5cf6" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="72" cy="36" r="7" fill="none" stroke="#a78bfa" strokeWidth="3.5" />
          <path d="M64 54c1-6 5-10 9-10s9 3 10 10" fill="none" stroke="#a78bfa" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M96 10l4-4M100 18h6M92 6V0" stroke="#f5b301" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </span>
      <strong>No friends yet</strong>
      <span>Add someone with their username or friend code to start learning together.</span>
    </div>
  );

  return (
    <section className={styles.card} aria-labelledby="friends-title">
      <div className={styles.head}>
        <span className={styles.icon} aria-hidden><IoPeople /></span>
        <div>
          <h2 className={styles.title} id="friends-title">Friends</h2>
          <p className={styles.lede}>Learn together. Challenge your friends.</p>
        </div>
      </div>

      <div className={styles.tabs} role="tablist" aria-label="Friends">
        <button type="button" className={styles.tab} role="tab" aria-selected={tab === 'friends'} onClick={() => setTab('friends')}>
          My Friends
        </button>
        <button type="button" className={styles.tab} role="tab" aria-selected={tab === 'requests'} onClick={() => setTab('requests')}>
          Requests{graph.incoming.length ? ` (${graph.incoming.length})` : ''}
        </button>
        <button type="button" className={styles.tab} role="tab" aria-selected={tab === 'add'} onClick={() => setTab('add')}>
          Add Friend
        </button>
      </div>

      {tab === 'add' || tab === 'friends' ? (
        <form onSubmit={onFind} className={styles.form}>
          <div className={styles.inputWrap}>
            <IoSearchOutline className={styles.inputIcon} aria-hidden />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Enter username or friend code…"
              className={styles.input}
              autoComplete="off"
              spellCheck={false}
              disabled={!allowed || busy}
              aria-label="Username or friend code"
            />
          </div>
          <button type="submit" className={styles.findBtn} disabled={!allowed || busy}>
            Send Request
          </button>
        </form>
      ) : null}

      {tab === 'friends' && (
        <>
          <div className={styles.pair}>
            {codeCard}
            {requestsCard}
          </div>
          {graph.friends.length ? friendRows(graph.friends, true) : noFriends}
        </>
      )}

      {tab === 'requests' && (
        graph.incoming.length ? <ul className={styles.list}>{graph.incoming.map(requestRow)}</ul> : (
          <p className={styles.empty}>No pending requests.</p>
        )
      )}

      {tab === 'add' && (
        <>
          <p className={styles.empty}>
            {allowed
              ? 'There is no public student list. Enter an exact username or friend code.'
              : 'A parent has turned off friend requests for this account.'}
          </p>
          {codeCard}
          {graph.outgoing.length ? (
            <ul className={styles.list}>
              {graph.outgoing.map((person) => (
                <li key={person.id} className={styles.row}>
                  <img src={avatarSrc(person)} alt="" className={styles.avatar} />
                  <span className={styles.name}>{person.displayName}</span>
                  <span className={styles.pending}>Pending</span>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      )}

      {notice ? <p className={`${styles.notice} ${styles.ok}`} role="status">{notice}</p> : null}
      {error ? <p className={`${styles.notice} ${styles.err}`} role="alert">{error}</p> : null}
      <p className={styles.privacy}>
        <IoInformationCircleOutline aria-hidden />
        Friendship uses display names and friend codes only — never real names, emails or schools.
      </p>
    </section>
  );
}
