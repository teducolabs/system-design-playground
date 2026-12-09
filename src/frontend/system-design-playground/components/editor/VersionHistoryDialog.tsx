import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, GitBranch, GitCompare, RotateCcw } from 'lucide-react';
import { scenarioApi, type ScenarioDto } from '../../services/api';
import { parseDiagram } from '../../diagram/model';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { toast } from '../Toast';
import { Modal, PrimaryButton, SecondaryButton } from './Dialogs';

const formatDate = (value: string) =>
  new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Danh sách phiên bản: khôi phục vào canvas hoặc chọn hai bản để so sánh */
export const VersionHistoryDialog: React.FC<{ diagramId: string; onClose: () => void }> = ({ diagramId, onClose }) => {
  const navigate = useNavigate();
  const restore = useDocumentStore((s) => s.restore);
  const [versions, setVersions] = useState<ScenarioDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    scenarioApi
      .getByDiagram(diagramId)
      .then((data) => !cancelled && setVersions([...data].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())))
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Failed to load versions'));
    return () => {
      cancelled = true;
    };
  }, [diagramId]);

  const toggle = (id: string) =>
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current.slice(-1), id]));

  const handleRestore = (version: ScenarioDto) => {
    restore(parseDiagram(version.contentJson));
    toast.success(`Restored ${version.versionTag}. Save to keep it.`);
    onClose();
  };

  const handleCompare = () => {
    // Bản cũ hơn đứng trước để diff đọc theo chiều thời gian
    const [a, b] = [...selected].sort((x, y) => {
      const tx = versions?.find((v) => v.id === x)?.createdAt ?? '';
      const ty = versions?.find((v) => v.id === y)?.createdAt ?? '';
      return tx.localeCompare(ty);
    });
    navigate(`/compare?scenario1=${a}&scenario2=${b}`);
  };

  return (
    <Modal
      title="Version history"
      subtitle="Restore a snapshot into the editor, or tick two to compare them."
      width="max-w-2xl"
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-[12px] text-muted">{selected.length}/2 selected</span>
          <SecondaryButton onClick={onClose}>Close</SecondaryButton>
          <PrimaryButton onClick={handleCompare} disabled={selected.length !== 2} className="inline-flex items-center gap-1.5">
            <GitCompare className="w-4 h-4" />
            Compare
          </PrimaryButton>
        </>
      }
    >
      {error ? (
        <p className="text-[13px] text-red-600 py-6 text-center">{error}</p>
      ) : versions === null ? (
        <p className="text-[13px] text-muted py-6 text-center">Loading versions…</p>
      ) : versions.length === 0 ? (
        <div className="py-10 text-center">
          <GitBranch className="w-10 h-10 mx-auto text-gray-300 mb-3" />
          <p className="text-[13px] text-ink font-medium">No versions yet</p>
          <p className="text-[12px] text-muted mt-1">Use “Save version…” in the ⋯ menu to snapshot the diagram.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {versions.map((version, index) => {
            const checked = selected.includes(version.id);
            return (
              <li
                key={version.id}
                className={`rounded-xl border p-3 transition-colors ${checked ? 'border-primary bg-blue-50/40' : 'border-border hover:border-gray-300'}`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggle(version.id)}
                    className="mt-1 w-4 h-4 accent-primary"
                    aria-label={`Select ${version.versionTag} for comparison`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-semibold text-ink">{version.name}</span>
                      <span className="px-1.5 py-0.5 rounded-md bg-gray-100 text-[11px] font-medium text-gray-700">{version.versionTag}</span>
                      {index === 0 && <span className="px-1.5 py-0.5 rounded-md bg-emerald-50 text-[11px] font-medium text-emerald-700">Latest</span>}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-muted mt-1">
                      <Clock className="w-3 h-3" />
                      {formatDate(version.createdAt)}
                    </div>
                    {version.changeLog && <p className="text-[12px] text-gray-600 mt-1.5">{version.changeLog}</p>}
                  </div>
                  {confirming === version.id ? (
                    <div className="flex items-center gap-1.5">
                      <SecondaryButton className="!h-8 !px-2.5" onClick={() => setConfirming(null)}>
                        Cancel
                      </SecondaryButton>
                      <PrimaryButton className="!h-8 !px-2.5" onClick={() => handleRestore(version)}>
                        Replace canvas
                      </PrimaryButton>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirming(version.id)}
                      className="h-8 inline-flex items-center gap-1.5 px-2.5 rounded-lg text-[12px] font-medium text-gray-700 hover:bg-gray-100"
                      title="Load this version into the editor"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
};
