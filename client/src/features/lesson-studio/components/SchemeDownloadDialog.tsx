import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoCloudDownloadOutline } from 'react-icons/io5';
import { downloadScheme, listSolTemplates } from '../api';
import { Button, Dialog, Loading, Notice } from '../kit';
import { errorText } from '../lib';
import { schemeFilename } from '../schemesLib';
import { studioPath } from '../shell/nav';
import { solSummary } from '../templatesLib';
import type { SolTemplate } from '../types';
import d from './SchemeDownloadDialog.module.css';

/**
 * A scheme as Word (#1267): the standard layout (a table a row a week), or one of the teacher's
 * own SOL templates, filled week by week. Mount it only while open.
 */
export function SchemeDownloadDialog({
  schemeId,
  title,
  templateId = '',
  onClose,
  onDone,
}: {
  schemeId: string;
  title: string;
  /** The SOL template the scheme's headings came from (#1320): chosen first when it still exists. */
  templateId?: string;
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [templates, setTemplates] = useState<SolTemplate[] | null>(null);
  const [choice, setChoice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    listSolTemplates()
      .then((found) => {
        if (!live) return;
        setTemplates(found);
        if (templateId && found.some((item) => item.id === templateId)) setChoice(templateId);
      })
      .catch(() => live && setTemplates([]));
    return () => {
      live = false;
    };
  }, [templateId]);

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      await downloadScheme(schemeId, choice, schemeFilename(title));
      const chosen = templates?.find((item) => item.id === choice);
      onDone(chosen ? `Downloaded in “${chosen.name}”.` : 'Downloaded in the standard layout.');
    } catch (err) {
      setError(errorText(err, 'We could not make the Word file.'));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Download as Word"
      open
      onClose={onClose}
      icon={<IoCloudDownloadOutline aria-hidden="true" />}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={download} disabled={busy || !templates} icon={<IoCloudDownloadOutline />}>
            {busy ? 'Making the file…' : 'Download'}
          </Button>
        </>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!templates ? (
        <Loading label="Loading your SOL templates" />
      ) : (
        <fieldset className={d.choices}>
          <legend className={d.legend}>Layout</legend>
          <label className={d.choice}>
            <input type="radio" name="ls-scheme-layout" checked={choice === ''} onChange={() => setChoice('')} />
            <span>
              <strong>Standard layout</strong>
              <span className={d.hint}>A landscape table, a row a week: unit and topic, objective, lessons, assessment, support and standards.</span>
            </span>
          </label>
          {templates.map((template) => (
            <label key={template.id} className={d.choice}>
              <input type="radio" name="ls-scheme-layout" checked={choice === template.id} onChange={() => setChoice(template.id)} />
              <span>
                <strong>{template.name}</strong>
                <span className={d.hint}>Your SOL template. {solSummary(template)}</span>
              </span>
            </label>
          ))}
          {templates.length ? null : (
            <p className={d.hint}>
              Your school has its own SOL? Upload it in <Link to={studioPath('templates')}>Templates</Link> and your schemes download into it.
            </p>
          )}
        </fieldset>
      )}
    </Dialog>
  );
}
