import { useEffect, useId, useState } from 'react';
import { IoDownloadOutline, IoEyeOutline } from 'react-icons/io5';
import { saveBlob } from '../../../core/api';
import { exportLessonFile, fillLesson, lessonFile, listTemplates } from '../api';
import { Button, Dialog, Loading, Notice } from '../kit';
import { errorText } from '../lib';
import { lessonFilename } from '../myLessonsLib';
import s from '../styles/studio.module.css';
import { isBuiltIn, layoutOf } from '../templatesLib';
import type { LessonFill, LessonSummary, TemplateList, TemplateOutline } from '../types';
import { OutlinePage } from './TemplatePreview';
import p from './TemplatePreview.module.css';
import { WordPreview } from './WordPreview';

/** A school template filled with the lesson, read as headings and their text. */
const outlineOfFill = (fill: LessonFill): TemplateOutline => ({
  blocks: fill.values.flatMap((value) => [
    { kind: 'heading' as const, text: value.label, level: 2, rows: [] },
    { kind: 'paragraph' as const, text: value.text || '—', level: 0, rows: [] },
  ]),
  truncated: false,
});

/** What the view shows: the Word file itself, or (slides) the words that go on them. */
type Shown = { kind: 'file'; file: Blob; filename: string; name: string } | { kind: 'outline'; outline: TemplateOutline };

/**
 * Template view (#1285, #1303): the saved lesson in one of the teacher's templates, on the page.
 * For Word templates it is the very file the download saves, drawn as Word lays it out, so the
 * teacher reads it here and downloads only if they want a copy. PowerPoint templates show the
 * words that go on each slide.
 */
export function LessonTemplateView({
  lesson,
  onClose,
  onDownload,
}: {
  lesson: Pick<LessonSummary, 'id' | 'title' | 'date'> | null;
  onClose: () => void;
  /** Offered for slides: download the lesson in a template. */
  onDownload?: () => void;
}) {
  const id = useId();
  const [list, setList] = useState<TemplateList | null>(null);
  const [choice, setChoice] = useState('');
  const [shown, setShown] = useState<Shown | null>(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  useEffect(() => {
    setList(null);
    setChoice('');
    setError('');
    if (!lesson) return undefined;
    let live = true;
    listTemplates()
      .then((found) => {
        if (!live) return;
        setList(found);
        const usable = [...found.builtIn.map((item) => item.id), ...found.templates.filter((item) => item.status === 'ready').map((item) => item.id)];
        setChoice(usable.includes(found.defaultId) ? found.defaultId : 'builtin:detailed');
      })
      .catch((err: unknown) => live && setError(errorText(err, 'We could not load your templates.')));
    return () => {
      live = false;
    };
  }, [lesson]);

  useEffect(() => {
    setShown(null);
    setSaved('');
    if (!lesson || !choice || !list) return undefined;
    let live = true;
    setError('');
    const filename = lessonFilename(lesson);
    const load = async (): Promise<Shown> => {
      if (isBuiltIn(choice)) {
        const name = list.builtIn.find((item) => item.id === choice)?.name ?? 'Word';
        return { kind: 'file', file: await lessonFile(lesson.id, layoutOf(choice)), filename, name };
      }
      const fill = await fillLesson(lesson.id, choice);
      if (fill.template.kind !== 'docx') return { kind: 'outline', outline: outlineOfFill(fill) };
      const file = await exportLessonFile(lesson.id, choice, { values: fill.values.map(({ id: part, text }) => ({ id: part, text })), copies: fill.copies });
      return { kind: 'file', file, filename, name: fill.template.name };
    };
    load()
      .then((found) => live && setShown(found))
      .catch((err: unknown) => live && setError(errorText(err, 'We could not show the lesson in that template.')));
    return () => {
      live = false;
    };
  }, [lesson, choice, list]);

  const ready = list?.templates.filter((item) => item.status === 'ready') ?? [];
  const own = Boolean(choice) && !isBuiltIn(choice);

  const save = () => {
    if (shown?.kind !== 'file') return;
    saveBlob(shown.file, shown.filename);
    setSaved(`Saved as ${shown.filename} in your Downloads folder. You can keep reading it here.`);
  };

  return (
    <Dialog
      title={lesson ? `Template view: ${lesson.title}` : 'Template view'}
      open={Boolean(lesson)}
      onClose={onClose}
      wide
      icon={<IoEyeOutline aria-hidden="true" />}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          {shown?.kind === 'file' ? (
            <Button onClick={save} icon={<IoDownloadOutline aria-hidden="true" />}>
              Download this Word file
            </Button>
          ) : onDownload && shown ? (
            <Button onClick={onDownload} icon={<IoDownloadOutline aria-hidden="true" />}>
              Download
            </Button>
          ) : null}
        </>
      }
    >
      {list ? (
        <div className={p.intro}>
          <label className={s.label} htmlFor={`${id}-template`}>
            Template
          </label>
          <select id={`${id}-template`} className={s.select} value={choice} onChange={(event) => setChoice(event.target.value)}>
            <optgroup label="Built-in templates">
              {list.builtIn.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                  {list.defaultId === item.id ? ' (default)' : ''}
                </option>
              ))}
            </optgroup>
            {ready.length ? (
              <optgroup label="Your school’s templates">
                {ready.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                    {list.defaultId === item.id ? ' (default)' : ''}
                  </option>
                ))}
              </optgroup>
            ) : null}
          </select>
          <span className={s.hint}>
            {shown?.kind === 'outline'
              ? 'The words that go on each slide. Download the PowerPoint to see the slides’ design.'
              : 'This is the Word file exactly as it downloads, so what you see here is what opens in Word.'}
          </span>
        </div>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {saved ? <Notice>{saved}</Notice> : null}
      {!shown && !error ? <Loading label={own ? 'Writing the lesson into your template' : 'Loading the template view'} /> : null}
      {shown?.kind === 'file' ? <WordPreview file={shown.file} label={`${lesson?.title ?? 'Lesson'} in ${shown.name}`} /> : null}
      {shown?.kind === 'outline' ? <OutlinePage outline={shown.outline} /> : null}
    </Dialog>
  );
}
