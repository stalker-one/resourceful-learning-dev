import { useState } from 'react';
import { IoArrowBackOutline } from 'react-icons/io5';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { ApiRequestError } from '../../../core/api';
import { Button, ButtonLink } from '../../../ui/Button/Button';
import { Card } from '../../../ui/Card/Card';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';
import { PagePreview } from '../../../ui/PagePreview/PagePreview';
import { downloadWorksheetPdf, useWorksheet, useWorksheetHtml } from '../api';
import previewStyles from '../components/Preview.module.css';
import styles from '../components/Wizard.module.css';

export default function WorksheetPreviewPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<'worksheet' | 'answers' | null>(null);
  const [showing, setShowing] = useState<'worksheet' | 'answers'>('worksheet');

  const { data: worksheet, isLoading, error } = useWorksheet(id);
  // The printed page itself, not a second rendering of it: the same HTML the PDF is made from,
  // off the same template and stylesheet, so what is on screen is what comes out of the printer.
  //
  // How many pages it prints as comes with it, measured by the renderer. A browser applies
  // `@page` and the break rules only when it prints, so this HTML is one continuous strip on
  // screen and the preview cannot work its own pagination out — it has to be told (#298).
  const {
    data: printed,
    isLoading: printing,
    error: printFailure,
  } = useWorksheetHtml(id, showing === 'answers', { enabled: worksheet?.status === 'ready' });
  // Fetched rather than pointed at: an `iframe src` renders whatever comes back, so a worksheet
  // whose engine document has gone showed the teacher a raw `{"code":"NOT_FOUND"…}` envelope.
  const printError = printFailure
    ? printFailure instanceof ApiRequestError
      ? printFailure.message
      : 'The worksheet could not be shown.'
    : null;

  const download = async (answers: boolean) => {
    setDownloadError(null);
    setDownloading(answers ? 'answers' : 'worksheet');
    try {
      await downloadWorksheetPdf(id, answers);
    } catch (err) {
      setDownloadError(err instanceof ApiRequestError ? err.message : 'Download failed');
    } finally {
      setDownloading(null);
    }
  };

  const shell = (title: string, body: React.ReactNode) => (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>{title}</h1>
        <ButtonLink to="/worksheets" variant="ghost">My Worksheets</ButtonLink>
      </header>
      {body}
    </div>
  );

  if (isLoading) {
    return shell('Worksheet', <AppLoadingScreen variant="section" />);
  }

  if (error || !worksheet) {
    return shell('Worksheet', (
      <Card className={styles.errorBox} role="alert">
        <h2 className={styles.errorTitle}>Could not load this worksheet</h2>
        <p className={styles.errorMessage}>
          {error instanceof ApiRequestError ? error.message : 'It may have been deleted.'}
        </p>
        <div className={styles.nav}>
          <ButtonLink to="/worksheets" variant="secondary">Back to My Worksheets</ButtonLink>
        </div>
      </Card>
    ));
  }

  if (worksheet.status === 'queued' || worksheet.status === 'running') {
    return shell('Generating your worksheet…', (
      <Card className={styles.stack}>
        <ProgressBar label="Generating" />
        <p className={styles.hint}>
          Writing questions, checking every answer and laying out the page. This page updates on its own.
        </p>
      </Card>
    ));
  }

  if (worksheet.status === 'failed') {
    return shell('Generation failed', (
      <Card className={styles.errorBox} role="alert">
        <h2 className={styles.errorTitle}>{worksheet.error?.code ?? 'Something went wrong'}</h2>
        <p className={styles.errorMessage}>
          {worksheet.error?.message ?? 'The worksheet could not be generated.'}
        </p>
        <div className={styles.nav}>
          <Button variant="secondary" onClick={() => navigate('/worksheets/new?step=2')}>
            Try different options
          </Button>
          <ButtonLink to="/worksheets" variant="ghost">Back to My Worksheets</ButtonLink>
        </div>
      </Card>
    ));
  }

  if (!worksheet.document) {
    return shell('Worksheet', (
      <Card className={styles.errorBox} role="alert">
        <p className={styles.errorMessage}>This worksheet has no content to show.</p>
      </Card>
    ));
  }

  const document = worksheet.document;

  return (
    <div className={styles.page}>
      <Link to="/worksheets" className={styles.backLink}>
        <IoArrowBackOutline aria-hidden />
        Back to My Worksheets
      </Link>

      <header className={styles.header}>
        <div>
          {/* Which tool made this, above the sheet's own name: a teacher landing here from a
              link saw a worksheet title and nothing placing it (#308). */}
          <p className={styles.eyebrow}>Worksheet Builder</p>
          <h1 className={styles.title}>{document.title}</h1>
          {document.subtitle && <p className={styles.subtitle}>{document.subtitle}</p>}
        </div>
        <div className={previewStyles.actions}>
          <Button variant="ghost" onClick={() => navigate('/worksheets/new?step=2')}>Edit options</Button>
          <Button
            variant="secondary"
            loading={downloading === 'worksheet'}
            disabled={downloading !== null}
            onClick={() => void download(false)}
          >
            Download PDF
          </Button>
          <Button
            loading={downloading === 'answers'}
            disabled={downloading !== null}
            onClick={() => void download(true)}
          >
            With answers
          </Button>
        </div>
      </header>

      {downloadError && (
        <Card className={styles.errorBox} role="alert">
          <p className={styles.errorMessage}>{downloadError}</p>
        </Card>
      )}

      {printError && (
        <Card className={styles.errorBox} role="alert">
          <h2 className={styles.errorTitle}>Could not show this worksheet</h2>
          <p className={styles.errorMessage}>{printError}</p>
        </Card>
      )}

      <PagePreview
        html={printed?.html ?? ''}
        pages={printed?.pages ?? null}
        loading={printing}
        title={`${document.title} preview`}
        toolbar={
          <div role="group" aria-label="Show the worksheet or the answers">
            <Button
              size="sm"
              variant={showing === 'worksheet' ? 'secondary' : 'ghost'}
              aria-pressed={showing === 'worksheet'}
              onClick={() => setShowing('worksheet')}
            >
              Worksheet
            </Button>
            <Button
              size="sm"
              variant={showing === 'answers' ? 'secondary' : 'ghost'}
              aria-pressed={showing === 'answers'}
              onClick={() => setShowing('answers')}
            >
              Answers
            </Button>
          </div>
        }
      />
    </div>
  );
}
