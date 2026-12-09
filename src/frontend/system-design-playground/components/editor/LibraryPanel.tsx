import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useReactFlow } from 'reactflow';
import { ChevronDown, ChevronLeft, ChevronRight, Clock, LayoutGrid, Layers, Search, Zap } from 'lucide-react';
import { COMPONENTS, GROUPS, LIBRARY_DRAG_MIME, SECTIONS, getKind, type CatalogComponent } from '../../catalog';
import { TEMPLATES, type ArchitectureTemplate, type TemplateTier } from '../../templates/templates';
import { useDiagramStore } from '../../stores/useDiagramStore';
import { useLiveSimStore } from '../../stores/useLiveSimStore';
import { FloatingPanel, KindIcon, Kbd } from './ui';

const ALL = 'all';
const TEMPLATES_TAB = 'templates';
const groupLabel = new Map(GROUPS.map((g) => [g.id, g.label]));
const sectionLabel = new Map(SECTIONS.map((s) => [s.id, s.label]));

function matchesComponent(component: CatalogComponent, term: string): boolean {
  if (!term) return true;
  return [component.label, getKind(component.kind).label, groupLabel.get(component.group) ?? '', sectionLabel.get(component.section) ?? ''].some((t) =>
    t.toLowerCase().includes(term),
  );
}

function matchesTemplate(template: ArchitectureTemplate, term: string): boolean {
  if (!term) return true;
  return [template.title, template.description, template.tier].some((t) => t.toLowerCase().includes(term));
}

const TIER_STYLE: Record<TemplateTier, string> = {
  small: 'text-emerald-700 bg-emerald-50 border-emerald-200',
  startup: 'text-sky-700 bg-sky-50 border-sky-200',
  'scale-up': 'text-amber-700 bg-amber-50 border-amber-200',
};

const Chip: React.FC<{ active: boolean; onClick: () => void; label: string; count: number }> = ({ active, onClick, label, count }) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
      active ? 'bg-ink text-white border-ink' : 'bg-white text-gray-600 border-border hover:border-gray-300'
    }`}
  >
    {label} <span className={active ? 'text-white/60' : 'text-gray-400'}>{count}</span>
  </button>
);

/** Thẻ template: bấm để nạp; nếu canvas đang có sơ đồ thì hỏi lại trước khi thay */
const TemplateCard: React.FC<{ template: ArchitectureTemplate }> = ({ template }) => {
  const loadTemplate = useLiveSimStore((s) => s.loadTemplate);
  const active = useLiveSimStore((s) => s.activeTemplate?.id === template.id);
  const hasNodes = useDiagramStore((s) => s.nodes.length > 0);
  const [confirming, setConfirming] = useState(false);

  return (
    <div className={`rounded-xl border p-3 transition-colors ${active ? 'border-primary bg-blue-50/40' : 'border-border hover:border-gray-300 bg-white'}`}>
      <button type="button" className="w-full text-left" onClick={() => (hasNodes ? setConfirming(true) : loadTemplate(template))}>
        <div className="flex items-start justify-between gap-2">
          <span className="text-[13px] font-semibold text-ink">{template.title}</span>
          <span className={`shrink-0 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${TIER_STYLE[template.tier]}`}>{template.tier}</span>
        </div>
        <p className="text-[11px] text-muted leading-snug mt-1">{template.description}</p>
        <div className="flex flex-wrap gap-x-3 mt-2 text-[10px] text-gray-400">
          <span className="flex items-center gap-1"><Layers className="w-3 h-3" />{template.nodes.length} components</span>
          <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{template.durationSec} s lesson</span>
          {template.script?.length ? (
            <span className="flex items-center gap-1 text-amber-600"><Zap className="w-3 h-3" />scripted fault</span>
          ) : null}
        </div>
      </button>
      {confirming && (
        <div className="mt-2 pt-2 border-t border-border">
          <p className="text-[11px] text-gray-600 mb-2">Replace the current diagram? Unsaved changes will be lost.</p>
          <div className="flex gap-2">
            <button
              type="button"
              className="flex-1 px-2 py-1 rounded-md bg-ink text-white text-[11px] font-semibold hover:bg-black"
              onClick={() => {
                setConfirming(false);
                loadTemplate(template);
              }}
            >
              Load template
            </button>
            <button type="button" className="flex-1 px-2 py-1 rounded-md border border-border text-[11px] text-gray-600" onClick={() => setConfirming(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/** Thư viện thành phần nổi bên trái: tìm kiếm, lọc theo vai trò (section), danh sách xếp theo nhà cung cấp; tab Blueprints */
export const LibraryPanel: React.FC<{ collapsed: boolean; onToggle: () => void }> = ({ collapsed, onToggle }) => {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<string>(ALL);
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const searchRef = useRef<HTMLInputElement>(null);
  const addComponent = useDiagramStore((s) => s.addComponent);
  const { screenToFlowPosition } = useReactFlow();
  const term = search.trim().toLowerCase();

  // Phím "/" để nhảy vào ô tìm kiếm
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key !== '/' || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      event.preventDefault();
      if (collapsed) onToggle();
      setTimeout(() => searchRef.current?.focus());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [collapsed, onToggle]);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of COMPONENTS) if (matchesComponent(c, term)) map.set(c.section, (map.get(c.section) ?? 0) + 1);
    return map;
  }, [term]);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  const templateCount = TEMPLATES.filter((t) => matchesTemplate(t, term)).length;

  // Lọc theo vai trò, rồi xếp danh sách theo nhà cung cấp (Generic, Open source, AWS...)
  const groups = useMemo(() => {
    const visible = COMPONENTS.filter((c) => (tab === ALL || c.section === tab) && matchesComponent(c, term));
    return GROUPS.map((group) => ({
      ...group,
      items: visible.filter((c) => c.group === group.id).sort((a, b) => a.label.localeCompare(b.label)),
    })).filter((group) => group.items.length > 0);
  }, [tab, term]);

  const addAtCenter = (component: CatalogComponent) => {
    const center = screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    addComponent(component.id, { x: center.x - 114, y: center.y - 40 });
  };

  if (collapsed) {
    return (
      <FloatingPanel className="absolute top-4 left-4 z-20 p-1">
        <button type="button" onClick={onToggle} className="flex items-center gap-2 px-2.5 py-1.5 text-[13px] font-semibold text-ink" title="Open component list">
          <LayoutGrid className="w-4 h-4 text-muted" />
          Components
          <ChevronRight className="w-4 h-4 text-muted" />
        </button>
      </FloatingPanel>
    );
  }

  return (
    <FloatingPanel className="absolute top-4 left-4 bottom-4 z-20 w-[264px] flex flex-col overflow-hidden">
      <div className="px-4 pt-3.5 pb-3 space-y-3 border-b border-border">
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-muted" />
          <span className="text-[14px] font-semibold text-ink">Components</span>
          <span className="text-[11px] px-1.5 rounded-md bg-gray-100 text-muted">{COMPONENTS.length}</span>
          <button type="button" onClick={onToggle} className="ml-auto text-muted hover:text-ink" title="Collapse component list">
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            ref={searchRef}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && (e.target as HTMLInputElement).blur()}
            placeholder="Find a component, e.g. Kafka or S3"
            className="w-full h-9 pl-8 pr-8 rounded-lg border border-border bg-white text-[13px] text-ink placeholder-gray-400 outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
          />
          <span className="absolute right-2 top-1/2 -translate-y-1/2"><Kbd>/</Kbd></span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Chip active={tab === ALL} onClick={() => setTab(ALL)} label="All" count={total} />
          {SECTIONS.map((section) => (
            <Chip key={section.id} active={tab === section.id} onClick={() => setTab(section.id)} label={section.label} count={counts.get(section.id) ?? 0} />
          ))}
          <Chip active={tab === TEMPLATES_TAB} onClick={() => setTab(TEMPLATES_TAB)} label="Blueprints" count={templateCount} />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        {tab === TEMPLATES_TAB ? (
          <div className="px-3 space-y-2">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted">Reference architectures — load one and press Run</p>
            {TEMPLATES.filter((t) => matchesTemplate(t, term)).map((template) => (
              <TemplateCard key={template.id} template={template} />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <p className="px-4 py-8 text-center text-[12px] text-muted">No components match “{search}”.</p>
        ) : (
          groups.map((group) => {
            const closed = closedGroups[group.id];
            return (
              <div key={group.id} className="mb-1">
                <button
                  type="button"
                  onClick={() => setClosedGroups((s) => ({ ...s, [group.id]: !closed }))}
                  className="w-full flex items-center justify-between px-4 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted hover:text-ink"
                >
                  <span className="flex items-center gap-1">
                    {closed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    {group.label}
                  </span>
                  <span>{group.items.length}</span>
                </button>
                {!closed &&
                  group.items.map((component) => (
                    <div
                      key={component.id}
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData(LIBRARY_DRAG_MIME, component.id);
                        event.dataTransfer.effectAllowed = 'move';
                      }}
                      onDoubleClick={() => addAtCenter(component)}
                      title={`Drag onto the canvas (or double-click) to add ${component.label}`}
                      className="mx-2 flex items-center gap-2.5 px-2 py-1.5 rounded-lg cursor-grab active:cursor-grabbing hover:bg-gray-50"
                    >
                      <KindIcon kind={component.kind} icon={component.icon} size="sm" />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-ink truncate">{component.label}</div>
                        <div className="text-[11px] text-muted truncate">
                          {getKind(component.kind).label}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            );
          })
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-border text-[11px] text-muted space-y-0.5">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          Every block runs a live load model
        </div>
        <div>
          Tip: click a wire, then <Kbd>Delete</Kbd> to cut it.
        </div>
      </div>
    </FloatingPanel>
  );
};
