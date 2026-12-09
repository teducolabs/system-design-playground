import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { SCRATCH_STORAGE_KEY } from '../stores/useDocumentStore';
import { toast } from '../components/Toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const Row: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex items-center justify-between py-2.5 border-b border-border last:border-0">
    <span className="text-[13px] text-muted">{label}</span>
    <span className="text-[13px] font-medium text-ink">{value}</span>
  </div>
);

/** Account info (read-only) and local data cleanup */
export const SettingsPage: React.FC = () => {
  useDocumentTitle('Settings');
  const { user } = useAuth();
  const [hasDraft, setHasDraft] = useState(() => localStorage.getItem(SCRATCH_STORAGE_KEY) !== null);

  return (
    <div className="flex-1 overflow-y-auto bg-canvas">
      <div className="max-w-2xl mx-auto px-8 py-8 space-y-6">
        <h1 className="text-[24px] font-bold text-ink tracking-tight">Settings</h1>

        <section className="bg-white border border-border rounded-2xl p-5">
          <h2 className="text-[15px] font-semibold text-ink mb-2">Account</h2>
          <Row label="Name" value={user?.fullName || '—'} />
          <Row label="Email" value={user?.email ?? '—'} />
          <Row label="Roles" value={user?.roles?.length ? user.roles.join(', ') : '—'} />
          <Row label="Member since" value={user?.createdAt ? new Date(user.createdAt).toLocaleDateString() : '—'} />
        </section>

        <section className="bg-white border border-border rounded-2xl p-5">
          <h2 className="text-[15px] font-semibold text-ink">Local draft</h2>
          <p className="text-[13px] text-muted mt-1">
            Unsaved work in the editor is kept in this browser until you save it to your projects.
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
