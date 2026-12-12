import React, { useEffect, useState } from 'react';
import type { ParamDefinition } from '../../catalog';

/** Number input: keeps a draft while typing and commits only on blur/Enter, so min/max clamping does not interrupt the user mid-edit */
export const NumberField: React.FC<{ definition: ParamDefinition; value: number; onCommit: (value: number) => void }> = ({ definition, value, onCommit }) => {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => setDraft(String(value)), [value]);
  if (definition.options) {
    return (
      <div className="flex items-center justify-between gap-3 py-1">
        <label htmlFor={`param-${definition.key}`} className="text-[13px] text-gray-700" title={definition.help}>
          {definition.label}
        </label>
        <select
          id={`param-${definition.key}`}
          value={value}
          title={definition.help}
          onChange={(e) => onCommit(Number(e.target.value))}
          className="w-[150px] h-8 rounded-lg border border-border bg-white px-2 text-[13px] text-ink outline-none focus:border-primary"
        >
          {definition.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
    );
  }
  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(parsed)) setDraft(String(value));
    else onCommit(parsed);
  };
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <label htmlFor={`param-${definition.key}`} className="text-[13px] text-gray-700" title={definition.help}>
        {definition.label}
      </label>
      <div className="relative w-[104px] shrink-0">
        <input
          id={`param-${definition.key}`}
          type="number"
          inputMode="decimal"
          min={definition.min}
          max={definition.max}
          step={definition.step ?? (definition.integer ? 1 : 'any')}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') setDraft(String(value));
          }}
          className={`w-full h-8 rounded-lg border border-border bg-white pl-2.5 ${definition.unit ? 'pr-9' : 'pr-2.5'} text-[13px] text-ink tabular-nums outline-none focus:border-primary focus:ring-2 focus:ring-primary/10`}
        />
        {definition.unit && <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] text-gray-400 pointer-events-none">{definition.unit}</span>}
      </div>
    </div>
  );
};
