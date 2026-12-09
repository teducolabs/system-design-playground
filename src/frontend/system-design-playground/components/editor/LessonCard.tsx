import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronUp, Circle, GraduationCap, X } from 'lucide-react';
import { MAX_SPEED, useLiveSimStore } from '../../stores/useLiveSimStore';
import { formatSimTime } from '../../simulation/format';
import { LOAD_PROFILES } from '../../simulation/loadProfiles';
import { FloatingPanel, SectionTitle } from './ui';

/** Thẻ bài học của template đang mở: cần quan sát gì, mốc sự cố theo thời gian, gợi ý thử tiếp */
export const LessonCard: React.FC = () => {
  const template = useLiveSimStore((s) => s.activeTemplate);
  const dismiss = useLiveSimStore((s) => s.dismissTemplate);
  const time = useLiveSimStore((s) => s.snapshot?.time ?? null);
  const loadProfile = useLiveSimStore((s) => s.loadProfile);
  const [collapsed, setCollapsed] = useState(false);

  if (!template) return null;

  const profile = LOAD_PROFILES.find((p) => p.id === loadProfile);
  const progress = time === null ? 0 : Math.min(1, time / template.durationSec);

  return (
    <FloatingPanel className="w-[304px] max-h-full flex flex-col overflow-hidden">
      <div className="flex items-center gap-2.5 px-4 py-3">
        <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
          <GraduationCap className="w-4 h-4 text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold text-ink truncate">{template.title}</div>
          <div className="text-[11px] text-muted">Lesson · {template.durationSec} s simulated</div>
        </div>
        <button type="button" onClick={() => setCollapsed((c) => !c)} className="p-1 text-gray-400 hover:text-ink" title={collapsed ? 'Expand' : 'Collapse'}>
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
        <button type="button" onClick={dismiss} className="p-1 text-gray-400 hover:text-ink" title="Close lesson (scripted faults stop running)">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="h-1 bg-gray-100">
        <div className="h-full bg-primary transition-[width] duration-300" style={{ width: `${progress * 100}%` }} />
      </div>

      {!collapsed && (
        <div className="px-4 py-3 space-y-4 text-[12px] overflow-y-auto">
          <p className="text-muted">
            Press Run{profile && profile.id !== 'baseline' ? ` (scenario: ${profile.label})` : ''}. At {MAX_SPEED}× the lesson takes about{' '}
            {Math.ceil(template.durationSec / MAX_SPEED)} s.
          </p>

          <section>
            <SectionTitle>What to watch</SectionTitle>
            <ul className="space-y-1.5 list-disc pl-4 text-gray-700 leading-snug">
              {template.watch.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>

          {template.script && template.script.length > 0 && (
            <section>
              <SectionTitle>Timeline</SectionTitle>
              <ul className="space-y-1.5">
                {template.script.map((action) => {
                  const done = time !== null && time >= action.at;
                  return (
                    <li key={`${action.at}-${action.label}`} className="flex items-center gap-2">
                      {done ? (
                        <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" aria-label="Happened" />
                      ) : (
                        <Circle className="w-4 h-4 text-gray-300 shrink-0" aria-label="Upcoming" />
                      )}
                      <span className="tabular-nums text-muted w-14 shrink-0 whitespace-nowrap">{formatSimTime(action.at)}</span>
                      <span className={done ? 'text-ink font-medium' : 'text-gray-600'}>{action.label}</span>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section>
            <SectionTitle>Try next</SectionTitle>
            <ul className="space-y-1.5 list-disc pl-4 text-gray-700 leading-snug">
              {template.tryNext.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </FloatingPanel>
  );
};
