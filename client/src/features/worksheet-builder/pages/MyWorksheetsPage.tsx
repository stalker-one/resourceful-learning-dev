import { useEffect, useMemo, useState } from 'react';
import {
  IoAddCircleOutline,
  IoCalendarOutline,
  IoCopyOutline,
  IoCreateOutline,
  IoDocumentTextOutline,
  IoDownloadOutline,
  IoLayersOutline,
  IoOpenOutline,
  IoRefreshOutline,
  IoSchoolOutline,
  IoSearchOutline,
  IoTrashOutline,
  IoWarningOutline,
} from 'react-icons/io5';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { ApiRequestError } from '../../../core/api';
import { createFetchLoader, type CurriculumOption } from '../../../core/curriculum';
import { Badge, type BadgeTone } from '../../../ui/Badge/Badge';
import { Button, ButtonLink } from '../../../ui/Button/Button';
import { Card } from '../../../ui/Card/Card';
import { EmptyState } from '../../../ui/EmptyState/EmptyState';
import { Select } from '../../../ui/Select/Select';
import { pieceState } from '../../../ui/pieceStatus';
import { ToolBanner } from '../../../ui/ToolBanner';
import { ToolBenefits, type ToolBenefit } from '../../../ui/ToolBanner/ToolBenefits';
import { downloadWorksheetPdf, useDeleteWorksheet, useRenameWorksheet, useWorksheetList } from '../api';
import { RowMenu } from '../components/RowMenu';
import { WorksheetCover } from '../components/WorksheetCover';
import styles from '../components/Wizard.module.css';
import listStyles from '../components/List.module.css';
import { builderLinkFor } from '../reuse';
import type { WorksheetListItem, WorksheetListQuery, WorksheetStatus } from '../types';

/** Why a teacher would open the list — the strip under the banner (#362). */
const BENEFITS: ToolBenefit[] = [
  { icon: IoSchoolOutline, title: 'Curriculum-aligned practice', text: 'Matches the year and subject' },
  { icon: IoLayersOutline, title: 'Three short steps', text: 'Pick, set options, generate' },
  { icon: IoDocumentTextOutline, title: 'Saved in one place', text: 'Come back to any sheet' },
  { icon: IoDownloadOutline, title: 'Ready to print or share', text: 'Download when it is ready' },
];

/* Five at a time: a long scroll of sheets buries the pagination and the filters above it. */
const PAGE_SIZE = 5;
const loader = createFetchLoader();

/*
 * The words and colours come from the kit now (#983): a worksheet and a flashcard deck are the
 * same kind of thing in a list, and they were describing their states in two vocabularies.
 */
const STATUS: Record<WorksheetStatus, { tone: BadgeTone; label: string }> = {
  queued: pieceState('queued'),
  running: pieceState('running'),
  ready: pieceState('ready'),
  failed: pieceState('failed'),
};

/**
 * The filters live in the URL, not in component state, so a reload — or a link sent to a
 * colleague — lands on the same list (#191). The server does the narrowing; this only decides
 * what to ask it for.
 */
function queryFromUrl(params: URLSearchParams): WorksheetListQuery {
  const page = Number(params.get('page'));
  const subjectId = Number(params.get('subjectId'));
  const status = params.get('status');
  return {
    scope: 'mine',
    limit: PAGE_SIZE,
    page: Number.isFinite(page) && page > 0 ? page : 1,
    subjectId: subjectId > 0 ? subjectId : undefined,
    yearGroup: params.get('yearGroup') || undefined,
    status: status && status in STATUS ? (status as WorksheetStatus) : undefined,
    q: params.get('q') || undefined,
  };
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function MyWorksheetsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = useMemo(() => queryFromUrl(params), [params]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<CurriculumOption<number>[]>([]);
  const [years, setYears] = useState<CurriculumOption<string>[]>([]);

  const { data, isLoading, error, refetch } = useWorksheetList(query);
  const deleteMutation = useDeleteWorksheet();
  const renameMutation = useRenameWorksheet();

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = Boolean(query.q || query.status || query.subjectId || query.yearGroup);

  // The filter lists come from the mirror, so they offer every subject and year the curriculum
  // has — not only the ones that happen to be on this page of results. A reply that is not a
  // list leaves the filter empty rather than taking the page down with it.
  useEffect(() => {
    const ac = new AbortController();
    const asOptions = <T,>(value: T[]): T[] => (Array.isArray(value) ? value : []);
    loader
      .listKeyStages(ac.signal)
      .then(async (stages) => {
        const perStage = await Promise.all(
          asOptions(stages).map((stage) => loader.listYears(stage.id, ac.signal)),
        );
        if (!ac.signal.aborted) setYears(perStage.flatMap(asOptions));
      })
      .catch(() => undefined);
    loader
      .listSubjects({}, ac.signal)
      .then((list) => { if (!ac.signal.aborted) setSubjects(asOptions(list)); })
      .catch(() => undefined);
    return () => ac.abort();
  }, []);

  const setFilter = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    setParams(next, { replace: true });
  };

  const goToPage = (page: number) => {
    const next = new URLSearchParams(params);
    next.set('page', String(page));
    setParams(next, { replace: true });
  };

  const download = async (id: string) => {
    setDownloadingId(id);
    try {
      await downloadWorksheetPdf(id, false);
    } finally {
      setDownloadingId(null);
    }
  };

  const rename = async (item: WorksheetListItem) => {
    const title = window.prompt('Name this worksheet', item.title ?? '');
    if (title === null) return;
    const trimmed = title.trim();
    if (!trimmed || trimmed === item.title) return;
    await renameMutation.mutateAsync({ id: item.id, title: trimmed }).catch(() => undefined);
  };

  const remove = async (item: WorksheetListItem) => {
    if (!window.confirm(`Delete "${item.title ?? 'this worksheet'}"? This cannot be undone.`)) return;
    await deleteMutation.mutateAsync(item.id).catch(() => undefined);
  };

  /** Duplicate and Edit both open the builder on this sheet's own choices — see `reuse.ts`. */
  const openBuilderFrom = (item: WorksheetListItem, step: 1 | 3) => {
    navigate(builderLinkFor(item, step));
  };

  return (
    <div className={styles.page}>
      {/* Pictured banner with clear left panel for type (#479). */}
      <ToolBanner
        className={styles.toolBanner}
        backTo="/tools"
        title="My"
        accent="Worksheets"
        subtitle="Everything you have generated, ready to print or share."
        image="/images/tools/new-worksheet-builder-banner.png"
        clearCopy
        footer={<ToolBenefits items={BENEFITS} />}
      />

      <div className={listStyles.toolbar}>
        <h2 className={listStyles.toolbarTitle}>Your worksheets</h2>
        <ButtonLink to="/worksheets/new" className={listStyles.createCta}>
          <IoAddCircleOutline aria-hidden />
          Create worksheet
        </ButtonLink>
      </div>

      <Card className={listStyles.filters}>
        <div className={listStyles.filter}>
          <span className={listStyles.filterIcon} aria-hidden><IoLayersOutline /></span>
          <Select
            label="Subject"
            value={query.subjectId ? String(query.subjectId) : ''}
            options={[
              { value: '', label: 'All subjects' },
              ...subjects.map((subject) => ({ value: String(subject.id), label: subject.name })),
            ]}
            onChange={(event) => setFilter('subjectId', event.target.value)}
          />
        </div>
        <div className={listStyles.filter}>
          <span className={listStyles.filterIcon} aria-hidden><IoSchoolOutline /></span>
          <Select
            label="Year group"
            value={query.yearGroup ?? ''}
            options={[
              { value: '', label: 'All years' },
              ...years.map((year) => ({ value: year.id, label: year.name })),
            ]}
            onChange={(event) => setFilter('yearGroup', event.target.value)}
          />
        </div>
        <div className={listStyles.filter}>
          <span className={listStyles.filterDot} aria-hidden />
          <Select
            label="Status"
            value={query.status ?? ''}
            options={[
              { value: '', label: 'Any status' },
              { value: 'ready', label: 'Ready' },
              { value: 'running', label: 'Generating' },
              { value: 'queued', label: 'Queued' },
              { value: 'failed', label: 'Failed' },
            ]}
            onChange={(event) => setFilter('status', event.target.value)}
          />
        </div>
        <label className={listStyles.search}>
          <span className={listStyles.srOnly}>Search by title or topic</span>
          <IoSearchOutline aria-hidden />
          <input
            type="search"
            placeholder="Search by title or topic…"
            value={query.q ?? ''}
            onChange={(event) => setFilter('q', event.target.value)}
          />
        </label>
      </Card>

      {error && (
        <Card className={styles.errorBox} role="alert">
          <h2 className={styles.errorTitle}>Could not load your worksheets</h2>
          <p className={styles.errorMessage}>
            {error instanceof ApiRequestError ? error.message : 'Please try again.'}
          </p>
          <div className={styles.nav}>
            <Button variant="secondary" onClick={() => void refetch()}>Retry</Button>
          </div>
        </Card>
      )}

      {isLoading && <AppLoadingScreen variant="section" />}

      {!isLoading && !error && items.length === 0 && (
        <EmptyState
          icon={<IoDocumentTextOutline />}
          title={filtered ? 'Nothing matches those filters' : 'No worksheets yet'}
          description={
            filtered
              ? 'Try a different subject, year, status or search.'
              : 'Build your first curriculum-aligned worksheet — it takes about a minute.'
          }
          action={filtered
            ? <Button variant="secondary" onClick={() => setParams(new URLSearchParams(), { replace: true })}>Clear filters</Button>
            : <ButtonLink to="/worksheets/new">Create worksheet</ButtonLink>}
        />
      )}

      {!isLoading && !error && items.length > 0 && (
        <>
          <ul className={listStyles.list}>
            {items.map((item) => {
              const status = STATUS[item.status];
              const failed = item.status === 'failed';
              return (
                <Card as="li" key={item.id} className={listStyles.row}>
                  {/*
                    Every worksheet carries a picture of itself, as the design has it (#236) — and
                    the picture is the topic's, not a letter (#973). The subject name comes from
                    the filter list the mirror already gave us; when it has not arrived the title
                    and topic still choose the motif on their own.
                  */}
                  <WorksheetCover
                    title={item.title}
                    keyStage={item.curriculum.keyStage}
                    topic={item.meta?.topic ?? item.subtitle}
                    subject={subjects.find((option) => option.id === item.curriculum.subjectId)?.name}
                    image={item.titleImage}
                    muted={item.status !== 'ready'}
                  />
                  <div className={listStyles.rowMain}>
                    <div className={listStyles.rowTitle}>
                      <strong>{item.title ?? 'Untitled worksheet'}</strong>
                      <Badge tone={status.tone}>{status.label}</Badge>
                    </div>
                    <p className={listStyles.rowMeta}>
                      {[item.curriculum.keyStage, item.curriculum.yearGroup].filter(Boolean).join(' · ')}
                    </p>
                    <p className={listStyles.rowFacts}>
                      {item.meta?.topic && <span className={listStyles.topicChip}>{item.meta.topic}</span>}
                      <span className={listStyles.rowDate}>
                        <IoCalendarOutline aria-hidden />
                        {formatDate(item.createdAt)}
                      </span>
                    </p>
                    {failed && item.error && (
                      <p className={listStyles.rowError}>
                        <IoWarningOutline aria-hidden />
                        {item.error.message}
                      </p>
                    )}
                  </div>
                  <div className={listStyles.actions}>
                    {item.status === 'ready' && (
                      <>
                        <ButtonLink to={`/worksheets/${item.id}`} variant="secondary" size="sm">
                          <IoOpenOutline aria-hidden />
                          Open
                        </ButtonLink>
                        <Button
                          size="sm"
                          loading={downloadingId === item.id}
                          onClick={() => void download(item.id)}
                        >
                          <IoDownloadOutline aria-hidden />
                          Download
                        </Button>
                      </>
                    )}
                    {(item.status === 'running' || item.status === 'queued') && (
                      <ButtonLink to={`/worksheets/${item.id}`} variant="secondary" size="sm">View progress</ButtonLink>
                    )}
                    {failed && (
                      <>
                        {/* Edit opens the same choices to change; Try again keeps them as they are. */}
                        <Button variant="secondary" size="sm" onClick={() => openBuilderFrom(item, 1)}>
                          <IoCreateOutline aria-hidden />
                          Edit
                        </Button>
                        <Button size="sm" onClick={() => openBuilderFrom(item, 3)}>
                          <IoRefreshOutline aria-hidden />
                          Try again
                        </Button>
                      </>
                    )}
                    <RowMenu
                      label={`More actions for ${item.title ?? 'this worksheet'}`}
                      items={[
                        {
                          id: 'rename',
                          label: 'Rename',
                          icon: <IoCreateOutline aria-hidden />,
                          onSelect: () => void rename(item),
                        },
                        {
                          id: 'duplicate',
                          label: 'Duplicate',
                          icon: <IoCopyOutline aria-hidden />,
                          onSelect: () => openBuilderFrom(item, 3),
                        },
                        {
                          id: 'delete',
                          label: 'Delete',
                          icon: <IoTrashOutline aria-hidden />,
                          danger: true,
                          onSelect: () => void remove(item),
                        },
                      ]}
                    />
                  </div>
                </Card>
              );
            })}
          </ul>

          {totalPages > 1 && (
            <div className={listStyles.pagination}>
              <Button
                variant="secondary"
                size="sm"
                disabled={(query.page ?? 1) === 1}
                onClick={() => goToPage((query.page ?? 1) - 1)}
              >
                Previous
              </Button>
              <span className={styles.hint}>{`Page ${query.page ?? 1} of ${totalPages} · ${total} total`}</span>
              <Button
                variant="secondary"
                size="sm"
                disabled={(query.page ?? 1) >= totalPages}
                onClick={() => goToPage((query.page ?? 1) + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
