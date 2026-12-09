import React, { useEffect, useState } from 'react';
import { diagramApi, getGuestId } from '../services/api';
import { clearDraft, readDraft, setConsent, withdrawConsent } from '../services/localStore';
import { useConsent } from '../components/ConsentBanner';
import { toast } from '../components/Toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const Row: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className="flex items-center justify-between gap-4 py-2.5 border-b border-border last:border-0">
    <span className="text-[13px] text-muted">{label}</span>
    <span className="text-[13px] font-medium text-ink truncate">{value}</span>
  </div>
);

const CONSENT_LABEL = {
  accepted: 'Accepted: kept in this browser',
  session: 'This session only',
} as const;

/** Anonymous workspace, storage consent and local draft cleanup */
export const SettingsPage: React.FC = () => {
  useDocumentTitle('Settings');
  const consent = useConsent();
  const [hasDraft, setHasDraft] = useState(() => readDraft() !== null);
  const [projectCount, setProjectCount] = useState<number | null>(null);

  useEffect(() => {
    diagramApi
      .getAll()
      .then((all) => setProjectCount(all.length))
      .catch(() => setProjectCount(null));
  }, []);

  return (
    <div className="flex-1 overflow-y-auto bg-canvas">
      <div className="max-w-2xl mx-auto px-8 py-8 space-y-6">
        <h1 className="text-[24px] font-bold text-ink tracking-tight">Settings</h1>

        <section className="bg-white border border-border rounded-2xl p-5">
          <h2 className="text-[15px] font-semibold text-ink">Anonymous workspace</h2>
          <p className="text-[13px] text-muted mt-1 mb-2">
            There is no account and we never ask for your name or email. Your projects are saved on the SysLab server
            under a random id. Another browser or device gets its own, separate workspace. Use Export JSON in the editor
            to keep a copy.
          </p>
          <Row
            label="Workspace id"
            value={
              <code className="font-mono text-[12px]" title="Keep it private: anyone with this id can open these projects">
                {getGuestId().slice(0, 14)}…
              </code>
            }
          />
          <Row label="Projects" value={projectCount ?? '—'} />
        </section>

        <section className="bg-white border border-border rounded-2xl p-5">
          <h2 className="text-[15px] font-semibold text-ink">Browser storage</h2>
          <p className="text-[13px] text-muted mt-1 mb-2">
            SysLab sets no cookies. With your consent, the workspace id and your unsaved draft are kept in this
            browser&apos;s local storage so they are still here next time. Without it they last until you close the tab.
          </p>
          <Row label="Your choice" value={consent ? CONSENT_LABEL[consent] : 'Not answered yet'} />
          <div className="mt-3 flex flex-wrap gap-2">
            {consent !== 'accepted' && (
              <button
                type="button"
                onClick={() => {
                  setConsent('accepted');
                  toast.success('This browser will now remember your workspace');
                }}
                className="h-9 px-4 rounded-lg bg-primary text-white text-[13px] font-semibold hover:bg-primary-hover"
              >
                Accept and keep my workspace
              </button>
            )}
            {consent === 'accepted' && (
              <button
                type="button"
                onClick={() => {
                  setConsent('session');
                  toast.success('Removed from this browser. Your workspace lasts until you close this tab.');
                }}
                className="h-9 px-4 rounded-lg border border-border text-[13px] font-medium text-ink hover:bg-gray-50"
              >
                Switch to this session only
              </button>
            )}
            {consent !== null && (
              <button
                type="button"
                onClick={() => {
                  withdrawConsent();
                  toast.success('Your choice and the workspace id were removed from this browser');
                }}
                className="h-9 px-4 rounded-lg border border-border text-[13px] font-medium text-red-600 hover:bg-red-50"
              >
                Withdraw consent and forget this browser
              </button>
            )}
          </div>
          {consent === 'accepted' && (
            <p className="text-[12px] text-muted mt-3">
              Removing the id makes the projects linked to it unreachable from this browser. Export anything you want to
              keep first.
            </p>
          )}
        </section>

        <section className="bg-white border border-border rounded-2xl p-5">
          <h2 className="text-[15px] font-semibold text-ink">Local draft</h2>
          <p className="text-[13px] text-muted mt-1">
            Work in the editor that is not yet saved as a project stays in this browser only, until you save it.
          </p>
          <button
            type="button"
            disabled={!hasDraft}
            onClick={() => {
              clearDraft();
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
