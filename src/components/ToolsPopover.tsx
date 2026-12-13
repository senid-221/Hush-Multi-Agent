import React, { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import type { ModelChoice, ToolSettings } from '../utils/chatLogic';
import {
  SERVICE_ROLES,
  type HushServiceRole,
  type ResponseDeliveryMode,
} from '../utils/hushServices';

interface ToolsPopoverProps {
  open: boolean;
  tools: ToolSettings;
  serviceRole: HushServiceRole;
  deliveryMode: ResponseDeliveryMode;
  onChange: (next: ToolSettings) => void;
  onChangeRole: (role: HushServiceRole) => void;
  onChangeDeliveryMode: (mode: ResponseDeliveryMode) => void;
}

export const ToolsPopover: React.FC<ToolsPopoverProps> = ({
  open,
  tools,
  serviceRole,
  deliveryMode,
  onChange,
  onChangeRole,
  onChangeDeliveryMode,
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-label="Assistant tools"
      className="absolute bottom-full left-10 z-30 mb-3 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-3 shadow-2xl"
    >
      <p className="px-2 pb-1.5 text-xs font-medium text-[var(--hush-muted)]">
        Specialist focus
      </p>
      <div className="mb-2.5 grid grid-cols-2 gap-1">
        {SERVICE_ROLES.map((role) => (
          <button
            key={role.id}
            type="button"
            onClick={() => onChangeRole(role.id)}
            className={`min-h-[36px] rounded-xl px-2.5 py-1.5 text-left text-xs font-medium truncate transition-colors ${
              serviceRole === role.id
                ? 'bg-[var(--hush-accent)]/20 text-[var(--hush-ink)] ring-1 ring-[var(--hush-accent)]'
                : 'bg-[var(--hush-bg)] text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
            }`}
          >
            {role.label}
          </button>
        ))}
      </div>

      <p className="border-t border-[var(--hush-line)] px-2 pt-2 pb-1 text-xs font-medium text-[var(--hush-muted)]">
        Response delivery
      </p>
      <div className="mb-2 grid grid-cols-3 gap-1 rounded-xl bg-[var(--hush-bg)] p-1">
        {(
          [
            ['direct', 'Direct'],
            ['task-tracker', 'Tasks'],
            ['clarify', 'Guided'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => onChangeDeliveryMode(id)}
            className={`min-h-[32px] rounded-lg text-xs font-medium transition-colors ${
              deliveryMode === id
                ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() =>
          onChange({ ...tools, showReasoning: !tools.showReasoning })
        }
        className="flex min-h-[42px] w-full items-center justify-between rounded-xl px-2 py-1.5 text-left text-sm transition-colors hover:bg-[var(--hush-btn)]"
      >
        <div>
          <span className="block text-xs font-medium text-[var(--hush-ink)]">
            Show action & reasoning log
          </span>
          <span className="block text-[11px] text-[var(--hush-muted)]">
            View step-by-step backend actions
          </span>
        </div>
        <span
          className={`flex h-5 w-5 items-center justify-center rounded-md border ${
            tools.showReasoning
              ? 'border-[var(--hush-accent)] bg-[var(--hush-accent)] text-white'
              : 'border-[var(--hush-line)]'
          }`}
        >
          {tools.showReasoning && <Check className="h-3.5 w-3.5" />}
        </span>
      </button>

      <div className="mt-1.5 border-t border-[var(--hush-line)] pt-2">
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--hush-bg)] p-1">
          <button
            type="button"
            onClick={() => onChange({ ...tools, responseStyle: 'concise' })}
            className={`min-h-[32px] rounded-lg text-xs font-medium transition-colors ${
              tools.responseStyle === 'concise'
                ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
            }`}
          >
            Concise
          </button>
          <button
            type="button"
            onClick={() => onChange({ ...tools, responseStyle: 'detailed' })}
            className={`min-h-[32px] rounded-lg text-xs font-medium transition-colors ${
              tools.responseStyle === 'detailed'
                ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
            }`}
          >
            Detailed
          </button>
        </div>
      </div>
    </div>
  );
};

interface ProviderModelOption {
  id: string; label: string; configured: boolean; defaultModel: string; models: string[];
}
interface ModelPopoverProps {
  open: boolean; model: ModelChoice; onSelect: (model: ModelChoice) => void;
}
export const ModelPopover: React.FC<ModelPopoverProps> = ({ open, model, onSelect }) => {
  const [providers, setProviders] = useState<ProviderModelOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    if (!open || providers.length > 0) return;
    let cancelled = false;
    setLoading(true);
    fetch('/api/ai/providers', { headers: { Accept: 'application/json' } })
      .then(async (response) => { if (!response.ok) throw new Error('Could not load available AI models.'); return response.json(); })
      .then((data: { providers?: ProviderModelOption[] }) => { if (!cancelled) setProviders(Array.isArray(data.providers) ? data.providers : []); })
      .catch((error: unknown) => { if (!cancelled) setLoadError(error instanceof Error ? error.message : 'Could not load models.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, providers.length]);
  if (!open) return null;
  const configuredProviders = providers.filter((provider) => provider.configured);
  const selected = model.includes(':') ? model.split(':', 2) : ['gemini', 'gemini-3.5-flash-lite'];
  return (
    <div role="dialog" aria-label="Select AI provider and model" className="absolute right-0 bottom-full z-30 mb-3 w-[min(340px,calc(100vw-2rem))] rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-3 shadow-2xl">
      <div className="mb-2 flex items-center justify-between px-1"><span className="text-xs font-semibold text-[var(--hush-ink)]">AI provider & model</span>{loading && <span className="text-[11px] text-[var(--hush-muted)]">Loading…</span>}</div>
      {loadError && <p role="alert" className="px-1 py-2 text-xs text-rose-500">{loadError}</p>}
      {!loading && configuredProviders.length === 0 && !loadError && <p className="px-1 py-2 text-xs text-[var(--hush-muted)]">No AI providers are configured yet. Add provider API keys in Hostinger.</p>}
      <div className="max-h-72 space-y-2 overflow-y-auto">
        {configuredProviders.map((provider) => <section key={provider.id} className="rounded-xl border border-[var(--hush-line)] p-2">
          <div className="mb-1.5 flex items-center justify-between"><span className="text-xs font-semibold text-[var(--hush-ink)]">{provider.label}</span><span className="text-[10px] text-emerald-600">Configured</span></div>
          <div className="space-y-1">{provider.models.map((modelId) => {
            const value = `${provider.id}:${modelId}`;
            const active = selected[0] === provider.id && selected[1] === modelId;
            return <button key={modelId} type="button" role="menuitemradio" aria-checked={active} onClick={() => onSelect(value)} className={`flex min-h-9 w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-[var(--hush-btn)] ${active ? 'bg-[var(--hush-accent)]/15 text-[var(--hush-ink)]' : 'text-[var(--hush-muted)]'}`}>
              <span className="break-all">{modelId}</span>{active && <Check className="ml-2 h-4 w-4 shrink-0 text-[var(--hush-accent)]" />}
            </button>;
          })}</div>
        </section>)}
      </div>
      <p className="mt-2 border-t border-[var(--hush-line)] pt-2 text-[10px] leading-relaxed text-[var(--hush-muted)]">Only providers with server-side API keys are shown. Selected model applies to standard chat responses.</p>
    </div>
  );
};
