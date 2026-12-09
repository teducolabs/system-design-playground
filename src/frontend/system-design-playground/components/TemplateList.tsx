import React, { useState } from 'react';
import { Clock, Layers, Zap } from 'lucide-react';
import { TEMPLATES, type ArchitectureTemplate, type TemplateTier } from '../templates/templates';
import { useLiveSimStore } from '../stores/useLiveSimStore';
import { useDiagramStore } from '../stores/useDiagramStore';

const TIER_STYLE: Record<TemplateTier, string> = {
  small: 'text-emerald-300 border-emerald-500/40 bg-emerald-500/10',
  startup: 'text-sky-300 border-sky-500/40 bg-sky-500/10',
  'scale-up': 'text-amber-300 border-amber-500/40 bg-amber-500/10',
};

export function matchesTemplate(template: ArchitectureTemplate, term: string): boolean {
  if (!term) return true;
  return [template.title, template.description, template.tier].some((text) => text.toLowerCase().includes(term));
}

/** Danh sách kiến trúc mẫu trong thư viện. Nạp template sẽ thay sơ đồ hiện tại (có xác nhận). */
export const TemplateList: React.FC<{ searchTerm: string }> = ({ searchTerm }) => {
  const loadTemplate = useLiveSimStore((s) => s.loadTemplate);
  const activeId = useLiveSimStore((s) => s.activeTemplate?.id);
  const nodeCount = useDiagramStore((s) => s.nodes.length);
  const [confirming, setConfirming] = useState<string | null>(null);

  const templates = TEMPLATES.filter((template) => matchesTemplate(template, searchTerm));

  const handleClick = (template: ArchitectureTemplate) => {
    if (nodeCount === 0) {
      loadTemplate(template);
      return;
    }
    setConfirming(template.id);
  };

  if (templates.length === 0) {
    return <p className="px-4 py-6 text-xs text-secondary text-center">No templates match “{searchTerm}”.</p>;
  }

  return (
    <div className="px-2 space-y-2">
      <p className="px-2 text-[10px] uppercase font-bold text-secondary tracking-wider">Reference architectures — load one and press Run</p>
      {templates.map((template) => {
        const active = template.id === activeId;
        return (
          <div
            key={template.id}
            className={`rounded-lg border p-3 transition-colors ${
              active ? 'border-primary/60 bg-primary/10' : 'border-border bg-background/40 hover:border-gray-500'
            }`}
          >
            <button type="button" className="w-full text-left" onClick={() => handleClick(template)}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs font-semibold text-white">{template.title}</span>
                <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${TIER_STYLE[template.tier]}`}>{template.tier}</span>
              </div>
              <p className="text-[11px] text-gray-400 leading-snug">{template.description}</p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-2 text-[10px] text-secondary">
                <span className="flex items-center gap-1">
                  <Layers className="w-3 h-3" />
                  {template.nodes.length} components
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {template.durationSec} s lesson
                </span>
                {template.script && template.script.length > 0 && (
                  <span className="flex items-center gap-1 text-amber-300/90">
                    <Zap className="w-3 h-3" />
                    scripted fault
                  </span>
                )}
              </div>
            </button>
            {confirming === template.id && (
              <div className="mt-2 pt-2 border-t border-border">
                <p className="text-[11px] text-amber-200 mb-2">Replace the current diagram? Unsaved changes will be lost.</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="flex-1 px-2 py-1 rounded-md bg-primary text-white text-[11px] font-semibold hover:bg-primary-hover"
                    onClick={() => {
                      setConfirming(null);
                      loadTemplate(template);
                    }}
                  >
                    Load template
                  </button>
                  <button
                    type="button"
                    className="flex-1 px-2 py-1 rounded-md border border-border text-[11px] text-gray-300 hover:text-white"
                    onClick={() => setConfirming(null)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
