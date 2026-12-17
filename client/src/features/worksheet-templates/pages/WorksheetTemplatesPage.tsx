import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  IoAddOutline,
  IoCopyOutline,
  IoCreateOutline,
  IoEyeOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { Badge, Button, Card, Input, Modal, Select, cx } from '../../../ui';
import { PagePreview } from '../../../ui/PagePreview/PagePreview';
import {
  deleteTemplate,
  duplicateTemplate,
  KEY_STAGE_LABELS,
  KEY_STAGES,
  listTemplates,
  previewTemplate,
  tidyOverrides,
  type WorksheetTemplateView,
} from '../api';
import styles from './TemplateList.module.css';

/**
 * Worksheet templates, listed (#240).
 *
 * This page used to be three things at once — a 14rem list of templates, the whole editor and a
 * live preview, side by side inside the admin console's reading column. It read as a narrow strip
 * on any real screen and there was nowhere to put the settings the design asks for. So the list
 * is now a page of its own, the width of the shell, and editing happens in the builder (#241).
 *
 * A row does the four things you want from a list: open it, look at it, copy it, throw it away.
 */

type Status = { tone: 'ok' | 'error'; message: string } | null;

/** The accent each key stage prints with, matching the engine's tokens (#192). */
const STAGE_ACCENT: Record<string, string> = {
  EYFS: '#d6336c',
  KS1: '#e8590c',
  KS2: '#2f9e44',
  KS3: '#2f6bb3',
  KS4: '#6d5efc',
  KS5: '#0b1220',
};

function coversLine(template: WorksheetTemplateView): string {
  const parts = [KEY_STAGE_LABELS[template.keyStage] ?? template.keyStage];
  parts.push(template.yearGroup || 'every year');
  parts.push(template.subjectId == null ? 'every subject' : `subject #${template.subjectId}`);
  return parts.join(' · ');
}

export default function WorksheetTemplatesPage() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<WorksheetTemplateView[]>([]);
  const [keyStage, setKeyStage] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [previewing, setPreviewing] = useState<WorksheetTemplateView | null>(null);
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewPages, setPreviewPages] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    const { items } = await listTemplates();
    setTemplates(items);
    setLoaded(true);
  }, []);

  useEffect(() => {
    refresh().catch((err: unknown) =>
      setStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Could not load templates',
      }),
    );
  }, [refresh]);

  // The preview is the real renderer against the sample sheet, so a row shows what it prints.
  useEffect(() => {
    if (!previewing) {
      setPreviewHtml('');
      setPreviewPages(null);
      return;
    }
    let cancelled = false;
    previewTemplate({
      keyStage: previewing.keyStage,
      overrides: tidyOverrides(previewing.overrides ?? {}),
      name: previewing.name,
    })
      .then((result) => {
        if (cancelled) return;
        setPreviewHtml(result.html);
        setPreviewPages(result.pages ?? null);
      })
      .catch(() => {
        if (cancelled) return;
        setPreviewHtml('');
        setPreviewPages(null);
      });
    return () => { cancelled = true; };
  }, [previewing]);

  const run = async (what: string, action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await refresh();
      setStatus({ tone: 'ok', message: what });
    } catch (err) {
      setStatus({
        tone: 'error',
        message: err instanceof Error ? err.message : 'That did not work',
      });
    } finally {
      setBusy(false);
    }
  };

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return templates
      .filter((template) => !keyStage || template.keyStage === keyStage)
      .filter((template) => !needle || template.name.toLowerCase().includes(needle))
      .sort((a, b) => a.keyStage.localeCompare(b.keyStage) || a.name.localeCompare(b.name));
  }, [templates, keyStage, query]);

  return (
    <AdminPage
      width="wide"
      title="Worksheet templates"
      description="How a printed worksheet looks for each key stage. Anything you leave alone keeps the default."
      actions={
        <Button leadingIcon={<IoAddOutline />} onClick={() => navigate('/admin/worksheet-templates/new')}>
          New template
        </Button>
      }
    >
      <div className={styles.filters}>
        <Select
          label="Key stage"
          value={keyStage}
          options={[
            { value: '', label: 'All key stages' },
            ...KEY_STAGES.map((code) => ({ value: code, label: KEY_STAGE_LABELS[code] ?? code })),
          ]}
          onChange={(event) => setKeyStage(event.target.value)}
        />
        <Input
          label="Search"
          type="search"
          placeholder="Search by name…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      {loaded && shown.length === 0 && (
        <Card padding="lg">
          <p className={styles.empty}>
            {templates.length === 0
              ? 'No templates yet. Create one and every new worksheet for its key stage will use it.'
              : 'No template matches that.'}
          </p>
        </Card>
      )}

      <ul className={styles.rows}>
        {shown.map((template) => (
          <li key={template.id}>
            <Card
              as="article"
              padding="none"
              className={styles.row}
              style={{ ['--row-accent' as string]: STAGE_ACCENT[template.keyStage] ?? '#2f6bb3' }}
            >
              <span className={styles.cover} aria-hidden>
                <span className={styles.coverBand} />
                <span className={styles.coverLine} />
                <span className={styles.coverLine} />
                <span className={styles.coverLine} />
                <span className={styles.coverLine} />
              </span>

              <div className={styles.main}>
                <h2 className={styles.name}>{template.name}</h2>
                <p className={styles.covers}>{coversLine(template)}</p>
                <div className={styles.badges}>
                  {template.schoolId === null ? (
                    <Badge tone="violet">Platform default</Badge>
                  ) : (
                    <Badge tone="info">School</Badge>
                  )}
                  {template.isDefault && <Badge tone="success">Default for this key stage</Badge>}
                  <Badge tone="neutral" outline>
                    v{template.version}
                  </Badge>
                </div>
              </div>

              <div className={styles.actions}>
                <Button
                  size="sm"
                  leadingIcon={<IoCreateOutline />}
                  onClick={() => navigate(`/admin/worksheet-templates/${template.id}`)}
                >
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  leadingIcon={<IoEyeOutline />}
                  onClick={() => setPreviewing(template)}
                >
                  Preview
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  leadingIcon={<IoCopyOutline />}
                  disabled={busy}
                  onClick={() => void run('Duplicated.', () => duplicateTemplate(template.id))}
                >
                  Duplicate
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leadingIcon={<IoTrashOutline />}
                  disabled={busy || template.schoolId === null}
                  onClick={() => void run('Deleted.', () => deleteTemplate(template.id))}
                >
                  Delete
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      {status && (
        <p className={cx(styles.status, status.tone === 'error' && styles.statusError)} role="status">
          {status.message}
        </p>
      )}

      <Modal
        open={previewing !== null}
        onClose={() => setPreviewing(null)}
        title={previewing ? `${previewing.name} — sample sheet` : 'Preview'}
        size="lg"
      >
        <PagePreview
          html={previewHtml}
          pages={previewPages}
          title="Template preview"
          loading={!previewHtml}
        />
      </Modal>
    </AdminPage>
  );
}
