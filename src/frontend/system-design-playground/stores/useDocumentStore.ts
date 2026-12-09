import { create } from 'zustand';
import { diagramApi, type DiagramDto } from '../services/api';
import { scenarioApi } from '../services/scenario.service';
import { parseDiagram, starterDiagram, type Diagram } from '../diagram/model';
import { useDiagramStore } from './useDiagramStore';
import { useLiveSimStore } from './useLiveSimStore';

/**
 * Document open in the editor: a saved project (has an id, stored in localStorage per guest id) or the local draft (no id).
 * Drafts autosave to localStorage; diagrams with an id are saved only when Save is clicked.
 * "Unsaved" = useDiagramStore's revision differs from savedRevision.
 */

export const SCRATCH_STORAGE_KEY = 'sdp.scratch.v2';
const DEFAULT_NAME = 'Untitled diagram';

interface DocumentState {
  diagramId: string | null;
  name: string;
  description: string;
  savedRevision: number;
  /** Name/description changed but not yet saved */
  metaDirty: boolean;
  loading: boolean;
  saving: boolean;
  loadError: string | null;

  /** Open the local draft (or the starter diagram if there is none) */
  openScratch: () => void;
  /** Start a new draft from the starter diagram (overwrites the old draft) */
  openNew: () => void;
  openFromApi: (id: string) => Promise<void>;
  /** Overwrite a diagram that has an id; returns false if there is no id yet (needs a name first) */
  save: () => Promise<boolean>;
  /** Save the current content as a new project; returns the id */
  create: (name: string, description: string) => Promise<string>;
  saveVersion: (versionTag: string, name: string, changeLog: string) => Promise<void>;
  /** Replace the current content with an older version (unsaved until Save is clicked) */
  restore: (diagram: Diagram) => void;
  rename: (name: string) => void;
}

function readScratch(): Diagram | null {
  try {
    const raw = localStorage.getItem(SCRATCH_STORAGE_KEY);
    return raw ? parseDiagram(raw) : null;
  } catch {
    return null;
  }
}

const serialize = () => JSON.stringify(useDiagramStore.getState().getDiagram());
const currentRevision = () => useDiagramStore.getState().revision;

export const useDocumentStore = create<DocumentState>()((set, get) => {
  const applyDto = (dto: DiagramDto) => {
    useLiveSimStore.getState().stop();
    useLiveSimStore.getState().dismissTemplate();
    useDiagramStore.getState().setDiagram(parseDiagram(dto.jsonData));
    set({
      diagramId: dto.id,
      name: dto.name || DEFAULT_NAME,
      description: dto.description ?? '',
      savedRevision: currentRevision(),
      metaDirty: false,
      loading: false,
      loadError: null,
    });
  };

  return {
    diagramId: null,
    name: DEFAULT_NAME,
    description: '',
    savedRevision: 0,
    metaDirty: false,
    loading: false,
    saving: false,
    loadError: null,

    openScratch: () => {
      useLiveSimStore.getState().stop();
      useDiagramStore.getState().setDiagram(readScratch() ?? starterDiagram());
      set({ diagramId: null, name: DEFAULT_NAME, description: '', savedRevision: currentRevision(), metaDirty: false, loadError: null });
    },

    openNew: () => {
      try {
        localStorage.setItem(SCRATCH_STORAGE_KEY, JSON.stringify(starterDiagram()));
      } catch {
        // ignore: openScratch falls back to the starter diagram
      }
      useLiveSimStore.getState().dismissTemplate();
      get().openScratch();
    },

    openFromApi: async (id) => {
      set({ loading: true, loadError: null });
      try {
        applyDto(await diagramApi.getById(id));
      } catch (error) {
        set({ loading: false, loadError: error instanceof Error ? error.message : 'Failed to load diagram' });
      }
    },

    save: async () => {
      const { diagramId, name, description } = get();
      if (!diagramId) return false;
      set({ saving: true });
      const revision = currentRevision();
      try {
        await diagramApi.update(diagramId, { name, description, jsonData: serialize() });
        set({ savedRevision: revision, metaDirty: false });
        return true;
      } finally {
        set({ saving: false });
      }
    },

    create: async (name, description) => {
      set({ saving: true });
      const revision = currentRevision();
      try {
        const dto = await diagramApi.create({ name, description, jsonData: serialize() });
        set({ diagramId: dto.id, name: dto.name, description: dto.description ?? '', savedRevision: revision, metaDirty: false });
        return dto.id;
      } finally {
        set({ saving: false });
      }
    },

    saveVersion: async (versionTag, name, changeLog) => {
      const { diagramId } = get();
      if (!diagramId) throw new Error('Save the diagram before creating a version');
      await scenarioApi.create(diagramId, { name, versionTag, changeLog, contentJson: serialize(), isSnapshot: true });
    },

    restore: (diagram) => {
      useLiveSimStore.getState().stop();
      useDiagramStore.getState().setDiagram(diagram);
    },

    rename: (name) => {
      const next = name.trim();
      if (!next || next === get().name) return;
      set({ name: next, metaDirty: true });
    },
  };
});

/** Whether there are unsaved changes */
export const useIsDirty = () => {
  const revision = useDiagramStore((s) => s.revision);
  const saved = useDocumentStore((s) => s.savedRevision);
  const metaDirty = useDocumentStore((s) => s.metaDirty);
  return metaDirty || revision !== saved;
};

/**
 * Autosave the draft (diagram without an id) to localStorage after each change, debounced 500 ms.
 * Call once on the editor page; returns an unsubscribe function.
 */
export function startScratchAutosave(): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const unsubscribe = useDiagramStore.subscribe((state, previous) => {
    if (state.revision === previous.revision || useDocumentStore.getState().diagramId) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        localStorage.setItem(SCRATCH_STORAGE_KEY, serialize());
      } catch {
        // localStorage full or blocked: ignore, the draft is only a convenience
      }
    }, 500);
  });
  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
}
