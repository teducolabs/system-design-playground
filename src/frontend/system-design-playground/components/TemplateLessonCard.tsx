import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, GraduationCap, X } from 'lucide-react';
import { useLiveSimStore } from '../stores/useLiveSimStore';
import { formatSimTime } from '../simulation/format';
import { LOAD_PROFILES } from '../simulation/loadProfiles';

/** Thẻ bài học của template đang mở: cần quan sát gì, mốc sự cố theo thời gian, gợi ý thử tiếp */
export const TemplateLessonCard: React.FC = () => {
  const template = useLiveSimStore((s) => s.activeTemplate);
  const dismiss = useLiveSimStore((s) => s.dismissTemplate);
  const time = useLiveSimStore((s) => s.snapshot?.time ?? null);
  const loadProfile = useLiveSimStore((s) => s.loadProfile);
  const [collapsed, setCollapsed] = useState(false);

  if (!template) return null;

  const profile = LOAD_PROFILES.find((p) => p.id === loadProfile);
  const progress = time === null ? 0 : Math.min(1, time / template.durationSec);

  return (
    <div className="absolute top-4 right-4 z-30 w-80 bg-surface/95 backdrop-blur border border-border rounded-xl shadow-xl">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border">
        <GraduationCap className="w-4 h-4 text-primary shrink-0" />
        <span className="text-xs font-semibold text-white flex-1 truncate">{template.title}</span>
        <button type="button" onClick={() => setCollapsed((c) => !c)} className="p-0.5 text-secondary hover:text-white" title={collapsed ? 'Expand' : 'Collapse'}>
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
        <button type="button" onClick={dismiss} className="p-0.5 text-secondary hover:text-white" title="Close lesson (scripted faults stop running)">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="h-0.5 bg-border">
        <div className="h-full bg-primary transition-all duration-300" style={{ width: `${progress * 100}%` }} />
      </div>

      {!collapsed && (
        <div className="px-3 py-2.5 space-y-3 text-[11px] max-h-[60vh] overflow-y-auto">
          <p className="text-gray-400">
            Run for about {template.durationSec} s of simulated time
            {profile && profile.id !== 'baseline' ? ` with the ${profile.label} scenario` : ''} — at 60× that is about{' '}
            {Math.ceil(template.durationSec / 60)} s.
          </p>

          <div>
            <div className="text-[10px] uppercase tracking-wider text-secondary mb-1">What to watch</div>
            <ul className="space-y-1 list-disc pl-4 text-gray-200">
              {template.watch.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>

          {template.script && template.script.length > 0 && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-secondary mb-1">Timeline</div>
              <ul className="space-y-1">
                {template.script.map((action) => {
                  const done = time !== null && time >= action.at;
                  return (
                    <li key={`${action.at}-${action.label}`} className="flex items-center gap-2">
                      {done ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-label="Happened" />
                      ) : (
                        <Circle className="w-3.5 h-3.5 text-secondary shrink-0" aria-label="Upcoming" />
                      )}
                      <span className="font-mono text-secondary w-10 shrink-0">{formatSimTime(action.at)}</span>
                      <span className={done ? 'text-white' : 'text-gray-400'}>{action.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div>
            <div className="text-[10px] uppercase tracking-wider text-secondary mb-1">Try next</div>
            <ul className="space-y-1 list-disc pl-4 text-gray-300">
              {template.tryNext.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
