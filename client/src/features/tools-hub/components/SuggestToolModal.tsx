import { useCallback, useEffect, useState } from 'react';
import {
  IoArrowUp,
  IoBulbOutline,
  IoChatbubbleOutline,
  IoChevronDownOutline,
  IoChevronForwardOutline,
  IoCheckmarkCircleOutline,
  IoConstructOutline,
  IoFlameOutline,
  IoGameControllerOutline,
  IoMusicalNotesOutline,
  IoTimeOutline,
  IoStarOutline,
} from 'react-icons/io5';
import { Modal, Button, cx } from '../../../ui';
import {
  listComments,
  listSuggestions,
  postComment,
  submitSuggestion,
  toggleUpvote,
  ToolSuggestionsError,
} from '../suggestions/api';
import type { SuggestionComment, SuggestionTab, ToolSuggestion } from '../suggestions/types';
import styles from './SuggestToolModal.module.css';

const MAX_BODY = 300;

const TAB_LABELS: { id: SuggestionTab; label: string; icon: typeof IoFlameOutline }[] = [
  { id: 'popular', label: 'Popular', icon: IoFlameOutline },
  { id: 'latest', label: 'Latest', icon: IoTimeOutline },
  { id: 'mine', label: 'My ideas', icon: IoStarOutline },
];

const STATUS_LABEL: Record<ToolSuggestion['status'], { text: string; className: string; icon: typeof IoTimeOutline }> = {
  pending: { text: 'Under review', className: styles.statusReview, icon: IoTimeOutline },
  under_review: { text: 'Under review', className: styles.statusReview, icon: IoTimeOutline },
  in_development: { text: 'In development', className: styles.statusDev, icon: IoConstructOutline },
  launched: { text: 'Launched', className: styles.statusLaunched, icon: IoCheckmarkCircleOutline },
  rejected: { text: 'Closed', className: styles.statusReview, icon: IoTimeOutline },
};

function categoryTag(category: ToolSuggestion['category']) {
  switch (category) {
    case 'games':
      return { label: 'Games', className: styles.tagGames, icon: IoGameControllerOutline };
    case 'study_tools':
      return { label: 'Study tools', className: styles.tagStudy, icon: IoTimeOutline };
    case 'creative':
      return { label: 'Creative', className: styles.tagCreative, icon: IoMusicalNotesOutline };
    default:
      return { label: 'Idea', className: styles.tagGeneral, icon: IoBulbOutline };
  }
}

type Props = {
  open: boolean;
  onClose: () => void;
  signedIn: boolean;
  onSignIn?: () => void;
};

export function SuggestToolModal({ open, onClose, signedIn, onSignIn }: Props) {
  const [tab, setTab] = useState<SuggestionTab>('popular');
  const [draft, setDraft] = useState('');
  const [items, setItems] = useState<ToolSuggestion[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingMsg, setPendingMsg] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [comments, setComments] = useState<Record<string, SuggestionComment[]>>({});
  const [commentDraft, setCommentDraft] = useState('');

  const load = useCallback(async (nextTab: SuggestionTab) => {
    setLoading(true);
    setError('');
    try {
      const res = await listSuggestions(nextTab);
      setItems(res.items);
      setHasMore(res.hasMore);
    } catch (err) {
      setError(err instanceof ToolSuggestionsError ? err.message : 'Could not load ideas.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void load(tab);
  }, [open, tab, load]);

  const onSubmit = async () => {
    const text = draft.trim();
    if (!text) return;
    if (!signedIn) {
      onSignIn?.();
      return;
    }
    setError('');
    try {
      const created = await submitSuggestion(text);
      setDraft('');
      if (created.status === 'pending') {
        setPendingMsg('Thanks — your idea is with our team for review. We will show it here once approved.');
      }
      setTab('mine');
      void load('mine');
    } catch (err) {
      setError(err instanceof ToolSuggestionsError ? err.message : 'Could not submit.');
    }
  };

  const onUpvote = async (id: string) => {
    if (!signedIn) {
      onSignIn?.();
      return;
    }
    try {
      const updated = await toggleUpvote(id);
      setItems((prev) => prev.map((row) => (row.id === id ? updated : row)));
    } catch (err) {
      setError(err instanceof ToolSuggestionsError ? err.message : 'Could not update vote.');
    }
  };

  const toggleComments = async (id: string) => {
    if (expanded === id) {
      setExpanded(null);
      return;
    }
    setExpanded(id);
    if (comments[id]) return;
    try {
      const res = await listComments(id);
      setComments((prev) => ({ ...prev, [id]: res.items }));
    } catch {
      setComments((prev) => ({ ...prev, [id]: [] }));
    }
  };

  const sendComment = async (id: string) => {
    const text = commentDraft.trim();
    if (!text || !signedIn) {
      if (!signedIn) onSignIn?.();
      return;
    }
    try {
      const row = await postComment(id, text);
      setComments((prev) => ({ ...prev, [id]: [...(prev[id] ?? []), row] }));
      setCommentDraft('');
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, commentCount: item.commentCount + 1 } : item)),
      );
    } catch (err) {
      setError(err instanceof ToolSuggestionsError ? err.message : 'Could not post comment.');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      className={styles.overlay}
      title={
        <div className={styles.header}>
          <span className={styles.headerIcon} aria-hidden>
            <IoBulbOutline />
          </span>
          <div className={styles.headerText}>
            <span>Help shape Resourceful Learning</span>
            <p className={styles.subtitle}>Got an idea? Tell us what you would love to see next.</p>
          </div>
        </div>
      }
    >
      <div className={styles.compose}>
        <label className="sr-only" htmlFor="tool-suggestion-draft">
          Your idea
        </label>
        <textarea
          id="tool-suggestion-draft"
          className={styles.textarea}
          placeholder="I'd love a tool that helps me…"
          maxLength={MAX_BODY}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <div className={styles.composeFoot}>
          <span className={styles.count}>
            {draft.length}/{MAX_BODY}
          </span>
          <Button
            type="button"
            className={styles.submitBtn}
            trailingIcon={<IoChevronForwardOutline aria-hidden />}
            onClick={() => void onSubmit()}
            disabled={!draft.trim()}
          >
            Submit idea
          </Button>
        </div>
        {pendingMsg ? <p className={styles.pendingNote}>{pendingMsg}</p> : null}
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
      </div>

      <ul className={styles.tabs} role="tablist" aria-label="Sort ideas">
        {TAB_LABELS.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={cx(styles.tab, tab === id && styles.tabOn)}
              onClick={() => setTab(id)}
            >
              <Icon aria-hidden />
              {label}
            </button>
          </li>
        ))}
      </ul>

      {tab === 'mine' && !signedIn ? (
        <p className={styles.hint}>Sign in to see ideas you have submitted.</p>
      ) : null}

      {loading ? <p className={styles.hint}>Loading ideas…</p> : null}

      {!loading && items.length === 0 && tab !== 'mine' ? (
        <p className={styles.empty}>No ideas yet — be the first to suggest one.</p>
      ) : null}

      {!loading && items.length === 0 && tab === 'mine' && signedIn ? (
        <p className={styles.empty}>You have not submitted any ideas yet.</p>
      ) : null}

      <div className={styles.list} role="tabpanel">
        {items.map((item) => {
          const status = STATUS_LABEL[item.status] ?? STATUS_LABEL.under_review;
          const StatusIcon = status.icon;
          const cat = categoryTag(item.category);
          const CatIcon = cat.icon;
          return (
            <article key={item.id} className={styles.row}>
              <button
                type="button"
                className={cx(styles.upvote, item.voted && styles.upvoteOn)}
                aria-pressed={item.voted}
                aria-label={`Upvote ${item.title}`}
                onClick={() => void onUpvote(item.id)}
              >
                <IoArrowUp aria-hidden />
                {item.upvotes}
              </button>
              <div className={styles.rowMain}>
                <h3 className={styles.rowTitle}>{item.title}</h3>
                <p className={styles.rowBody}>{item.body}</p>
                <div className={styles.rowMeta}>
                  <span className={cx(styles.tag, cat.className)}>
                    <CatIcon aria-hidden /> {cat.label}
                  </span>
                  <button type="button" className={styles.commentsBtn} onClick={() => void toggleComments(item.id)}>
                    <IoChatbubbleOutline aria-hidden />
                    {item.commentCount}
                  </button>
                </div>
                {expanded === item.id ? (
                  <div className={styles.comments}>
                    {(comments[item.id] ?? []).map((c) => (
                      <p key={c.id} className={styles.comment}>
                        <strong>{c.authorLabel}: </strong>
                        {c.body}
                      </p>
                    ))}
                    {signedIn ? (
                      <div className={styles.commentForm}>
                        <input
                          className={styles.commentInput}
                          placeholder="Add a comment"
                          value={commentDraft}
                          onChange={(e) => setCommentDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') void sendComment(item.id);
                          }}
                        />
                        <Button type="button" size="sm" variant="secondary" onClick={() => void sendComment(item.id)}>
                          Post
                        </Button>
                      </div>
                    ) : (
                      <p className={styles.hint}>Sign in to comment.</p>
                    )}
                  </div>
                ) : null}
              </div>
              <span className={cx(styles.status, status.className)}>
                <StatusIcon aria-hidden />
                {status.text}
              </span>
            </article>
          );
        })}
      </div>

      {hasMore ? (
        <button type="button" className={styles.moreLink} onClick={() => void load(tab)}>
          See more ideas
          <IoChevronDownOutline aria-hidden />
        </button>
      ) : null}
    </Modal>
  );
}
