import { useEffect, useState, type CSSProperties } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import {
  IoCloudUploadOutline,
  IoPeopleOutline,
  IoServerOutline,
  IoSparklesOutline,
} from 'react-icons/io5';
import { getAdminMetrics } from '../../../utils/api.js';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { useAdminAuth } from '../hooks/useAdminAuth';
import { DASHBOARD_TAB_REDIRECTS } from '../utils';
import styles from './DashboardPage.module.css';

type PopularResource = {
  _id?: string;
  id?: string;
  title?: string;
  type?: string;
  subject?: string;
  createdAt?: string;
};

type Metrics = {
  users: number;
  uploads: number;
  storageBytes: number;
  popular?: PopularResource[];
};

const STORAGE_CAP_BYTES = 1024 * 1024 * 1024;

const QUICK_LINKS = [
  { to: '/admin/users', label: 'Users & roles', hint: 'Accounts and access' },
  { to: '/admin/content', label: 'Content Manager', hint: 'Curriculum tree' },
  { to: '/admin/resources', label: 'Resources', hint: 'Files and media' },
  { to: '/admin/mistake-reports', label: 'Mistake Reports', hint: 'Learner feedback' },
  { to: '/admin/past-papers', label: 'Past Papers', hint: 'Exam materials' },
  { to: '/admin/site-settings', label: 'Site Settings', hint: 'Banners and site copy' },
] as const;

function formatCount(value: number): string {
  return Number.isFinite(value) ? value.toLocaleString('en-GB') : '0';
}

function formatType(type?: string): string {
  if (!type) return 'Resource';
  return type.replace(/_/g, ' ');
}

function formatDate(value?: string): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default function DashboardPage() {
  const ready = useAdminAuth();
  const [params] = useSearchParams();
  const tab = params.get('tab');
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    if (!ready || (tab && DASHBOARD_TAB_REDIRECTS[tab])) return;
    let cancelled = false;
    getAdminMetrics()
      .then((data: Metrics) => {
        if (cancelled) return;
        setMetrics(data);
        setLoadError(false);
      })
      .catch(() => {
        if (cancelled) return;
        setMetrics({ users: 0, uploads: 0, storageBytes: 0, popular: [] });
        setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, tab]);

  if (tab && DASHBOARD_TAB_REDIRECTS[tab]) {
    return <Navigate to={DASHBOARD_TAB_REDIRECTS[tab]} replace />;
  }
  if (!ready) return null;

  const data = metrics ?? { users: 0, uploads: 0, storageBytes: 0, popular: [] };
  const popularAll = Array.isArray(data.popular) ? data.popular : [];
  const popular = popularAll.slice(0, 8);
  const storageMb = data.storageBytes / (1024 * 1024);
  const storagePct = Math.min(100, (data.storageBytes / STORAGE_CAP_BYTES) * 100);
  const updatedLabel = metrics
    ? `Showing live counts${loadError ? ' (last request failed — values may be empty)' : ''}`
    : 'Loading metrics…';

  return (
    <AdminPage
      title="Dashboard"
      description="Platform snapshot and shortcuts into day-to-day admin work"
      width="wide"
    >
      <div className={styles.layout}>
        <section className={styles.section} aria-labelledby="admin-metrics-heading">
          <div className={styles.sectionHead}>
            <div>
              <h2 id="admin-metrics-heading" className={styles.sectionTitle}>
                At a glance
              </h2>
              <p className={styles.sectionLead}>
                High-level counts from the live admin metrics endpoint.
              </p>
            </div>
            <p className={styles.statusLine} role="status">
              {updatedLabel}
            </p>
          </div>

          <div className={styles.metricGrid}>
            <article className={styles.metric}>
              <div className={styles.metricTop}>
                <p className={styles.metricLabel}>Registered users</p>
                <span className={styles.metricIcon} aria-hidden>
                  <IoPeopleOutline />
                </span>
              </div>
              <p className={styles.metricValue}>{formatCount(data.users)}</p>
              <p className={styles.metricHint}>Learner, parent, teacher, and admin accounts</p>
            </article>

            <article className={styles.metric}>
              <div className={styles.metricTop}>
                <p className={styles.metricLabel}>Uploads</p>
                <span className={styles.metricIcon} aria-hidden>
                  <IoCloudUploadOutline />
                </span>
              </div>
              <p className={styles.metricValue}>{formatCount(data.uploads)}</p>
              <p className={styles.metricHint}>Files stored across content libraries</p>
            </article>

            <article className={styles.metric}>
              <div className={styles.metricTop}>
                <p className={styles.metricLabel}>Storage used</p>
                <span className={styles.metricIcon} aria-hidden>
                  <IoServerOutline />
                </span>
              </div>
              <p className={styles.metricValue}>{storageMb.toFixed(1)}</p>
              <p className={styles.metricHint}>Megabytes against a 1 GB reporting cap</p>
              <div className={styles.storageMeta}>
                <span>{storagePct.toFixed(0)}% of 1 GB</span>
                <span>{formatCount(Math.round(storageMb))} MB</span>
              </div>
              <div
                className={styles.storageTrack}
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(storagePct)}
                aria-label="Storage used against 1 GB"
              >
                <div
                  className={styles.storageFill}
                  style={{ '--storage-pct': `${storagePct}%` } as CSSProperties}
                />
              </div>
            </article>

            <article className={styles.metric}>
              <div className={styles.metricTop}>
                <p className={styles.metricLabel}>Listed resources</p>
                <span className={styles.metricIcon} aria-hidden>
                  <IoSparklesOutline />
                </span>
              </div>
              <p className={styles.metricValue}>{formatCount(popularAll.length)}</p>
              <p className={styles.metricHint}>Recent items returned with these metrics</p>
            </article>
          </div>
        </section>

        <div className={styles.split}>
          <section className={styles.section} aria-labelledby="admin-resources-heading">
            <div className={styles.sectionHead}>
              <div>
                <h2 id="admin-resources-heading" className={styles.sectionTitle}>
                  Recent resources
                </h2>
                <p className={styles.sectionLead}>
                  Latest uploads surfaced by the metrics feed (popularity placeholder until rankings land).
                </p>
              </div>
              <Link className={styles.sectionLink} to="/admin/resources">
                Open Resources
              </Link>
            </div>

            {popular.length === 0 ? (
              <p className={styles.empty}>
                No resources returned yet. Upload content from Resources to populate this list.
              </p>
            ) : (
              <ul className={styles.resourceList}>
                {popular.map((item, index) => {
                  const key = String(item.id || item._id || `${item.title || 'resource'}-${index}`);
                  const meta = [item.subject, formatDate(item.createdAt)].filter(Boolean).join(' · ');
                  return (
                    <li key={key} className={styles.resourceItem}>
                      <div className={styles.resourceRow}>
                        <div className={styles.resourceMain}>
                          <p className={styles.resourceTitle}>{item.title || 'Untitled resource'}</p>
                          {meta ? <p className={styles.resourceMeta}>{meta}</p> : null}
                        </div>
                        <span className={styles.resourceBadge}>{formatType(item.type)}</span>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className={styles.section} aria-labelledby="admin-shortcuts-heading">
            <div className={styles.sectionHead}>
              <div>
                <h2 id="admin-shortcuts-heading" className={styles.sectionTitle}>
                  Shortcuts
                </h2>
                <p className={styles.sectionLead}>Common destinations from the admin console.</p>
              </div>
            </div>
            <ul className={styles.linkList}>
              {QUICK_LINKS.map((item) => (
                <li key={item.to} className={styles.linkItem}>
                  <Link className={styles.linkRow} to={item.to}>
                    <span className={styles.linkLabel}>{item.label}</span>
                    <span className={styles.linkHint}>{item.hint}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </AdminPage>
  );
}
