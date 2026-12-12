import React from 'react';
import { Check, ExternalLink, Loader2 } from 'lucide-react';
import type { ActionStep, GroundingSource } from '../utils/chatLogic';
import type { TaskSummaryCard } from '../utils/hushServices';

interface LiveActionTrailProps {
  actions: ActionStep[];
  isActive: boolean;
}

export const LiveActionTrail: React.FC<LiveActionTrailProps> = ({
  actions,
  isActive,
}) => {
  if (actions.length === 0) return null;
  const activeStep = actions.find((a) => a.status === 'active') ?? actions[actions.length - 1];

  return (
    <div
      data-testid="live-action-trail"
      className="my-1.5 space-y-1.5"
    >
      {isActive && activeStep && (
        <div className="flex items-center gap-2 py-1 text-sm font-medium text-[var(--hush-ink)]">
          <span>{activeStep.label}</span>
          <span className="inline-flex gap-1" aria-hidden="true">
            <span className="hush-thinking-dot h-1.5 w-1.5 rounded-full bg-[var(--hush-accent)]" />
            <span className="hush-thinking-dot h-1.5 w-1.5 rounded-full bg-[var(--hush-accent)]" />
            <span className="hush-thinking-dot h-1.5 w-1.5 rounded-full bg-[var(--hush-accent)]" />
          </span>
        </div>
      )}

      <ul className="space-y-1 pl-0.5 text-xs text-[var(--hush-muted)]">
        {actions.map((act) => (
          <li key={act.id} className="flex items-center gap-2">
            {act.status === 'active' ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--hush-accent)]" />
            ) : (
              <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            )}
            <span
              className={
                act.status === 'active'
                  ? 'text-[var(--hush-ink)]'
                  : 'text-[var(--hush-muted)]'
              }
            >
              {act.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

interface TaskCardsListProps {
  cards: TaskSummaryCard[];
}

export const TaskCardsList: React.FC<TaskCardsListProps> = ({ cards }) => {
  if (!cards || cards.length === 0) return null;

  return (
    <div className="my-3 space-y-2.5">
      {cards.map((card) => (
        <div
          key={card.referenceCode}
          className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-4"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-base font-medium text-[var(--hush-ink)]">
              {card.title}
            </h3>
            <span className="font-mono text-xs text-[var(--hush-muted)] tabular-nums">
              {card.referenceCode}
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--hush-muted)]">
            {card.category} · {card.status}
          </p>
          <ul className="mt-2.5 space-y-1 border-t border-[var(--hush-line)] pt-2.5 text-sm text-[var(--hush-ink)]">
            {card.steps.map((step, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--hush-accent)]" />
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};

interface SourcesListProps {
  sources: GroundingSource[];
}

export const SourcesList: React.FC<SourcesListProps> = ({ sources }) => {
  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-3 border-t border-[var(--hush-line)] pt-2.5">
      <p className="mb-1.5 text-xs font-medium text-[var(--hush-muted)]">
        Verified sources
      </p>
      <div className="flex flex-wrap gap-2">
        {sources.map((src) => (
          <a
            key={src.uri}
            href={src.uri}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[34px] max-w-[260px] items-center gap-1.5 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card2)] px-3 py-1 text-xs text-[var(--hush-ink)] transition-colors hover:border-[var(--hush-accent)]/70"
          >
            <span className="truncate">{src.title}</span>
            <ExternalLink className="h-3 w-3 shrink-0 text-[var(--hush-muted)]" />
          </a>
        ))}
      </div>
    </div>
  );
};
