import { AdminPage } from '../../../ui/layout/AdminPage';
import { EmptyState } from '../../../ui/EmptyState/EmptyState';
import { useAdminAuth } from '../hooks/useAdminAuth';

type PlaceholderPageProps = {
  title: string;
  description: string;
};

export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  const ready = useAdminAuth();
  if (!ready) return null;
  return (
    <AdminPage title={title} description="Sprint 2 — placeholder">
      <EmptyState
        title={`${title} is coming in Sprint 2`}
        description={description}
      />
    </AdminPage>
  );
}

export function SchoolsPlaceholderPage() {
  return (
    <PlaceholderPage
      title="Schools"
      description="School tenancy and school-admin management land with the Sprint 2 backend."
    />
  );
}

export function FeatureFlagsPlaceholderPage() {
  return (
    <PlaceholderPage
      title="Feature flags"
      description="Platform-admin flag controls will manage FEATURES_ENABLED without a deploy."
    />
  );
}

export function EngineStatusPlaceholderPage() {
  return (
    <PlaceholderPage
      title="Engine status"
      description="Engine health, jobs, and budgets will appear here after the engine gateway ships."
    />
  );
}
