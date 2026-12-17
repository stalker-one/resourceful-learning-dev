import { useEffect, useState } from 'react';
import {
  createResource,
  deleteResource,
  getResources,
  toggleResourceVisibility,
  uploadFile,
} from '../../../utils/api.js';
import { DataTable } from '../../../ui/DataTable/DataTable';
import { FormField, TextAreaField, TextInput } from '../../../ui/FormField/FormField';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { useAdminAuth } from '../hooks/useAdminAuth';

type ResourceRow = {
  _id: string;
  title?: string;
  type?: string;
  isPublic?: boolean;
  bytes?: number;
  url?: string;
  cloudinaryAsset?: { url?: string };
};

export default function ResourcesPage() {
  const ready = useAdminAuth();
  const [resources, setResources] = useState<ResourceRow[]>([]);
  const [newResource, setNewResource] = useState({ title: '', description: '', tags: '', isPublic: true });
  const [uploading, setUploading] = useState(false);
  const [uploadAsset, setUploadAsset] = useState<any>(null);

  const reload = async () => {
    const rows = await getResources();
    setResources(Array.isArray(rows) ? rows : []);
  };

  useEffect(() => {
    if (!ready) return;
    reload().catch(() => setResources([]));
  }, [ready]);

  if (!ready) return null;

  return (
    <AdminPage title="Resources" description="Upload and publish learning assets">
      <form
        className="mb-6 space-y-4 rounded-xl border bg-white p-6"
        onSubmit={async (event) => {
          event.preventDefault();
          try {
            await createResource({
              title: newResource.title,
              description: newResource.description,
              tags: (newResource.tags || '').split(',').map((item) => item.trim()).filter(Boolean),
              isPublic: !!newResource.isPublic,
              url: uploadAsset?.url,
              publicId: uploadAsset?.public_id,
              bytes: uploadAsset?.bytes || 0,
              format: uploadAsset?.format,
              resource_type: uploadAsset?.resource_type,
            });
            setNewResource({ title: '', description: '', tags: '', isPublic: true });
            setUploadAsset(null);
            await reload();
          } catch {
            alert('Failed to create resource');
          }
        }}
      >
        <FormField label="Title" htmlFor="resource-title">
          <TextInput id="resource-title" value={newResource.title} onChange={(e) => setNewResource({ ...newResource, title: e.target.value })} />
        </FormField>
        <FormField label="Description" htmlFor="resource-description">
          <TextAreaField id="resource-description" value={newResource.description} onChange={(e) => setNewResource({ ...newResource, description: e.target.value })} />
        </FormField>
        <FormField label="Tags" htmlFor="resource-tags" hint="Comma separated">
          <TextInput id="resource-tags" value={newResource.tags} onChange={(e) => setNewResource({ ...newResource, tags: e.target.value })} />
        </FormField>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={newResource.isPublic} onChange={(e) => setNewResource({ ...newResource, isPublic: e.target.checked })} />
          Public
        </label>
        <div className="flex items-center gap-3">
          <input
            type="file"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              setUploading(true);
              try {
                setUploadAsset(await uploadFile(file, 'resources'));
              } catch (err: any) {
                alert(`Upload failed: ${err.message}`);
              } finally {
                setUploading(false);
              }
            }}
          />
          {uploading ? <span className="text-sm text-ink/60">Uploading...</span> : null}
          {uploadAsset ? <span className="text-sm text-green-700">Uploaded: {uploadAsset.public_id}</span> : null}
        </div>
        <button type="submit" className="rounded bg-primary px-4 py-2 text-white disabled:opacity-60" disabled={!uploadAsset}>Create Resource</button>
      </form>
      <DataTable
        rows={resources}
        rowKey={(row) => row._id}
        emptyTitle="No resources yet"
        columns={[
          { id: 'title', header: 'Title', sortable: true, sortValue: (row) => row.title || '', render: (row) => row.title },
          { id: 'type', header: 'Type', render: (row) => row.type || '—' },
          { id: 'visibility', header: 'Visibility', render: (row) => (row.isPublic ? 'Public' : 'Private') },
          { id: 'size', header: 'Size', render: (row) => `${((row.bytes ?? 0) / 1024).toFixed(1)} KB` },
        ]}
        actions={(row) => (
          <div className="flex gap-2">
            {(row.url || row.cloudinaryAsset?.url) ? (
              <a href={row.url || row.cloudinaryAsset?.url} target="_blank" rel="noreferrer" className="text-sm text-primary">Open</a>
            ) : null}
            <button
              type="button"
              className="rounded border px-2 py-1 text-xs"
              onClick={async () => {
                try {
                  await toggleResourceVisibility(row._id, !row.isPublic);
                  await reload();
                } catch {
                  alert('Toggle failed');
                }
              }}
            >
              {row.isPublic ? 'Make Private' : 'Make Public'}
            </button>
            <button
              type="button"
              className="rounded bg-red-600 px-2 py-1 text-xs text-white"
              onClick={async () => {
                try {
                  await deleteResource(row._id);
                  await reload();
                } catch {
                  alert('Delete failed');
                }
              }}
            >
              Delete
            </button>
          </div>
        )}
      />
    </AdminPage>
  );
}
