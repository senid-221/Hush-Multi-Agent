import React from 'react';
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

interface ModelPopoverProps {
  open: boolean;
  model: ModelChoice;
  onSelect: (model: ModelChoice) => void;
}

export const ModelPopover: React.FC<ModelPopoverProps> = ({
  open,
  model,
  onSelect,
}) => {
  if (!open) return null;

  const options: Array<{ id: ModelChoice; label: string; desc: string }> = [
    {
      id: 'hush-core',
      label: 'Hush Core',
      desc: 'Balanced reasoning and clarity',
    },
    {
      id: 'hush-mini',
      label: 'Hush Mini',
      desc: 'Fast, lightweight responses',
    },
  ];

  return (
    <div
      role="menu"
      aria-label="Select model"
      className="absolute right-0 bottom-full z-30 mb-3 w-60 rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-2 shadow-2xl"
    >
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          role="menuitemradio"
          aria-checked={model === opt.id}
          onClick={() => onSelect(opt.id)}
          className="flex min-h-[44px] w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-[var(--hush-btn)]"
        >
          <div>
            <span className="block text-sm font-medium text-[var(--hush-ink)]">
              {opt.label}
            </span>
            <span className="block text-xs text-[var(--hush-muted)]">
              {opt.desc}
            </span>
          </div>
          {model === opt.id && (
            <Check className="h-4 w-4 shrink-0 text-[var(--hush-accent)]" />
          )}
        </button>
      ))}
    </div>
  );
};
