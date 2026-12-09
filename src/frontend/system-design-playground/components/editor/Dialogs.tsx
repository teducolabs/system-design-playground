import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

/** Dialog with dimmed backdrop; press Esc or click the backdrop to close */
export const Modal: React.FC<{
  title: string;
  subtitle?: string;
  onClose: () => void;
  width?: string;
  footer?: React.ReactNode;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, onClose, width = 'max-w-lg', footer, headerRight, children }) => {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] bg-gray-900/30 backdrop-blur-[2px] flex items-center justify-center p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`w-full ${width} max-h-[85vh] flex flex-col bg-white border border-border rounded-2xl shadow-2xl`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pt-4 pb-3 border-b border-border">
          <div className="flex-1 min-w-0">
            <h2 className="text-[16px] font-semibold text-ink">{title}</h2>
            {subtitle && <p className="text-[12px] text-muted mt-0.5">{subtitle}</p>}
          </div>
          {headerRight}
          <button type="button" onClick={onClose} className="p-1 -mr-1 text-gray-400 hover:text-ink" aria-label="Close">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex items-center justify-end gap-2 px-5 py-3 border-t border-border bg-gray-50/60 rounded-b-2xl">{footer}</div>}
      </div>
    </div>
  );
};

export const PrimaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', ...props }) => (
  <button
    type="button"
    className={`h-9 px-4 rounded-lg bg-primary text-white text-[13px] font-semibold hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    {...props}
  />
);

export const SecondaryButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className = '', ...props }) => (
  <button
    type="button"
    className={`h-9 px-4 rounded-lg border border-border bg-white text-[13px] font-medium text-ink hover:bg-gray-50 disabled:opacity-50 ${className}`}
    {...props}
  />
);

const inputClass =
  'w-full h-9 rounded-lg border border-border bg-white px-3 text-[13px] text-ink placeholder-gray-400 outline-none focus:border-primary focus:ring-2 focus:ring-primary/10';

export const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <label className="block">
    <span className="block text-[12px] font-medium text-gray-700 mb-1.5">{label}</span>
    {children}
    {hint && <span className="block text-[11px] text-muted mt-1">{hint}</span>}
  </label>
);

/** Name and save a new diagram to the server */
export const SaveDiagramDialog: React.FC<{
  defaultName: string;
  onClose: () => void;
  onSave: (name: string, description: string) => Promise<void>;
}> = ({ defaultName, onClose, onSave }) => {
  const [name, setName] = useState(defaultName === 'Untitled diagram' ? '' : defaultName);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(name.trim(), description.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the diagram');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Save diagram"
      subtitle="Saved diagrams appear in your projects and can have versions."
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton onClick={() => submit()} disabled={busy || !name.trim()}>
            {busy ? 'Saving…' : 'Save diagram'}
          </PrimaryButton>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name">
          <input autoFocus className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="E-commerce checkout" maxLength={200} />
        </Field>
        <Field label="Description" hint="Optional">
          <textarea
            className={`${inputClass} h-20 py-2 resize-none`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What this architecture is for"
            maxLength={1000}
          />
        </Field>
        {error && <p className="text-[12px] text-red-600">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
};

/** Snapshot the current content as a version */
export const SaveVersionDialog: React.FC<{
  onClose: () => void;
  onSave: (versionTag: string, name: string, changeLog: string) => Promise<void>;
}> = ({ onClose, onSave }) => {
  const [versionTag, setVersionTag] = useState('v1.0');
  const [name, setName] = useState('');
  const [changeLog, setChangeLog] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = versionTag.trim() && name.trim();

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      await onSave(versionTag.trim(), name.trim(), changeLog.trim());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the version');
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Save version"
      subtitle="A read-only snapshot you can restore or compare later."
      onClose={onClose}
      footer={
        <>
          <SecondaryButton onClick={onClose}>Cancel</SecondaryButton>
          <PrimaryButton onClick={() => submit()} disabled={busy || !valid}>
            {busy ? 'Saving…' : 'Save version'}
          </PrimaryButton>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-[110px_1fr] gap-3">
          <Field label="Tag">
            <input className={inputClass} value={versionTag} onChange={(e) => setVersionTag(e.target.value)} maxLength={50} />
          </Field>
          <Field label="Name">
            <input autoFocus className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder="Added Redis cache" maxLength={200} />
          </Field>
        </div>
        <Field label="What changed" hint="Optional">
          <textarea className={`${inputClass} h-20 py-2 resize-none`} value={changeLog} onChange={(e) => setChangeLog(e.target.value)} maxLength={2000} />
        </Field>
        {error && <p className="text-[12px] text-red-600">{error}</p>}
        <button type="submit" hidden />
      </form>
    </Modal>
  );
};
