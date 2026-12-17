import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoArrowBack, IoDownloadOutline, IoEaselOutline } from 'react-icons/io5';
import { saveBlob } from '../../../core/api';
import { exportLesson, fillLesson, lessonFile, listTemplates } from '../api';
import { formatLabel, withExtension } from '../formats';
import { AiSuggested, Button, Dialog, Loading, Notice } from '../kit';
import { errorText } from '../lib';
import { lessonFilename } from '../myLessonsLib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import { defaultFor, isBuiltIn, KIND_LABELS, layoutOf } from '../templatesLib';
import type { LessonFill, LessonFormat, LessonSummary, TemplateList } from '../types';
import d from './DownloadDialog.module.css';
import { FormatPicker } from './FormatPicker';
import { WordPreview } from './WordPreview';

/** The built-in slide deck: one option, whatever the Word layout (#1304). */
export const SLIDES_ID = 'builtin:slides';

/** The download's name in the template's own format: `title-date.pptx` for slides. */
const filenameFor = (lesson: LessonSummary, kind: 'docx' | 'pptx') => lessonFilename(lesson).replace(/\.docx$/, `.${kind}`);

type Option = { id: string; name: string; description: string; isDefault: boolean };

/** The templates a format can use: Word and PDF take the built-in layouts; slides the deck. */
function optionsFor(list: TemplateList, format: LessonFormat): { builtIn: Option[]; own: Array<Option & { shared: boolean }> } {
  const builtIn =
    format === 'pptx'
      ? [{ id: SLIDES_ID, name: 'LessonStudio slides', description: 'A title slide, today’s learning, one slide per part of the lesson, and the exit ticket.', isDefault: !list.slidesDefaultId }]
      : list.builtIn.map((item) => ({ id: item.id, name: item.name, description: item.description, isDefault: list.defaultId === item.id }));
  const own =
    format === 'pdf'
      ? []
      : list.templates
          .filter((item) => item.status === 'ready' && item.kind === format)
          .map((item) => ({ id: item.id, name: item.name, description: KIND_LABELS[item.kind], isDefault: defaultFor(list, item.kind) === item.id, shared: !item.mine }));
  return { builtIn, own };
}

/** The first choice for a format: the teacher's default where it fits, else the first option. */
function firstChoice(list: TemplateList, format: LessonFormat): string {
  const { builtIn, own } = optionsFor(list, format);
  const all = [...builtIn, ...own];
  return all.find((item) => item.isDefault)?.id ?? (format === 'pptx' ? SLIDES_ID : 'builtin:detailed');
}

/** A PDF in the browser's own viewer, from the file the button saves. */
function PdfPreview({ file, label }: { file: Blob; label: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return url ? <iframe className={d.pdf} src={url} title={label} /> : <Loading label="Opening the PDF" lines={3} />;
}

/**
 * Download a lesson (slide 33) in two steps (#1303, #1304). Step 1: the format (Word, PowerPoint
 * or PDF, opening on the one chosen while planning) and the template. Step 2: the very file the
 * button saves, a Word page or the PDF in the browser's viewer; slides cannot be shown in a
 * browser, so they download from there. A school's own template is filled first, so the teacher
 * can check and edit every part (and the AI-suggested standards) before the file is made.
 */
export function DownloadDialog({ lesson, onClose, onDone }: { lesson: LessonSummary | null; onClose: () => void; onDone: (message: string) => void }) {
  const [list, setList] = useState<TemplateList | null>(null);
  const [format, setFormat] = useState<LessonFormat>('docx');
  const [choice, setChoice] = useState('');
  const [fill, setFill] = useState<LessonFill | null>(null);
  const [file, setFile] = useState<{ blob: Blob; name: string; format: LessonFormat } | null>(null);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const group = useId();

  useEffect(() => {
    setFill(null);
    setFile(null);
    setError('');
    setBusy(false);
    if (!lesson) return undefined;
    const wanted = lesson.outputFormat ?? 'docx';
    setFormat(wanted);
    let live = true;
    listTemplates()
      .then((found) => {
        if (!live) return;
        setList(found);
        setChoice(firstChoice(found, wanted));
      })
      .catch((err: unknown) => {
        if (live) setError(errorText(err, 'We could not load your templates.'));
      });
    return () => {
      live = false;
    };
  }, [lesson]);

  const options = list ? optionsFor(list, format) : { builtIn: [], own: [] };
  const chosen = options.own.find((item) => item.id === choice);

  const pickFormat = (next: LessonFormat) => {
    setFormat(next);
    if (list) setChoice(firstChoice(list, next));
  };

  const next = async () => {
    if (!lesson) return;
    setBusy(true);
    setError('');
    try {
      if (isBuiltIn(choice)) {
        const name = options.builtIn.find((item) => item.id === choice)?.name ?? formatLabel(format);
        const layout = choice === SLIDES_ID ? undefined : layoutOf(choice);
        setFile({ blob: await lessonFile(lesson.id, layout, format), name, format });
        setBusy(false);
        return;
      }
      const filled = await fillLesson(lesson.id, choice);
      setFill(filled);
      setTexts(Object.fromEntries(filled.values.map((value) => [value.id, value.text])));
      setBusy(false);
    } catch (err) {
      setError(errorText(err, 'We could not prepare the download. Please try again.'));
      setBusy(false);
    }
  };

  const download = async () => {
    if (!lesson || !fill) return;
    setBusy(true);
    setError('');
    try {
      await exportLesson(
        lesson.id,
        fill.template.id,
        { values: fill.values.map((value) => ({ id: value.id, text: texts[value.id] ?? value.text })), copies: fill.copies },
        filenameFor(lesson, fill.template.kind),
      );
      onDone(`“${lesson.title}” downloaded in ${fill.template.name}.`);
    } catch (err) {
      setError(errorText(err, 'We could not make the file. Please try again.'));
      setBusy(false);
    }
  };

  const save = () => {
    if (!lesson || !file) return;
    saveBlob(file.blob, withExtension(lessonFilename(lesson), file.format));
    const as = file.format === 'pptx' ? 'PowerPoint slides' : file.format === 'pdf' ? `a PDF of the ${file.name}` : `a ${file.name}`;
    onDone(`“${lesson.title}” downloaded as ${as}.`);
  };

  const saveLabel = file?.format === 'pptx' ? 'Download PowerPoint' : file?.format === 'pdf' ? 'Download PDF' : 'Download Word file';

  const footer = file ? (
    <>
      <Button variant="ghost" onClick={() => setFile(null)} icon={<IoArrowBack />}>
        Choose another
      </Button>
      <Button onClick={save} icon={<IoDownloadOutline />}>
        {saveLabel}
      </Button>
    </>
  ) : fill ? (
    <>
      <Button variant="ghost" onClick={() => setFill(null)} disabled={busy} icon={<IoArrowBack />}>
        Choose another
      </Button>
      <Button onClick={download} disabled={busy} icon={<IoDownloadOutline />}>
        {busy ? 'Making the file…' : `Download ${KIND_LABELS[fill.template.kind]}`}
      </Button>
    </>
  ) : (
    <>
      <Button variant="ghost" onClick={onClose} disabled={busy}>
        Cancel
      </Button>
      <Button onClick={next} disabled={busy || !list} icon={chosen ? undefined : <IoDownloadOutline />}>
        {busy ? (chosen ? 'Filling your template…' : 'Making the file…') : chosen ? 'Next: fill and check' : 'Next: check the file'}
      </Button>
    </>
  );

  const fileLabel = `${lesson?.title ?? 'Lesson'} in ${file?.name ?? ''}`;

  return (
    <Dialog
      title={file ? `Check ${file.name}` : fill ? `Check ${fill.template.name}` : 'Download lesson'}
      open={Boolean(lesson)}
      onClose={busy ? () => undefined : onClose}
      icon={<IoDownloadOutline aria-hidden="true" />}
      footer={footer}
      wide={Boolean(fill || file)}
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!list && !error ? <Loading label="Loading templates" lines={2} /> : null}
      {list && !fill && !file ? (
        <div className={d.choices}>
          <p className={d.lead}>
            <span className={d.step}>Step 1 of 2</span> Download <strong>{lesson?.title}</strong>
          </p>
          <FormatPicker legend="As" value={format} onChange={pickFormat} disabled={busy} />
          <fieldset className={d.choices}>
            <legend className={d.legend}>In</legend>
            <p className={d.group}>{format === 'pptx' ? 'Built-in slides' : format === 'pdf' ? 'Built-in templates (PDF)' : 'Built-in templates (Word)'}</p>
            {options.builtIn.map((item) => (
              <label key={item.id} className={d.choice}>
                <input type="radio" name={group} value={item.id} checked={choice === item.id} onChange={() => setChoice(item.id)} disabled={busy} />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.description}</small>
                </span>
                {item.isDefault && format !== 'pptx' ? <span className={`${s.chip} ${s.chipReady}`}>Default</span> : null}
              </label>
            ))}
            {options.own.length ? <p className={d.group}>Your school’s templates</p> : null}
            {options.own.map((item) => (
              <label key={item.id} className={d.choice}>
                <input type="radio" name={group} value={item.id} checked={choice === item.id} onChange={() => setChoice(item.id)} disabled={busy} />
                <span>
                  <strong>{item.name}</strong>
                  <small>
                    {item.description}
                    {item.shared ? ' · shared by your school' : ''}
                  </small>
                </span>
                {item.isDefault ? <span className={`${s.chip} ${s.chipReady}`}>Default</span> : null}
              </label>
            ))}
            <p className={d.more}>
              {format === 'pdf' ? 'Your school’s templates download as Word or PowerPoint. ' : null}
              <Link to={studioPath('templates')}>Upload or manage templates</Link>
            </p>
          </fieldset>
          {busy && chosen ? (
            <p className={d.more} role="status">
              Writing the lesson into {chosen.name}. This usually takes under a minute.
            </p>
          ) : null}
        </div>
      ) : null}
      {file ? (
        <div className={d.check}>
          <p className={d.lead}>
            <span className={d.step}>Step 2 of 2</span>
            {file.format === 'pptx'
              ? 'Your slides are ready. A browser cannot show PowerPoint, so download them to open in PowerPoint, Keynote or Google Slides.'
              : file.format === 'pdf'
                ? 'This is the PDF exactly as it downloads. Check it, then download it; it opens on any computer or phone.'
                : 'This is the file exactly as it downloads. Check it, then download it; it opens in Word, Google Docs or Pages.'}
          </p>
          {file.format === 'docx' ? <WordPreview file={file.blob} label={fileLabel} /> : null}
          {file.format === 'pdf' ? <PdfPreview file={file.blob} label={fileLabel} /> : null}
          {file.format === 'pptx' ? (
            <div className={d.slides} role="status">
              <IoEaselOutline aria-hidden="true" />
              <span>
                <strong>{withExtension(lesson ? lessonFilename(lesson) : 'lesson.docx', 'pptx')}</strong>
                <small>A title slide, today’s learning, one slide per part of the lesson, and the exit ticket. The teacher script is in the speaker notes.</small>
              </span>
            </div>
          ) : null}
        </div>
      ) : null}
      {fill ? (
        <div className={d.check}>
          <p className={d.lead}>
            <span className={d.step}>Step 2 of 2</span> Check each part before you download. Your edits go into the file; the lesson itself is not
            changed.
          </p>
          {fill.issues.length ? (
            <Notice>
              <ul className={d.issues}>
                {fill.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </Notice>
          ) : null}
          <ul className={d.values} aria-label="Parts of the template">
            {fill.values.map((value) => (
              <li key={value.id} className={d.value}>
                <label htmlFor={`${group}-${value.id}`} className={d.valueLabel}>
                  {value.label}
                  {value.slide ? <small> · Slide {value.slide}</small> : null}
                  {value.copy ? <small> · extra slide</small> : null}
                </label>
                {value.aiSuggested ? <AiSuggested /> : null}
                <textarea
                  id={`${group}-${value.id}`}
                  className={s.textarea}
                  rows={Math.min(6, Math.max(1, Math.ceil((texts[value.id] ?? '').length / 70)))}
                  value={texts[value.id] ?? ''}
                  maxLength={4000}
                  onChange={(event) => setTexts((current) => ({ ...current, [value.id]: event.target.value }))}
                  disabled={busy}
                />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Dialog>
  );
}
