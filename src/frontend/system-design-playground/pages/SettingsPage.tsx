import React, { useEffect, useState } from 'react';
import { SCRATCH_STORAGE_KEY } from '../stores/useDocumentStore';
import { diagramApi, getGuestId } from '../services/api';
import { toast } from '../components/Toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const Row: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex items-center justify-between gap-4 py-2.5 border-b border-border last:border-0">
    <span className="text-[13px] text-muted">{label}</span>
    <span className="text-[13px] font-medium text-ink truncate">{value}</span>
  </div>
);

/** Guest identity, local storage info and local draft cleanup */
export const SettingsPage: React.FC = () => {
  useDocumentTitle('Settings');
  const [hasDraft, setHasDraft] = useState(() => localStorage.getItem(SCRATCH_STORAGE_KEY) !== null);
  const [projectCount, setProjectCount] = useState<number | null>(null);

  useEffect(() => {
    diagramApi.getAll().then((all) => setProjectCount(all.length));
  }, []);

  return (
    <div className="flex-1 overflow-y-auto bg-canvas">
      <div className="max-w-2xl mx-auto px-8 py-8 space-y-6">
        <h1 className="text-[24px] font-bold text-ink tracking-tight">Settings</h1>

        <section className="bg-white border border-border rounded-2xl p-5">
          <h2 className="text-[15px] font-semibold text-ink">Storage</h2>
          <p className="text-[13px] text-muted mt-1 mb-2">
            There is no account. Projects and versions are saved in this browser under a guest id, so they are not
            shared with other browsers or devices, and clearing site data deletes them. Use Export JSON in the editor to
            keep a copy.
          </p>
          <Row label="Guest id" value={<code className="font-mono text-[12px]">{getGuestId()}</code>} />
          <Row label="Projects" value={projectCount ?? '—'} />
        </section>

        <section className="bg-white border border-border rounded-2xl p-5">
          <h2 className="text-[15px] font-semibold text-ink">Local draft</h2>
          <p className="text-[13px] text-muted mt-1">
            Work in the editor that is not yet saved as a project is kept here until you save it.
          </p>
          <button
            type="button"
            disabled={!hasDraft}
            onClick={() => {
              localStorage.removeItem(SCRATCH_STORAGE_KEY);
              setHasDraft(false);
              toast.success('Local draft cleared');
            }}
            className="mt-3 h-9 px-4 rounded-lg border border-border text-[13px] font-medium text-red-600 hover:bg-red-50 disabled:opacity-40 disabled:hover:bg-transparent"
          >
            {hasDraft ? 'Clear local draft' : 'No local draft'}
          </button>
        </section>
      </div>
    </div>
  );
};
