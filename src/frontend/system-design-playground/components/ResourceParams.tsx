import React, { useEffect, useState } from 'react';
import { Cpu, RotateCcw } from 'lucide-react';
import {
  findComponent,
  getBasicComponent,
  getKind,
  resolveParams,
  sanitizeParam,
  type ComponentKindId,
  type ParamDefinition,
  type ParamValues,
} from '../catalog';

interface ParamInputProps {
  definition: ParamDefinition;
  value: number;
  onCommit: (value: number) => void;
}

/**
 * Ô nhập số giữ bản nháp khi đang gõ và chỉ ghi vào store khi blur/Enter,
 * để việc ép min/max không chặn người dùng giữa chừng (ví dụ gõ "512" khi min = 128).
 */
const ParamInput: React.FC<ParamInputProps> = ({ definition, value, onCommit }) => {
  const [draft, setDraft] = useState(String(value));

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number(draft);
    if (draft.trim() === '' || !Number.isFinite(parsed)) {
      setDraft(String(value));
      return;
    }
    onCommit(parsed);
  };

  return (
    <div className="flex items-center justify-between gap-3">
      <label className="text-xs text-gray-400 flex-1" htmlFor={`param-${definition.key}`} title={definition.help}>
        {definition.label}
      </label>
      <div className="relative w-28 shrink-0">
        <input
          id={`param-${definition.key}`}
          className="w-full bg-background border border-border rounded-md pl-2 pr-9 py-1.5 text-sm text-white text-right font-mono focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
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
        />
        {definition.unit && (
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-gray-500 pointer-events-none">
            {definition.unit}
          </span>
        )}
      </div>
    </div>
  );
};

interface ResourceParamsProps {
  kind: ComponentKindId;
  componentId?: string;
  params?: ParamValues;
  onChange: (params: ParamValues) => void;
}

/** Panel tham số tài nguyên, sinh tự động từ schema của kind trong catalog */
export const ResourceParams: React.FC<ResourceParamsProps> = ({ kind, componentId, params, onChange }) => {
  const definition = getKind(kind);
  const component = findComponent(componentId) ?? getBasicComponent(kind);
  const values = resolveParams(kind, component, params);

  const groups = definition.params.reduce<Record<string, ParamDefinition[]>>((acc, param) => {
    (acc[param.group] ??= []).push(param);
    return acc;
  }, {});

  const handleCommit = (key: string, raw: number) => {
    const sanitized = sanitizeParam(kind, key, raw);
    if (sanitized === undefined) return;
    onChange({ ...values, [key]: sanitized });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-[10px] font-bold uppercase tracking-wider text-secondary flex items-center gap-2">
          <Cpu className="w-3.5 h-3.5" />
          Resources · {definition.label}
        </h4>
        <button
          type="button"
          className="text-[10px] text-secondary hover:text-white flex items-center gap-1"
          onClick={() => onChange(resolveParams(kind, component))}
          title="Reset to catalog defaults"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      {Object.entries(groups).map(([group, groupParams]) => (
        <div key={group} className="space-y-2">
          <div className="text-[10px] uppercase tracking-wider text-gray-500">{group}</div>
          {groupParams.map((param) => (
            <ParamInput
              key={param.key}
              definition={param}
              value={values[param.key]}
              onCommit={(value) => handleCommit(param.key, value)}
            />
          ))}
        </div>
      ))}
    </div>
  );
};
