import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

type BillingPlan = { id: string; name: string; priceUsd: number; interval: string; trialDays: number; tokenLimit: number | null };
type BillingStatus = {
  plan: BillingPlan;
  status: string;
  trialStartedAt: string;
  trialEndsAt: string;
  usedTokens: number;
  tokenLimit: number | null;
  remainingTokens: number | null;
  canUseAi: boolean;
};

interface BillingPlansModalProps { open: boolean; onClose: () => void; }

export const BillingPlansModal: React.FC<BillingPlansModalProps> = ({ open, onClose }) => {
  const [plans, setPlans] = useState<BillingPlan[]>([]);
  const [billing, setBilling] = useState<BillingStatus | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all([
      fetch('/api/billing/plans', { headers: { Accept: 'application/json' } }).then((r) => { if (!r.ok) throw new Error('Could not load plans.'); return r.json(); }),
      fetch('/api/billing/me', { headers: { Accept: 'application/json' } }).then((r) => { if (!r.ok) throw new Error('Could not load token usage.'); return r.json(); }),
    ]).then(([planData, statusData]) => {
      if (cancelled) return;
      setPlans(Array.isArray(planData.plans) ? planData.plans : []);
      setBilling(statusData as BillingStatus);
      setError('');
    }).catch((e: unknown) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Billing is unavailable.'); });
    return () => { cancelled = true; };
  }, [open]);
  if (!open) return null;
  const formatTokens = (n: number) => new Intl.NumberFormat().format(n);
  const progress = billing?.tokenLimit ? Math.min(100, (billing.usedTokens / billing.tokenLimit) * 100) : 0;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="hush-plans-title" className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-4 text-[var(--hush-ink)] shadow-2xl sm:p-6">
        <header className="mb-4 flex items-start justify-between gap-3">
          <div><h2 id="hush-plans-title" className="text-lg font-semibold">HUSH plans & usage</h2><p className="mt-1 text-xs text-[var(--hush-muted)]">One shared token balance across every AI provider and model.</p></div>
          <button type="button" onClick={onClose} aria-label="Close plans" className="rounded-lg p-2 text-[var(--hush-muted)] hover:bg-[var(--hush-btn)]"><X className="h-4 w-4" /></button>
        </header>
        {error && <p role="alert" className="mb-3 rounded-lg bg-rose-500/10 p-3 text-sm text-rose-500">{error}</p>}
        {billing && (
          <div className="mb-5 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold">{billing.plan.name} · {billing.status}</p><p className="mt-0.5 text-xs text-[var(--hush-muted)]">{billing.plan.id === 'FREE_TRIAL' ? `Trial ends ${new Date(billing.trialEndsAt).toLocaleString()}` : 'Subscription usage'}</p></div><p className="text-sm font-semibold tabular-nums">{formatTokens(billing.usedTokens)}{billing.tokenLimit ? ` / ${formatTokens(billing.tokenLimit)} tokens` : ' tokens used'}</p></div>
            {billing.tokenLimit !== null && <><div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--hush-line)]"><div className="h-full rounded-full bg-[var(--hush-accent)]" style={{ width: `${progress}%` }} /></div><p className="mt-2 text-xs text-[var(--hush-muted)]">{formatTokens(billing.remainingTokens ?? 0)} tokens remaining · shared across Gemini, OpenAI, Anthropic, NVIDIA, OpenRouter, Grok, Groq, DeepSeek and Qwen.</p></>}
            {!billing.canUseAi && <p className="mt-2 text-xs font-medium text-rose-500">AI access is paused. Select a paid plan to continue.</p>}
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          {plans.filter((p) => p.id !== 'FREE_TRIAL').map((plan) => <article key={plan.id} className="rounded-xl border border-[var(--hush-line)] p-3">
            <h3 className="text-sm font-semibold">{plan.name}</h3><p className="mt-2 text-2xl font-semibold tabular-nums">${plan.priceUsd}<span className="ml-1 text-xs font-normal text-[var(--hush-muted)]">/ month</span></p>
            <p className="mt-2 text-xs text-[var(--hush-muted)]">{plan.id === 'STARTER' ? 'For individual everyday use.' : plan.id === 'BUSINESS' ? 'For busy cyber cafés and teams.' : 'For professional and high-volume workflows.'}</p>
          </article>)}
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-[var(--hush-muted)]">Paid-plan checkout and payment activation are not connected yet. Plan prices are displayed for now; no payment will be taken from this screen.</p>
      </section>
    </div>
  );
};
