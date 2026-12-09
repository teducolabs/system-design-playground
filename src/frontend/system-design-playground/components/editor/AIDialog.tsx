import React, { useState } from 'react';
import { Copy, Loader2 } from 'lucide-react';
import { useAIAnalysis } from '../../hooks/useAIAnalysis';
import { useDiagramStore } from '../../stores/useDiagramStore';
import { useDocumentStore } from '../../stores/useDocumentStore';
import type { AIAnalysisType } from '../../services/types/ai.types';
import { toast } from '../Toast';
import { Field, Modal, PrimaryButton, SecondaryButton } from './Dialogs';

const ANALYSES: { value: AIAnalysisType; label: string; description: string }[] = [
  { value: 'architecture', label: 'Architecture review', description: 'Strengths, risks and single points of failure' },
  { value: 'performance', label: 'Performance', description: 'Latency, throughput and scaling bottlenecks' },
  { value: 'security', label: 'Security', description: 'Exposure, trust boundaries and data protection' },
  { value: 'patterns', label: 'Design patterns', description: 'Which patterns this uses and what fits better' },
  { value: 'documentation', label: 'Documentation', description: 'Markdown write-up of the architecture' },
  { value: 'cost', label: 'Cost estimate', description: 'Monthly running cost for a given traffic level' },
];

const inputClass =
  'w-full h-9 rounded-lg border border-border bg-white px-3 text-[13px] text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/10';

/** Send the diagram (schema v2) to the AI endpoints and display the results */
export const AIDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const documentName = useDocumentStore((s) => s.name);
  const nodeCount = useDiagramStore((s) => s.nodes.length);
  const [type, setType] = useState<AIAnalysisType>('architecture');
  const [projectName, setProjectName] = useState(documentName);
  const [trafficPerDay, setTrafficPerDay] = useState(1_000_000);
  const { status, result, error, analyze } = useAIAnalysis();

  const run = () => {
    const diagram = useDiagramStore.getState().getDiagram();
    analyze(type, diagram, {
      projectName: type === 'documentation' ? projectName : undefined,
      expectedTrafficPerDay: type === 'cost' ? trafficPerDay : undefined,
    }).catch(() => undefined);
  };

  const copy = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result);
    toast.success('Copied to clipboard');
  };

  return (
    <Modal
      title="AI analysis"
      subtitle={`Sends the current diagram (${nodeCount} components, with their parameters) to the AI service.`}
      width="max-w-3xl"
      onClose={onClose}
      footer={
        <>
          {result && (
            <SecondaryButton onClick={copy} className="mr-auto inline-flex items-center gap-1.5">
              <Copy className="w-4 h-4" />
              Copy result
            </SecondaryButton>
          )}
          <SecondaryButton onClick={onClose}>Close</SecondaryButton>
          <PrimaryButton onClick={run} disabled={status === 'loading' || nodeCount === 0} className="inline-flex items-center gap-1.5">
            {status === 'loading' && <Loader2 className="w-4 h-4 animate-spin" />}
            {status === 'loading' ? 'Analyzing…' : 'Run analysis'}
          </PrimaryButton>
        </>
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
        {ANALYSES.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setType(option.value)}
            aria-pressed={type === option.value}
            className={`text-left rounded-xl border p-3 transition-colors ${
              type === option.value ? 'border-primary bg-blue-50/50' : 'border-border hover:border-gray-300'
            }`}
          >
            <div className="text-[13px] font-semibold text-ink">{option.label}</div>
            <div className="text-[11px] text-muted mt-0.5 leading-snug">{option.description}</div>
          </button>
        ))}
      </div>

      {type === 'documentation' && (
        <div className="mb-4">
          <Field label="Project name">
            <input className={inputClass} value={projectName} onChange={(e) => setProjectName(e.target.value)} />
          </Field>
        </div>
      )}
      {type === 'cost' && (
        <div className="mb-4">
          <Field label="Expected requests per day">
            <input type="number" min={0} className={inputClass} value={trafficPerDay} onChange={(e) => setTrafficPerDay(Number(e.target.value))} />
          </Field>
        </div>
      )}

      {error && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700">{error}</div>}
      {result && (
        <pre className="whitespace-pre-wrap rounded-xl border border-border bg-gray-50 p-4 text-[12.5px] leading-relaxed text-gray-800 font-sans">
          {result}
        </pre>
      )}
    </Modal>
  );
};
