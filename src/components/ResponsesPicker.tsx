import React from 'react';
import { ArrowUpRight } from 'lucide-react';
import {
  SERVICE_ROLES,
  type HushServiceRole,
  type ResponseDeliveryMode,
} from '../utils/hushServices';

interface ResponsesPickerProps {
  serviceRole: HushServiceRole;
  deliveryMode: ResponseDeliveryMode;
  onSelectRole: (role: HushServiceRole) => void;
  onSelectDeliveryMode: (mode: ResponseDeliveryMode) => void;
  onPushPrompt: (prompt: string, role: HushServiceRole) => void;
}

const DELIVERY_MODES: Array<{ id: ResponseDeliveryMode; label: string }> = [
  { id: 'direct', label: 'Direct Answer' },
  { id: 'task-tracker', label: 'Task Progress' },
  { id: 'clarify', label: 'Guided Questions' },
];

export const ResponsesPicker: React.FC<ResponsesPickerProps> = ({
  serviceRole,
  deliveryMode,
  onSelectRole,
  onSelectDeliveryMode,
  onPushPrompt,
}) => {
  const activeRoleMeta =
    SERVICE_ROLES.find((r) => r.id === serviceRole) ?? SERVICE_ROLES[0];

  return (
    <section
      aria-label="Responses and service picker"
      className="mx-auto mt-5 w-full max-w-[710px] text-left"
    >
      {/* Service role selector */}
      <div
        role="tablist"
        aria-label="Service focus"
        className="flex flex-wrap justify-center gap-1.5"
      >
        {SERVICE_ROLES.map((role) => {
          const isSelected = role.id === serviceRole;
          return (
            <button
              key={role.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectRole(role.id)}
              className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)] ${
                isSelected
                  ? 'border-[var(--hush-accent)] bg-[var(--hush-accent)]/15 text-[var(--hush-ink)]'
                  : 'border-[var(--hush-line)] bg-[var(--hush-card)] text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
              }`}
            >
              {role.label}
            </button>
          );
        })}
      </div>

      {/* Active role summary + response delivery mode */}
      <div className="mt-4 rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)]/90 p-3.5 backdrop-blur-sm">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-[var(--hush-muted)]">
            {activeRoleMeta.shortDesc}
          </p>

          <div
            role="group"
            aria-label="Response delivery mode"
            className="inline-flex shrink-0 rounded-xl bg-[var(--hush-bg)] p-1"
          >
            {DELIVERY_MODES.map((m) => {
              const active = deliveryMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectDeliveryMode(m.id)}
                  className={`min-h-[34px] rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--hush-btn)] text-[var(--hush-ink)]'
                      : 'text-[var(--hush-muted)] hover:text-[var(--hush-ink)]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick-push task actions */}
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {activeRoleMeta.quickPrompts.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onPushPrompt(item.prompt, activeRoleMeta.id)}
              className="group flex min-h-[44px] items-center justify-between gap-2 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card)] px-3.5 py-2 text-left text-sm text-[var(--hush-ink)] transition-colors hover:border-[var(--hush-accent)]/70 hover:bg-[var(--hush-btn)] focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
            >
              <span className="truncate font-medium">{item.label}</span>
              <ArrowUpRight className="h-4 w-4 shrink-0 text-[var(--hush-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--hush-ink)]" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
