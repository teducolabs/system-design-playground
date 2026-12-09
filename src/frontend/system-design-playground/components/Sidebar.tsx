import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, Zap } from 'lucide-react';
import { COMPONENTS, GROUPS, LIBRARY_DRAG_MIME, SECTIONS, getIconName, getKind, type CatalogComponent } from '../catalog';
import { getIcon } from '../catalog/iconRegistry';
import { TemplateList, matchesTemplate } from './TemplateList';
import { TEMPLATES } from '../templates/templates';

const ALL_GROUPS = 'all';
const TEMPLATES_TAB = 'templates';

const groupLabelById = new Map(GROUPS.map((g) => [g.id, g.label]));

function matchesSearch(component: CatalogComponent, term: string): boolean {
  if (!term) return true;
  const kindLabel = getKind(component.kind).label;
  const groupLabel = groupLabelById.get(component.group) ?? '';
  return [component.label, kindLabel, groupLabel].some((text) => text.toLowerCase().includes(term));
}

export const Sidebar: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>(ALL_GROUPS);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const term = searchTerm.trim().toLowerCase();

  // Số mục mỗi nhóm, tính theo ô tìm kiếm để người dùng thấy nhóm nào còn kết quả
  const groupCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const component of COMPONENTS) {
      if (matchesSearch(component, term)) {
        counts.set(component.group, (counts.get(component.group) ?? 0) + 1);
      }
    }
    return counts;
  }, [term]);

  const sections = useMemo(() => {
    const visible = COMPONENTS.filter(
      (component) =>
        (activeGroup === ALL_GROUPS || component.group === activeGroup) && matchesSearch(component, term)
    );
    return SECTIONS.map((section) => ({
      ...section,
      items: visible
        .filter((component) => component.section === section.id)
        .sort((a, b) => a.label.localeCompare(b.label)),
    })).filter((section) => section.items.length > 0);
  }, [activeGroup, term]);

  const totalVisible = Array.from(groupCounts.values()).reduce((sum, count) => sum + count, 0);

  const onDragStart = (event: React.DragEvent, component: CatalogComponent) => {
    event.dataTransfer.setData(LIBRARY_DRAG_MIME, component.id);
    // Giữ key cũ để các listener khác vẫn nhận được
    event.dataTransfer.setData('application/reactflow', component.id);
    event.dataTransfer.effectAllowed = 'move';
  };

  const toggleSection = (sectionId: string) =>
    setCollapsed((state) => ({ ...state, [sectionId]: !state[sectionId] }));

  const chipClass = (active: boolean) =>
    `px-2 py-0.5 rounded-full text-[10px] font-medium border transition-colors ${
      active
        ? 'bg-primary/20 border-primary/60 text-white'
        : 'bg-background border-border text-secondary hover:text-white hover:border-gray-500'
    }`;

  return (
    <aside className="w-64 bg-surface border-r border-border flex flex-col shrink-0 z-10 h-full">
      {/* Search */}
      <div className="p-4 pb-3 border-b border-border space-y-3">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-secondary w-4 h-4" />
          <input
            className="w-full bg-background border border-border rounded-md py-1.5 pl-8 pr-3 text-xs text-white placeholder-secondary focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
            placeholder="Search Postgres, Redis, Lambda..."
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {/* Group filter */}
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={chipClass(activeGroup === ALL_GROUPS)} onClick={() => setActiveGroup(ALL_GROUPS)}>
            All <span className="opacity-60">{totalVisible}</span>
          </button>
          {GROUPS.map((group) => (
            <button
              key={group.id}
              type="button"
              className={chipClass(activeGroup === group.id)}
              onClick={() => setActiveGroup(group.id)}
            >
              {group.label} <span className="opacity-60">{groupCounts.get(group.id) ?? 0}</span>
            </button>
          ))}
          <button type="button" className={chipClass(activeGroup === TEMPLATES_TAB)} onClick={() => setActiveGroup(TEMPLATES_TAB)}>
            Templates <span className="opacity-60">{TEMPLATES.filter((t) => matchesTemplate(t, term)).length}</span>
          </button>
        </div>
      </div>

      {/* Library List */}
      <div className="flex-1 overflow-y-auto py-2">
        {activeGroup === TEMPLATES_TAB && <TemplateList searchTerm={term} />}
        {activeGroup !== TEMPLATES_TAB && sections.length === 0 && (
          <p className="px-4 py-6 text-xs text-secondary text-center">No components match “{searchTerm}”.</p>
        )}
        {activeGroup !== TEMPLATES_TAB && sections.map((section) => {
          const isCollapsed = collapsed[section.id];
          return (
            <div key={section.id} className="mb-2">
              <button
                type="button"
                className="w-full flex items-center justify-between px-4 py-1.5 text-[10px] uppercase font-bold text-secondary tracking-wider hover:text-white"
                onClick={() => toggleSection(section.id)}
              >
                <span className="flex items-center gap-1">
                  {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  {section.label}
                </span>
                <span className="font-mono">{section.items.length}</span>
              </button>
              {!isCollapsed && (
                <div className="px-2">
                  {section.items.map((component) => {
                    const Icon = getIcon(getIconName(component, component.kind));
                    return (
                      <div
                        key={component.id}
                        className="flex items-center gap-2.5 px-2 py-1.5 rounded border border-transparent hover:bg-surface-hover hover:border-border cursor-grab active:cursor-grabbing active:bg-primary/10 active:border-primary/50 transition-colors"
                        draggable
                        onDragStart={(event) => onDragStart(event, component)}
                        title={`${component.label} — ${getKind(component.kind).label}`}
                      >
                        <div className="w-7 h-7 rounded-md bg-background border border-border flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-gray-300" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-gray-200 truncate">{component.label}</div>
                          <div className="text-[10px] text-secondary truncate">
                            {groupLabelById.get(component.group)} · {getKind(component.kind).label}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-border bg-background/50">
        <div className="flex items-center gap-3 p-3 bg-primary/10 border border-primary/20 rounded-lg">
          <Zap className="text-primary w-4 h-4" />
          <div className="flex flex-col">
            <span className="text-xs font-medium text-white">{COMPONENTS.length} components</span>
            <span className="text-[10px] text-secondary">Drag onto the canvas to add.</span>
          </div>
        </div>
      </div>
    </aside>
  );
};
