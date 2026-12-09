import { create } from 'zustand';
import { diagramApi, type DiagramDto } from '../services/api';
import { scenarioApi } from '../services/scenario.service';
import { parseDiagram, starterDiagram, type Diagram } from '../diagram/model';
import { useDiagramStore } from './useDiagramStore';
import { useLiveSimStore } from './useLiveSimStore';

/**
 * Tài liệu đang mở trong editor: sơ đồ đã lưu trên API (có id) hoặc bản nháp cục bộ (không id).
 * Bản nháp tự lưu vào localStorage; sơ đồ có id chỉ lưu khi bấm Save.
 * "Chưa lưu" = revision của useDiagramStore khác savedRevision.
 */

export const SCRATCH_STORAGE_KEY = 'sdp.scratch.v2';
const DEFAULT_NAME = 'Untitled diagram';

interface DocumentState {
  diagramId: string | null;
  name: string;
  description: string;
  savedRevision: number;
  /** Tên/mô tả đã đổi nhưng chưa lưu */
  metaDirty: boolean;
  loading: boolean;
  saving: boolean;
  loadError: string | null;

  /** Mở bản nháp cục bộ (hoặc sơ đồ khởi đầu nếu chưa có) */
  openScratch: () => void;
  /** Bắt đầu bản nháp mới từ sơ đồ khởi đầu (ghi đè bản nháp cũ) */
  openNew: () => void;
  openFromApi: (id: string) => Promise<void>;
  /** Lưu đè sơ đồ đã có id; trả false nếu chưa có id (cần đặt tên trước) */
  save: () => Promise<boolean>;
  /** Tạo sơ đồ mới trên API từ nội dung hiện tại, trả về id */
  create: (name: string, description: string) => Promise<string>;
  saveVersion: (versionTag: string, name: string, changeLog: string) => Promise<void>;
  /** Thay nội dung hiện tại bằng một phiên bản cũ (chưa lưu cho tới khi bấm Save) */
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
        // bỏ qua: openScratch sẽ rơi về sơ đồ khởi đầu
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

/** Có thay đổi chưa lưu không */
export const useIsDirty = () => {
  const revision = useDiagramStore((s) => s.revision);
  const saved = useDocumentStore((s) => s.savedRevision);
  const metaDirty = useDocumentStore((s) => s.metaDirty);
  return metaDirty || revision !== saved;
};

/**
 * Tự lưu bản nháp (sơ đồ chưa có id) vào localStorage sau mỗi thay đổi, trễ 500 ms.
 * Gọi một lần ở trang editor; trả về hàm huỷ đăng ký.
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
        // localStorage đầy hoặc bị chặn: bỏ qua, bản nháp chỉ là tiện ích
      }
    }, 500);
  });
  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
}
