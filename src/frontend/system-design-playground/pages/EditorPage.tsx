import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ReactFlowProvider } from 'reactflow';
import { Loader2 } from 'lucide-react';
import { EditorCanvas } from '../components/editor/EditorCanvas';
import { LibraryPanel } from '../components/editor/LibraryPanel';
import { PropertiesPanel } from '../components/editor/PropertiesPanel';
import { LessonCard } from '../components/editor/LessonCard';
import { StatsBar } from '../components/editor/StatsBar';
import { ProjectBar, SimBar } from '../components/editor/TopBar';
import { SaveDiagramDialog, SaveVersionDialog } from '../components/editor/Dialogs';
import { VersionHistoryDialog } from '../components/editor/VersionHistoryDialog';
import { AIDialog } from '../components/editor/AIDialog';
import { toast } from '../components/Toast';
import { useDiagramStore, useSelectedNode } from '../stores/useDiagramStore';
import { useLiveSimStore } from '../stores/useLiveSimStore';
import { startScratchAutosave, useDocumentStore } from '../stores/useDocumentStore';
import { useLiveSimulationSync } from '../hooks/useLiveSimulationSync';
import { parseDiagram } from '../diagram/model';
import { runHeadless } from '../diagram/compare';
import { findTemplate } from '../templates/templates';
import { exportCanvasToPng } from '../utils/exportCanvas';
import { downloadK6Script, exportToK6 } from '../utils/exportK6';

type DialogId = 'save' | 'version' | 'history' | 'ai' | null;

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

/** Yêu cầu canvas canh lại khung nhìn (sau khi mở sơ đồ khác) */
const requestFitView = () => useLiveSimStore.setState((s) => ({ viewRequest: s.viewRequest + 1 }));

const EditorLayout: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const idParam = searchParams.get('id');
  const isNew = searchParams.has('new');
  const selectedNode = useSelectedNode();
  const diagramId = useDocumentStore((s) => s.diagramId);
  const loading = useDocumentStore((s) => s.loading);
  const loadError = useDocumentStore((s) => s.loadError);
  const [libraryCollapsed, setLibraryCollapsed] = useState(false);
  const [dialog, setDialog] = useState<DialogId>(null);
  const importRef = useRef<HTMLInputElement>(null);

  useLiveSimulationSync();
  useEffect(() => startScratchAutosave(), []);

  // Mở sơ đồ theo URL: ?id=... (sơ đồ đã lưu), ?new=1 (bản nháp mới), ?template=... (bản nháp từ template),
  // không có gì thì mở lại bản nháp cục bộ. Sau new/template URL được dọn về /editor mà không mở lại.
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
    const open = idParam ? doc.openFromApi(idParam) : Promise.resolve(doc.openScratch());
    open.then(requestFitView);
  }, [idParam, isNew, templateParam, navigate]);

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
    toast.success(`“${name}” saved to your projects`);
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
      // Ngưỡng p95 = p95 mô phỏng ở tải cơ bản, nới 50% cho sai khác môi trường thật
      const simulated = runHeadless(diagram, 30);
      const p95 = simulated.p95LatencyMs ? simulated.p95LatencyMs * 1.5 : undefined;
      downloadK6Script(exportToK6(diagram, { loadProfile, p95ThresholdMs: p95 }), 'load-test.js');
      toast.success(p95 ? `k6 script exported (p95 threshold ${Math.ceil(p95)} ms from the simulation)` : 'k6 script exported');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'k6 export failed');
    }
  };

  // Cảnh báo khi đóng tab lúc sơ đồ đã lưu có thay đổi chưa lưu (bản nháp thì đã tự lưu cục bộ)
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      const doc = useDocumentStore.getState();
      const dirty = doc.metaDirty || useDiagramStore.getState().revision !== doc.savedRevision;
      if (doc.diagramId && dirty) event.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Phím tắt: Space chạy/tạm dừng, Ctrl/Cmd+S lưu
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
    <div className="relative h-screen w-screen overflow-hidden bg-canvas text-ink font-sans">
      <EditorCanvas />

      <LibraryPanel collapsed={libraryCollapsed} onToggle={() => setLibraryCollapsed((c) => !c)} />

      <div
        className={`absolute top-4 right-4 z-30 flex items-start justify-between gap-3 pointer-events-none ${libraryCollapsed ? 'left-[150px]' : 'left-[296px]'}`}
      >
        <div className="pointer-events-auto">
          <SimBar onExportPng={exportPng} />
        </div>
        <div className="pointer-events-auto">
          <ProjectBar
            onSave={save}
            onSaveVersion={() => setDialog('version')}
            onHistory={() => setDialog('history')}
            onExportJson={exportJson}
            onImportJson={() => importRef.current?.click()}
            onExportK6={exportK6}
            onAnalyze={() => setDialog('ai')}
          />
        </div>
      </div>

      <div className="absolute top-[76px] right-4 bottom-4 z-20 flex flex-col pointer-events-none">
        <div className="pointer-events-auto max-h-full flex">{selectedNode ? <PropertiesPanel node={selectedNode} /> : <LessonCard />}</div>
      </div>

      <StatsBar />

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
      {dialog === 'ai' && <AIDialog onClose={() => setDialog(null)} />}
    </div>
  );
};

/** Trang editor: canvas toàn màn hình với các panel nổi */
export const EditorPage: React.FC = () => (
  <ReactFlowProvider>
    <EditorLayout />
  </ReactFlowProvider>
);
