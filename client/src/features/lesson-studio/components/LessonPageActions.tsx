import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IoArchiveOutline,
  IoChatbubbleEllipsesOutline,
  IoCopyOutline,
  IoDownloadOutline,
  IoGitCompareOutline,
  IoRefreshOutline,
  IoStar,
  IoStarOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { deleteLesson, duplicateLesson } from '../api';
import { Button } from '../kit';
import { errorText } from '../lib';
import { studioPath } from '../shell/nav';
import type { ClassView, EvaluationRow, LessonPatch, LessonView } from '../types';
import { DownloadDialog } from './DownloadDialog';
import { AdaptDialog, DeleteLessonDialog } from './LessonDialogs';
import { ReflectionDialog } from './ReflectionDialog';
import { RowMenu, type RowMenuItem } from './RowMenu';

const planPath = (id: string) => studioPath(`lessons/${id}/plan`);

/**
 * The lesson page's own copy of the My Lessons row actions (#1303): Download as a button, and
 * Duplicate, Adapt, teaching feedback, favourite, Archive and Delete in "More actions". Unsaved
 * edits are saved first, so a copy or a download always has the latest version.
 */
export function LessonPageActions({
  lesson,
  classes,
  flush,
  onUpdate,
  onReflected,
  onMessage,
  onError,
}: {
  lesson: LessonView;
  classes: ClassView[];
  /** Saves any pending edits; false when the save failed. */
  flush: () => Promise<boolean>;
  /** Changes the lesson the way the planner does (shown at once, autosaved). */
  onUpdate: (patch: LessonPatch) => void;
  onReflected: (row: EvaluationRow) => void;
  onMessage: (message: string) => void;
  onError: (message: string) => void;
}) {
  const navigate = useNavigate();
  const [downloading, setDownloading] = useState(false);
  const [adapting, setAdapting] = useState(false);
  const [reflecting, setReflecting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const title = lesson.title || 'Untitled lesson';

  const saved = async () => {
    onError('');
    onMessage('');
    if (await flush()) return true;
    onError('Your latest changes are not saved yet. Please try again.');
    return false;
  };

  const duplicate = async () => {
    if (!(await saved())) return;
    try {
      const copy = await duplicateLesson(lesson.id);
      navigate(planPath(copy.id));
      onMessage(`You are now editing “${copy.title}”, a copy in your drafts.`);
    } catch (err) {
      onError(errorText(err, 'We could not duplicate this lesson.'));
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await deleteLesson(lesson.id);
      navigate(studioPath('lessons'));
    } catch (err) {
      onError(errorText(err, 'We could not delete this lesson.'));
      setBusy(false);
      setDeleting(false);
    }
  };

  const items: RowMenuItem[] = [
    { key: 'duplicate', label: 'Duplicate', icon: <IoCopyOutline />, onSelect: () => void duplicate() },
    { key: 'adapt', label: 'Adapt for another class', icon: <IoGitCompareOutline />, onSelect: () => void saved().then((ok) => ok && setAdapting(true)) },
    {
      key: 'reflect',
      label: lesson.evaluated ? 'Edit teaching feedback' : 'Record teaching feedback',
      icon: <IoChatbubbleEllipsesOutline />,
      onSelect: () => setReflecting(true),
    },
    {
      key: 'favourite',
      label: lesson.favourite ? 'Remove from favourites' : 'Add to favourites',
      icon: lesson.favourite ? <IoStar /> : <IoStarOutline />,
      onSelect: () => {
        onUpdate({ favourite: !lesson.favourite });
        onMessage(lesson.favourite ? `“${title}” is out of your favourites.` : `“${title}” is in your favourites.`);
      },
    },
    {
      key: 'archive',
      label: lesson.archived ? 'Restore' : 'Archive',
      icon: lesson.archived ? <IoRefreshOutline /> : <IoArchiveOutline />,
      onSelect: () => {
        onUpdate({ archived: !lesson.archived });
        onMessage(lesson.archived ? `“${title}” is back in your lessons.` : `“${title}” is archived. Find it under Archived in My Lessons.`);
      },
    },
    { key: 'delete', label: 'Delete', icon: <IoTrashOutline />, danger: true, onSelect: () => setDeleting(true) },
  ];

  return (
    <>
      <Button variant="outline" icon={<IoDownloadOutline aria-hidden="true" />} onClick={() => void saved().then((ok) => ok && setDownloading(true))}>
        Download
      </Button>
      <RowMenu label={`More actions for ${title}`} items={items} />

      <DownloadDialog
        lesson={downloading ? { ...lesson, title } : null}
        onClose={() => setDownloading(false)}
        onDone={(done) => {
          setDownloading(false);
          onMessage(done);
        }}
      />
      <AdaptDialog
        lesson={adapting ? lesson : null}
        classes={classes}
        onClose={() => setAdapting(false)}
        onAdapted={(adapted) => {
          setAdapting(false);
          navigate(planPath(adapted.id));
          onMessage(`You are now editing “${adapted.title}”, adapted from “${title}”.`);
        }}
      />
      <ReflectionDialog
        lesson={reflecting ? { id: lesson.id, title, className: lesson.className, evaluation: lesson.evaluation } : null}
        onClose={() => setReflecting(false)}
        onSaved={(row) => {
          setReflecting(false);
          onReflected(row);
          onMessage(`Reflection saved for “${row.title}”.`);
        }}
      />
      <DeleteLessonDialog lesson={deleting ? { title } : null} busy={busy} onCancel={() => setDeleting(false)} onConfirm={() => void remove()} />
    </>
  );
}
