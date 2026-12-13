import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

type BillingPlan = { id: string; name: string; priceUsd: number; interval: string; trialDays: number; tokenLimit: number | null };
type PaymentMethod = { id: string; key: string; name: string; provider: string; currency: string; instructions: string; accountName?: string | null; accountRef?: string | null };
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
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<BillingPlan | null>(null);
  const [selectedMethod, setSelectedMethod] = useState('');
  const [reference, setReference] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all([
      fetch('/api/billing/plans', { headers: { Accept: 'application/json' } }).then((r) => { if (!r.ok) throw new Error('Could not load plans.'); return r.json(); }),
      fetch('/api/billing/me', { headers: { Accept: 'application/json' }, credentials: 'same-origin' }).then((r) => { if (!r.ok) throw new Error('Could not load token usage.'); return r.json(); }),
      fetch('/api/payment-methods', { headers: { Accept: 'application/json' }, credentials: 'same-origin' }).then((r) => { if (!r.ok) throw new Error('Could not load payment methods.'); return r.json(); }),
    ]).then(([planData, statusData, methodData]) => {
      if (cancelled) return;
      setPlans(Array.isArray(planData.plans) ? planData.plans : []);
      setBilling(statusData as BillingStatus);
      setMethods(Array.isArray(methodData.methods) ? methodData.methods : []);
      setError('');
    }).catch((e: unknown) => { if (!cancelled) setError(e instanceof Error ? e.message : 'Billing is unavailable.'); });
    return () => { cancelled = true; };
  }, [open]);
  if (!open) return null;
  const formatTokens = (n: number) => new Intl.NumberFormat().format(n);
  const submitPayment = async () => {
    if (!selectedPlan || !selectedMethod || reference.trim().length < 3) return;
    setSubmitting(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/payments', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ planId: selectedPlan.id, paymentMethodId: selectedMethod, reference: reference.trim(), ...(proofUrl.trim() ? { proofUrl: proofUrl.trim() } : {}) }) });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message || (response.status === 401 ? 'Sign in with your HUSH account before submitting payment.' : 'Payment submission failed.'));
      setNotice('Payment submitted for admin review. Your paid plan will activate only after the administrator verifies and approves it.');
      setSelectedPlan(null); setSelectedMethod(''); setReference(''); setProofUrl('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Payment submission failed.'); }
    finally { setSubmitting(false); }
  };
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
          {plans.filter((p) => p.id !== 'FREE_TRIAL').map((plan) => <article key={plan.id} className={`rounded-xl border p-3 ${selectedPlan?.id === plan.id ? 'border-[var(--hush-accent)] bg-[var(--hush-bg)]' : 'border-[var(--hush-line)]'}`}>
            <h3 className="text-sm font-semibold">{plan.name}</h3><p className="mt-2 text-2xl font-semibold tabular-nums">${plan.priceUsd}<span className="ml-1 text-xs font-normal text-[var(--hush-muted)]">/ month</span></p>
            <p className="mt-2 text-xs text-[var(--hush-muted)]">{plan.id === 'STARTER' ? 'For individual everyday use.' : plan.id === 'BUSINESS' ? 'For busy cyber cafés and teams.' : 'For professional and high-volume workflows.'}</p>
            <button type="button" onClick={() => { setSelectedPlan(plan); setSelectedMethod(''); setNotice(''); }} className="mt-3 w-full rounded-lg bg-[var(--hush-accent)] px-3 py-2 text-xs font-medium text-white">Choose plan</button>
          </article>)}
        </div>
        {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-500/10 p-3 text-xs text-emerald-500">{notice}</p>}
        {selectedPlan && <section className="mt-5 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-3 sm:p-4">
          <div className="flex items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Complete payment request</h3><p className="text-xs text-[var(--hush-muted)]">{selectedPlan.name} · ${selectedPlan.priceUsd}/month</p></div><button type="button" onClick={() => setSelectedPlan(null)} className="text-xs text-[var(--hush-muted)]">Cancel</button></div>
          {methods.length === 0 ? <p className="mt-3 text-xs text-[var(--hush-muted)]">Payment methods are not available yet. Please contact HUSH support.</p> : <>
            <label className="mt-3 block text-xs text-[var(--hush-muted)]">Payment method<select value={selectedMethod} onChange={e => setSelectedMethod(e.target.value)} className="mt-1 w-full rounded-lg border border-[var(--hush-line)] bg-[var(--hush-card)] px-3 py-2 text-sm text-[var(--hush-ink)]"><option value="">Choose how to pay</option>{methods.map(m=><option key={m.id} value={m.id}>{m.name} · {m.provider}</option>)}</select></label>
            {methods.filter(m=>m.id===selectedMethod).map(m=><div key={m.id} className="mt-3 rounded-lg border border-[var(--hush-line)] p-3"><p className="text-xs font-semibold">{m.name} · {m.currency}</p>{m.accountName&&<p className="mt-1 text-xs">Account name: {m.accountName}</p>}{m.accountRef&&<p className="text-xs">Account / phone / payment link: {m.accountRef}</p>}<p className="mt-2 whitespace-pre-wrap text-xs text-[var(--hush-muted)]">{m.instructions}</p></div>)}
            <label className="mt-3 block text-xs text-[var(--hush-muted)]">Payment reference / transaction ID<input value={reference} onChange={e=>setReference(e.target.value)} maxLength={160} placeholder="Enter bank reference or MoMo transaction ID" className="mt-1 w-full rounded-lg border border-[var(--hush-line)] bg-[var(--hush-card)] px-3 py-2 text-sm text-[var(--hush-ink)]"/></label>
            <label className="mt-3 block text-xs text-[var(--hush-muted)]">Proof of payment URL (optional)<input value={proofUrl} onChange={e=>setProofUrl(e.target.value)} type="url" placeholder="https://..." className="mt-1 w-full rounded-lg border border-[var(--hush-line)] bg-[var(--hush-card)] px-3 py-2 text-sm text-[var(--hush-ink)]"/></label>
            <p className="mt-2 text-[11px] text-[var(--hush-muted)]">Do not enter your full card number, CVV, PIN or OTP here. This is a manual payment request: an administrator verifies the reference and approves your subscription.</p>
            <button type="button" disabled={submitting || !selectedMethod || reference.trim().length<3} onClick={()=>void submitPayment()} className="mt-3 w-full rounded-lg bg-[var(--hush-accent)] px-3 py-2.5 text-xs font-semibold text-white disabled:opacity-40">{submitting?'Submitting…':'Submit payment for approval'}</button>
          </>}
        </section>}
        <p className="mt-4 text-[11px] leading-relaxed text-[var(--hush-muted)]">Payment requests remain pending until HUSH Admin verifies and approves them. Approved payments activate the selected plan; rejected payments do not.</p>
      </section>
    </div>
  );
};
