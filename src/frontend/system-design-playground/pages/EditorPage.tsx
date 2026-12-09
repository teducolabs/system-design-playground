import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ReactFlowProvider } from 'reactflow';
import { Loader2, MousePointerClick } from 'lucide-react';
import { EditorCanvas } from '../components/editor/EditorCanvas';
import { LibraryPanel, SideRail, type SidebarMode } from '../components/editor/LibraryPanel';
import { PropertiesPanel } from '../components/editor/PropertiesPanel';
import { LessonCard } from '../components/editor/LessonCard';
import { BottomDock, type DockTab } from '../components/editor/BottomDock';
import { ProjectBar, SimBar } from '../components/editor/TopBar';
import { SaveDiagramDialog, SaveVersionDialog } from '../components/editor/Dialogs';
import { VersionHistoryDialog } from '../components/editor/VersionHistoryDialog';
import { toast } from '../components/Toast';
import { useDiagramStore, useSelectedNode } from '../stores/useDiagramStore';
import { useLiveSimStore } from '../stores/useLiveSimStore';
import { startScratchAutosave, useDocumentStore } from '../stores/useDocumentStore';
import { useLiveSimulationSync } from '../hooks/useLiveSimulationSync';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { parseDiagram } from '../diagram/model';
import { runHeadless } from '../diagram/compare';
import { findTemplate } from '../templates/templates';
import { ensureGuest, getConsent, getLastOpened, LAST_OPENED_DRAFT } from '../services/localStore';
import { diagramApi } from '../services/api';
import { exportCanvasToPng } from '../utils/exportCanvas';
import { downloadK6Script, exportToK6 } from '../utils/exportK6';

type DialogId = 'save' | 'version' | 'history' | null;

const isTyping = (target: EventTarget | null) => {
  const el = target as HTMLElement | null;
  return !!el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable);
};

const fileName = (name: string, extension: string) => `${name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').toLowerCase() || 'diagram'}.${extension}`;

function download(content: string, filename: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

/** Ask the canvas to refit the viewport (after opening another diagram) */
const requestFitView = () => useLiveSimStore.setState((s) => ({ viewRequest: s.viewRequest + 1 }));

const EditorLayout: React.FC = () => {
  const diagramName = useDocumentStore((s) => s.name);
  useDocumentTitle(diagramName || 'Editor');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const idParam = searchParams.get('id');
  const isNew = searchParams.has('new');
  const isDraft = searchParams.has('draft');
  const selectedNode = useSelectedNode();
  const diagramId = useDocumentStore((s) => s.diagramId);
  const loading = useDocumentStore((s) => s.loading);
  const loadError = useDocumentStore((s) => s.loadError);
  const [sidebar, setSidebar] = useState<SidebarMode | null>('components');
  const [dockTab, setDockTab] = useState<DockTab>('metrics');
  const [dockOpen, setDockOpen] = useState(true);
  const showDockTab = useCallback((tab: DockTab) => {
    setDockTab(tab);
    setDockOpen(true);
  }, []);
  const [dialog, setDialog] = useState<DialogId>(null);
  const importRef = useRef<HTMLInputElement>(null);

  useLiveSimulationSync();
  useEffect(() => startScratchAutosave(), []);

  // Open a diagram from the URL: ?id=... (saved diagram), ?new=1 (new draft), ?template=... (draft from a template),
  // ?draft=1 (the local draft). With no parameter, check the guest id in localStorage: a returning guest gets the
  // project they last had open (or their draft); a browser without one gets a new guest id and starts fresh.
  // After new/template, the URL is reset to /editor without reopening.
  const templateParam = searchParams.get('template');
  const skipNextOpen = useRef(false);
  useEffect(() => {
    const doc = useDocumentStore.getState();
    if (isNew || templateParam) {
      doc.openNew();
      const template = templateParam ? findTemplate(templateParam) : undefined;
      if (template) {
        useLiveSimStore.getState().loadTemplate(template);
        useDocumentStore.setState({ name: template.title });
      }
      requestFitView();
      skipNextOpen.current = true;
      navigate('/editor', { replace: true });
      return;
    }
    if (skipNextOpen.current) {
      skipNextOpen.current = false;
      return;
    }
    if (idParam && idParam === doc.diagramId) return;
    if (!idParam && !isDraft) {
      const guest = ensureGuest();
      const last = guest.isNew ? null : getLastOpened();
      if (last && last !== LAST_OPENED_DRAFT) {
        let cancelled = false;
        diagramApi
          .getById(last)
          .then(() => !cancelled && navigate(`/editor?id=${last}`, { replace: true }))
          .catch(() => {
            if (cancelled) return;
            doc.openScratch();
            requestFitView();
          });
        return () => {
          cancelled = true;
        };
      }
      if (guest.isNew) toast.success('Welcome! No sign-up needed: your projects are linked to this browser.');
    }
    const open = idParam ? doc.openFromApi(idParam) : Promise.resolve(doc.openScratch());
    open.then(requestFitView);
  }, [idParam, isNew, isDraft, templateParam, navigate]);

  const save = useCallback(async () => {
    if (!useDocumentStore.getState().diagramId) {
      setDialog('save');
      return;
    }
    try {
      await useDocumentStore.getState().save();
      toast.success('Saved');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Save failed');
    }
  }, []);

  const create = async (name: string, description: string) => {
    const id = await useDocumentStore.getState().create(name, description);
    toast.success(
      getConsent() === 'accepted'
        ? `“${name}” saved to your projects`
        : `“${name}” saved for this session. Accept storage in Settings to keep it after you close the tab.`,
    );
    navigate(`/editor?id=${id}`, { replace: true });
  };

  const exportPng = async () => {
    const ok = await exportCanvasToPng(fileName(useDocumentStore.getState().name, 'png'));
    ok ? toast.success('PNG exported') : toast.error('PNG export failed');
  };

  const exportJson = () => {
    const diagram = useDiagramStore.getState().getDiagram();
    download(JSON.stringify(diagram, null, 2), fileName(useDocumentStore.getState().name, 'json'), 'application/json');
  };

  const importJson = async (file: File) => {
    try {
      const diagram = parseDiagram(await file.text());
      if (diagram.nodes.length === 0) throw new Error('The file has no components');
      useDocumentStore.getState().restore(diagram);
      requestFitView();
      toast.success(`Imported ${diagram.nodes.length} components`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Import failed');
    }
  };

  const exportK6 = () => {
    try {
      const diagram = useDiagramStore.getState().getDiagram();
      const loadProfile = useLiveSimStore.getState().loadProfile;
      // p95 threshold = simulated p95 at baseline load, plus 50% headroom for real-environment differences
      const simulated = runHeadless(diagram, 30);
      const p95 = simulated.p95LatencyMs ? simulated.p95LatencyMs * 1.5 : undefined;
      downloadK6Script(exportToK6(diagram, { loadProfile, p95ThresholdMs: p95 }), 'load-test.js');
      toast.success(p95 ? `k6 script exported (p95 threshold ${Math.ceil(p95)} ms from the simulation)` : 'k6 script exported');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'k6 export failed');
    }
  };

  // Warn when closing the tab if a saved diagram has unsaved changes (drafts are already autosaved locally)
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const doc = useDocumentStore.getState();
      const dirty = doc.metaDirty || useDiagramStore.getState().revision !== doc.savedRevision;
      if (doc.diagramId && dirty) event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Shortcuts: Space to run/pause, Ctrl/Cmd+S to save
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        save();
        return;
      }
      if (event.key === ' ' && !isTyping(event.target) && !event.repeat) {
        event.preventDefault();
        const sim = useLiveSimStore.getState();
        sim.status === 'running' ? sim.pause() : sim.play();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [save]);

  return (
    <div className="relative h-screen w-screen overflow-hidden flex flex-col bg-canvas text-ink font-sans">
      <header className="relative z-30 h-12 shrink-0 flex items-center justify-between gap-3 px-2 border-b border-border bg-surface">
        <SimBar onExportPng={exportPng} onShowEvents={() => showDockTab('events')} />
        <ProjectBar
          onSave={save}
          onSaveVersion={() => setDialog('version')}
          onHistory={() => setDialog('history')}
          onExportJson={exportJson}
          onImportJson={() => importRef.current?.click()}
          onExportK6={exportK6}
        />
      </header>

      <div className="flex-1 min-h-0 flex">
        <SideRail mode={sidebar} onChange={setSidebar} />
        {sidebar && <LibraryPanel mode={sidebar} />}

        <main className="flex-1 min-w-0 flex flex-col">
          <div className="relative flex-1 min-h-0">
            <EditorCanvas />
          </div>
          <BottomDock tab={dockTab} open={dockOpen} onTabChange={showDockTab} onToggle={() => setDockOpen((o) => !o)} />
        </main>

        <aside className="w-[300px] shrink-0 border-l border-border bg-surface flex flex-col min-h-0" aria-label="Inspector">
          {selectedNode ? <PropertiesPanel node={selectedNode} /> : <InspectorIdle />}
        </aside>
      </div>

      {(loading || loadError) && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-canvas/70 backdrop-blur-sm">
          {loading ? (
            <div className="flex items-center gap-2 text-[14px] text-muted">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading diagram…
            </div>
          ) : (
            <div className="bg-white border border-border rounded-2xl shadow-float p-6 text-center max-w-sm">
              <p className="text-[15px] font-semibold text-ink">Could not open this diagram</p>
              <p className="text-[13px] text-muted mt-1">{loadError}</p>
              <button type="button" onClick={() => navigate('/projects')} className="mt-4 h-9 px-4 rounded-lg bg-primary text-white text-[13px] font-semibold">
                Back to projects
              </button>
            </div>
          )}
        </div>
      )}

      <input
        ref={importRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) importJson(file);
          e.target.value = '';
        }}
      />

      {dialog === 'save' && <SaveDiagramDialog defaultName={useDocumentStore.getState().name} onClose={() => setDialog(null)} onSave={create} />}
      {dialog === 'version' && (
        <SaveVersionDialog
          onClose={() => setDialog(null)}
          onSave={async (tag, name, changeLog) => {
            await useDocumentStore.getState().saveVersion(tag, name, changeLog);
            toast.success(`Version ${tag} saved`);
          }}
        />
      )}
      {dialog === 'history' && diagramId && <VersionHistoryDialog diagramId={diagramId} onClose={() => setDialog(null)} />}
    </div>
  );
};

/** Inspector when no node is selected: the open blueprint's lesson, or a short guide */
const InspectorIdle: React.FC = () => {
  const hasLesson = useLiveSimStore((s) => s.activeTemplate !== null);
  if (hasLesson) return <LessonCard />;
  return (
    <div className="flex-1 flex flex-col items-center justify-center gap-2 px-6 text-center">
      <MousePointerClick className="w-6 h-6 text-gray-300" />
      <p className="text-[13px] font-medium text-ink">Nothing selected</p>
      <p className="text-[12px] text-muted leading-snug">Click a component on the canvas to tune its parameters, inject faults or duplicate it.</p>
    </div>
  );
};

/** Editor page: header, rail + left sidebar, canvas with bottom dock, right inspector */
export const EditorPage: React.FC = () => (
  <ReactFlowProvider>
    <EditorLayout />
  </ReactFlowProvider>
);
