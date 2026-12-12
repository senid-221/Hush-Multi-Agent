import React from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Maximize2, Minimize2 } from 'lucide-react';
import type { QuestionCardState } from '../utils/chatLogic';

interface QuestionCardProps {
  card: QuestionCardState;
  onSelect: (optionIndex: number) => void;
  onStep: (delta: number) => void;
  onToggleMinimize: () => void;
  onSkip: () => void;
}

export const QuestionCard: React.FC<QuestionCardProps> = ({
  card,
  onSelect,
  onStep,
  onToggleMinimize,
  onSkip,
}) => {
  const question = card.questions[card.currentIndex];
  const total = card.questions.length;
  const selectedIdx = card.selections[card.currentIndex];

  if (!question) return null;

  return (
    <section
      aria-label="Clarifying question"
      className="mt-2 rounded-3xl border border-[var(--hush-line)] bg-[var(--hush-card2)] p-5 shadow-sm"
    >
      <div className="flex items-start gap-2.5">
        <h2 className="font-display flex-1 text-lg leading-snug font-medium text-[var(--hush-ink)]">
          {question.prompt}
        </h2>

        <div className="flex items-center gap-0.5 text-sm whitespace-nowrap text-[var(--hush-muted)]">
          <button
            type="button"
            disabled={card.currentIndex === 0}
            onClick={() => onStep(-1)}
            aria-label="Previous question"
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--hush-btn)] disabled:opacity-35"
          >
            <ChevronLeft className="h-[18px] w-[18px]" />
          </button>
          <span className="tabular-nums">
            {card.currentIndex + 1} of {total}
          </span>
          <button
            type="button"
            disabled={card.currentIndex >= total - 1}
            onClick={() => onStep(1)}
            aria-label="Next question"
            className="flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-[var(--hush-btn)] disabled:opacity-35"
          >
            <ChevronRight className="h-[18px] w-[18px]" />
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleMinimize}
          aria-label={card.minimized ? 'Expand' : 'Collapse'}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--hush-muted)] transition-colors hover:bg-[var(--hush-btn)] hover:text-[var(--hush-ink)]"
        >
          {card.minimized ? (
            <Maximize2 className="h-4 w-4" />
          ) : (
            <Minimize2 className="h-4 w-4" />
          )}
        </button>
      </div>

      {!card.minimized && (
        <div role="radiogroup" aria-label={question.prompt} className="mt-3 mb-2 space-y-1">
          {question.options.map((opt, idx) => {
            const isChecked = selectedIdx === idx;
            return (
              <button
                key={`${opt.title}-${idx}`}
                type="button"
                role="radio"
                aria-checked={isChecked}
                onClick={() => onSelect(idx)}
                className="flex w-full items-start gap-4 rounded-xl px-1 py-2.5 text-left transition-colors hover:bg-[var(--hush-btn)]/50 focus-visible:outline-2 focus-visible:outline-[var(--hush-accent)]"
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                    isChecked ? 'border-[var(--hush-accent)]' : 'border-[#5a5a60]'
                  }`}
                >
                  {isChecked && (
                    <span className="h-3 w-3 rounded-full bg-[var(--hush-accent)]" />
                  )}
                </span>
                <span>
                  <span className="block font-medium text-[var(--hush-ink)]">
                    {opt.title}
                  </span>
                  <span className="block text-sm text-[var(--hush-muted)]">
                    {opt.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-3 flex items-center gap-2.5">
        <span className="flex-1 text-sm text-[var(--hush-muted)] tabular-nums">
          {selectedIdx === null ? 0 : 1} selected
        </span>
        <button
          type="button"
          onClick={onSkip}
          className="min-h-[40px] rounded-xl border border-[var(--hush-line)] px-4 py-1.5 text-sm font-medium text-[var(--hush-ink)] transition-colors hover:bg-[var(--hush-btn)]"
        >
          Skip
        </button>
        <button
          type="button"
          onClick={() => onStep(1)}
          aria-label={card.currentIndex < total - 1 ? 'Next' : 'Finish'}
          className="flex h-[40px] w-[52px] items-center justify-center rounded-xl bg-[var(--hush-accent)] text-white transition-opacity hover:opacity-90"
        >
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </section>
  );
};
