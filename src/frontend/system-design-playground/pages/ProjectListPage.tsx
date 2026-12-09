import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, Clock, FileEdit, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { diagramApi, type DiagramDto } from '../services/api';
import { parseDiagram } from '../diagram/model';
import { TEMPLATES } from '../templates/templates';
import { toast } from '../components/Toast';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const formatDate = (value: string) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

function componentCount(jsonData: string): number {
  try {
    return parseDiagram(jsonData).nodes.length;
  } catch {
    return 0;
  }
}

const ProjectCard: React.FC<{ diagram: DiagramDto; onOpen: () => void; onDelete: () => Promise<void> }> = ({ diagram, onOpen, onDelete }) => {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const count = useMemo(() => componentCount(diagram.jsonData), [diagram.jsonData]);

  return (
    <div className="group relative bg-white border border-border rounded-2xl p-4 hover:border-gray-300 hover:shadow-float transition-all">
      <button type="button" onClick={onOpen} className="absolute inset-0 rounded-2xl" aria-label={`Open ${diagram.name}`} />
      <div className="flex items-start justify-between mb-3">
        <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-100 text-primary flex items-center justify-center">
          <Boxes className="w-5 h-5" />
        </div>
        {confirming ? (
          <div className="relative z-10 flex items-center gap-1.5">
            <button type="button" onClick={() => setConfirming(false)} className="h-7 px-2 rounded-md text-[12px] text-gray-600 hover:bg-gray-100">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onDelete().finally(() => setBusy(false));
              }}
              className="h-7 px-2 rounded-md bg-red-600 text-white text-[12px] font-semibold hover:bg-red-700 disabled:opacity-60"
            >
              Delete
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="relative z-10 p-1.5 rounded-lg text-gray-300 opacity-0 group-hover:opacity-100 hover:text-red-600 hover:bg-red-50 focus:opacity-100"
            title="Delete diagram"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
      <h3 className="text-[15px] font-semibold text-ink truncate">{diagram.name}</h3>
      <p className="text-[12px] text-muted mt-0.5 line-clamp-2 min-h-[32px]">{diagram.description || 'No description'}</p>
      <div className="flex items-center gap-3 text-[11px] text-muted mt-3">
        <span className="flex items-center gap-1">
          <Clock className="w-3 h-3" />
          {formatDate(diagram.updatedAt || diagram.createdAt)}
        </span>
        <span>{count} components</span>
      </div>
    </div>
  );
};

/** Saved diagrams list + shortcuts to create a new one or open a template */
export const ProjectListPage: React.FC = () => {
  useDocumentTitle('Projects');
  const navigate = useNavigate();
  const [diagrams, setDiagrams] = useState<DiagramDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await diagramApi.getAll();
      setDiagrams([...data].sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load diagrams');
      setDiagrams([]);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const term = search.trim().toLowerCase();
  const visible = (diagrams ?? []).filter((d) => !term || d.name.toLowerCase().includes(term) || (d.description ?? '').toLowerCase().includes(term));

  const remove = async (diagram: DiagramDto) => {
    try {
      await diagramApi.delete(diagram.id);
      setDiagrams((current) => (current ?? []).filter((d) => d.id !== diagram.id));
      toast.success(`Deleted “${diagram.name}”`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-canvas">
      <div className="max-w-6xl mx-auto px-8 py-8">
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <h1 className="text-[24px] font-bold text-ink tracking-tight">Projects</h1>
            <p className="text-[13px] text-muted mt-0.5">Your architecture diagrams, linked to this browser.</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects"
                className="w-56 h-9 pl-8 pr-3 rounded-lg border border-border bg-white text-[13px] text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
              />
            </div>
            <button
              type="button"
              onClick={() => navigate('/editor?new=1')}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-primary text-white text-[13px] font-semibold hover:bg-primary-hover"
            >
              <Plus className="w-4 h-4" />
              New diagram
            </button>
          </div>
        </div>

        {diagrams === null ? (
          <div className="flex items-center justify-center py-16 text-[13px] text-muted gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading projects…
          </div>
        ) : (
          <>
            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 flex items-center justify-between">
                <span>{error}</span>
                <button type="button" onClick={load} className="font-semibold hover:underline">
                  Retry
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <button
                type="button"
                onClick={() => navigate('/editor?draft=1')}
                className="border border-dashed border-gray-300 rounded-2xl p-4 flex flex-col items-center justify-center gap-2 text-muted hover:text-primary hover:border-primary hover:bg-blue-50/40 transition-colors min-h-[150px]"
              >
                <FileEdit className="w-5 h-5" />
                <span className="text-[13px] font-medium">Continue local draft</span>
              </button>
              {visible.map((diagram) => (
                <ProjectCard key={diagram.id} diagram={diagram} onOpen={() => navigate(`/editor?id=${diagram.id}`)} onDelete={() => remove(diagram)} />
              ))}
            </div>
            {diagrams.length > 0 && visible.length === 0 && <p className="text-center text-[13px] text-muted py-8">No projects match “{search}”.</p>}
          </>
        )}

        <div className="mt-10">
          <h2 className="text-[15px] font-semibold text-ink mb-1">Start from a template</h2>
          <p className="text-[12px] text-muted mb-3">Each template comes with a guided lesson and a load scenario.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {TEMPLATES.map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => navigate(`/editor?template=${template.id}`)}
                className="text-left bg-white border border-border rounded-xl p-3 hover:border-gray-300 hover:shadow-float transition-all"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] font-semibold text-ink">{template.title}</span>
                  <span className="text-[10px] font-semibold uppercase text-muted">{template.tier}</span>
                </div>
                <p className="text-[12px] text-muted mt-1 line-clamp-2">{template.description}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
