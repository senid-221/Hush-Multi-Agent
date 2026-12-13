import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Check, CreditCard, Landmark, Smartphone, ShieldCheck, X } from 'lucide-react';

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

const brandLogo = (method: PaymentMethod) => {
  const label = `${method.name} ${method.provider} ${method.key}`.toLowerCase();
  if (/visa/.test(label)) return { src: 'https://cdn.simpleicons.org/visa/1A1F71', alt: 'Visa' };
  if (/mastercard/.test(label)) return { src: 'https://cdn.simpleicons.org/mastercard/EB001B', alt: 'Mastercard' };
  if (/paypal/.test(label)) return { src: 'https://cdn.simpleicons.org/paypal/003087', alt: 'PayPal' };
  if (/flutterwave/.test(label)) return { src: 'https://cdn.simpleicons.org/flutterwave/F5A623', alt: 'Flutterwave' };
  if (/stripe/.test(label)) return { src: 'https://cdn.simpleicons.org/stripe/635BFF', alt: 'Stripe' };
  if (/mtn/.test(label)) return { src: 'https://cdn.simpleicons.org/mtn/FFCC00', alt: 'MTN Mobile Money' };
  if (/airtel/.test(label)) return { src: 'https://cdn.simpleicons.org/airtel/FF0000', alt: 'Airtel Money' };
  if (/visa|mastercard|card/.test(label)) return null;
  return null;
};

const methodKind = (method: PaymentMethod): 'card' | 'bank' | 'mobile' => {
  const value = `${method.name} ${method.provider} ${method.key}`.toLowerCase();
  if (/mobile|momo|mtn|airtel|wallet/.test(value)) return 'mobile';
  if (/bank|account|wire|transfer/.test(value)) return 'bank';
  return 'card';
};

const MethodIcon: React.FC<{ method: PaymentMethod }> = ({ method }) => {
  const logo = brandLogo(method);
  if (logo) return <img src={logo.src} alt={logo.alt} loading="lazy" className="max-h-7 max-w-[76px] object-contain" onError={(event) => { event.currentTarget.style.display = 'none'; }} />;
  const kind = methodKind(method);
  if (kind === 'card') return <span className="flex items-center gap-1.5" aria-label="Visa and Mastercard accepted">
    <img src="https://cdn.simpleicons.org/visa/1A1F71" alt="Visa" loading="lazy" className="h-5 w-9 object-contain" />
    <img src="https://cdn.simpleicons.org/mastercard/EB001B" alt="Mastercard" loading="lazy" className="h-6 w-9 object-contain" />
  </span>;
  const Icon = kind === 'mobile' ? Smartphone : Landmark;
  return <Icon className="h-6 w-6 text-[var(--hush-ink)]" aria-hidden="true" />;
};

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
  const [step, setStep] = useState<'plans' | 'payment'>('plans');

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

  const activeMethod = useMemo(() => methods.find((method) => method.id === selectedMethod) ?? null, [methods, selectedMethod]);
  if (!open) return null;
  const formatTokens = (n: number) => new Intl.NumberFormat().format(n);
  const progress = billing?.tokenLimit ? Math.min(100, (billing.usedTokens / billing.tokenLimit) * 100) : 0;

  const submitPayment = async () => {
    if (!selectedPlan || !selectedMethod || reference.trim().length < 3) return;
    setSubmitting(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/payments', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ planId: selectedPlan.id, paymentMethodId: selectedMethod, reference: reference.trim(), ...(proofUrl.trim() ? { proofUrl: proofUrl.trim() } : {}) }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message || (response.status === 401 ? 'Sign in with your HUSH account before submitting payment.' : 'Payment submission failed.'));
      setNotice('Your payment request has been sent. HUSH Admin will verify it and activate your plan after approval.');
      setSelectedPlan(null); setSelectedMethod(''); setReference(''); setProofUrl(''); setStep('plans');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectPlan = (plan: BillingPlan) => {
    setSelectedPlan(plan);
    setSelectedMethod('');
    setReference('');
    setProofUrl('');
    setNotice('');
    setStep('payment');
  };

  const accountLink = activeMethod?.accountRef && /^https:\/\//i.test(activeMethod.accountRef) ? activeMethod.accountRef : null;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-3 backdrop-blur-md" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="hush-plans-title" className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl border border-[var(--hush-line)] bg-[var(--hush-card)] p-4 text-[var(--hush-ink)] shadow-2xl sm:p-6">
        <header className="mb-5 flex items-start justify-between gap-3">
          <div>
            <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--hush-line)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--hush-muted)]"><ShieldCheck className="h-3.5 w-3.5" /> Secure HUSH checkout</div>
            <h2 id="hush-plans-title" className="text-xl font-semibold tracking-tight">{step === 'payment' ? 'Complete your checkout' : 'Choose your HUSH plan'}</h2>
            <p className="mt-1 text-xs text-[var(--hush-muted)]">One shared token balance across every AI provider and model.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close plans" className="rounded-xl p-2 text-[var(--hush-muted)] hover:bg-[var(--hush-btn)]"><X className="h-4 w-4" /></button>
        </header>

        {error && <p role="alert" className="mb-4 rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-sm text-rose-500">{error}</p>}
        {notice && <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-500"><Check className="mt-0.5 h-4 w-4 shrink-0" />{notice}</div>}

        {billing && (
          <div className="mb-5 rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div><p className="text-sm font-semibold">{billing.plan.name} · {billing.status}</p><p className="mt-0.5 text-xs text-[var(--hush-muted)]">{billing.plan.id === 'FREE_TRIAL' ? `Trial ends ${new Date(billing.trialEndsAt).toLocaleString()}` : 'Subscription usage'}</p></div>
              <p className="text-sm font-semibold tabular-nums">{formatTokens(billing.usedTokens)}{billing.tokenLimit ? ` / ${formatTokens(billing.tokenLimit)} tokens` : ' tokens used'}</p>
            </div>
            {billing.tokenLimit !== null && <><div className="mt-3 h-2 overflow-hidden rounded-full bg-[var(--hush-line)]"><div className="h-full rounded-full bg-[var(--hush-accent)]" style={{ width: `${progress}%` }} /></div><p className="mt-2 text-xs text-[var(--hush-muted)]">{formatTokens(billing.remainingTokens ?? 0)} tokens remaining · shared across all connected AI providers.</p></>}
            {!billing.canUseAi && <p className="mt-2 text-xs font-medium text-rose-500">AI access is paused. Select a paid plan to continue.</p>}
          </div>
        )}

        {step === 'plans' ? (
          <div className="grid gap-3 md:grid-cols-3">
            {plans.filter((plan) => plan.id !== 'FREE_TRIAL').map((plan) => {
              const featured = plan.id === 'BUSINESS';
              return <article key={plan.id} className={`relative flex flex-col rounded-2xl border p-4 transition-colors ${featured ? 'border-[var(--hush-accent)] bg-[var(--hush-bg)] shadow-lg shadow-black/10' : 'border-[var(--hush-line)] bg-[var(--hush-bg)]'}`}>
                {featured && <span className="absolute -top-2.5 left-4 rounded-full bg-[var(--hush-accent)] px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wider text-white">Popular</span>}
                <h3 className="text-sm font-semibold">{plan.name}</h3>
                <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">${plan.priceUsd}<span className="ml-1 text-xs font-normal text-[var(--hush-muted)]">/ month</span></p>
                <p className="mt-2 min-h-10 text-xs leading-relaxed text-[var(--hush-muted)]">{plan.id === 'STARTER' ? 'For individual everyday use.' : plan.id === 'BUSINESS' ? 'For busy cyber cafés and growing teams.' : 'For professional and high-volume workflows.'}</p>
                <button type="button" onClick={() => selectPlan(plan)} className="mt-4 w-full rounded-xl bg-[var(--hush-accent)] px-3 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90">Continue to checkout</button>
              </article>;
            })}
          </div>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
            <div className="space-y-4">
              <button type="button" onClick={() => setStep('plans')} className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--hush-muted)] hover:text-[var(--hush-ink)]"><ArrowLeft className="h-3.5 w-3.5" /> Back to plans</button>
              <div>
                <h3 className="text-sm font-semibold">Select a payment method</h3>
                <p className="mt-1 text-xs text-[var(--hush-muted)]">Choose card, bank transfer or mobile money. Available options are managed by HUSH Admin.</p>
              </div>
              {methods.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[var(--hush-line)] p-6 text-center text-xs text-[var(--hush-muted)]">No payment methods are enabled yet. Please contact HUSH support.</div>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {methods.map((method) => {
                    const selected = selectedMethod === method.id;
                    const kind = methodKind(method);
                    const Icon = kind === 'mobile' ? Smartphone : kind === 'bank' ? Landmark : CreditCard;
                    return <button key={method.id} type="button" onClick={() => { setSelectedMethod(method.id); setReference(''); setProofUrl(''); }} className={`flex min-h-[88px] items-center gap-3 rounded-2xl border p-3 text-left transition-all ${selected ? 'border-[var(--hush-accent)] bg-[var(--hush-accent)]/10 ring-1 ring-[var(--hush-accent)]' : 'border-[var(--hush-line)] bg-[var(--hush-bg)] hover:border-[var(--hush-muted)]'}`} aria-pressed={selected}>
                      <span className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card)]"><MethodIcon method={method} /></span>
                      <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold">{method.name}</span><span className="mt-1 block truncate text-[10px] text-[var(--hush-muted)]">{method.provider} · {kind === 'mobile' ? 'Mobile money' : kind === 'bank' ? 'Bank transfer' : 'Card payment'}</span></span>
                      <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected ? 'border-[var(--hush-accent)] bg-[var(--hush-accent)] text-white' : 'border-[var(--hush-line)] text-transparent'}`}><Check className="h-3 w-3" /></span>
                    </button>;
                  })}
                </div>
              )}

              {activeMethod && (
                <div className="rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-4">
                  <div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">{activeMethod.name}</p><p className="mt-1 text-[11px] text-[var(--hush-muted)]">{activeMethod.currency} payment instructions</p></div><span className="rounded-lg border border-[var(--hush-line)] bg-[var(--hush-card)] p-2"><MethodIcon method={activeMethod} /></span></div>
                  {activeMethod.accountName && <p className="mt-3 text-xs"><span className="text-[var(--hush-muted)]">Account name:</span> {activeMethod.accountName}</p>}
                  {activeMethod.accountRef && !accountLink && <p className="mt-1 break-all text-xs"><span className="text-[var(--hush-muted)]">Account / phone / reference:</span> {activeMethod.accountRef}</p>}
                  {activeMethod.instructions && <p className="mt-3 whitespace-pre-wrap text-xs leading-relaxed text-[var(--hush-muted)]">{activeMethod.instructions}</p>}
                  {accountLink && <a href={accountLink} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-[var(--hush-line)] bg-[var(--hush-card)] px-3 py-2 text-xs font-semibold hover:border-[var(--hush-accent)]">Open secure provider checkout <ArrowUpRight className="h-3.5 w-3.5" /></a>}
                </div>
              )}

              {activeMethod && (
                <div className="space-y-3">
                  <label className="block text-xs font-medium">Payment reference / transaction ID
                    <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={160} placeholder="Enter bank reference or MoMo transaction ID" className="mt-1.5 w-full rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-3 text-sm text-[var(--hush-ink)] outline-none focus:border-[var(--hush-accent)]" />
                  </label>
                  <label className="block text-xs font-medium">Proof of payment URL <span className="font-normal text-[var(--hush-muted)]">(optional)</span>
                    <input value={proofUrl} onChange={(e) => setProofUrl(e.target.value)} type="url" placeholder="https://..." className="mt-1.5 w-full rounded-xl border border-[var(--hush-line)] bg-[var(--hush-bg)] px-3 py-3 text-sm text-[var(--hush-ink)] outline-none focus:border-[var(--hush-accent)]" />
                  </label>
                  <p className="flex items-start gap-2 text-[10px] leading-relaxed text-[var(--hush-muted)]"><ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />Never enter your full card number, CVV, PIN or OTP in HUSH. Card payments must be completed on the payment provider's secure hosted checkout.</p>
                  <button type="button" disabled={submitting || reference.trim().length < 3} onClick={() => void submitPayment()} className="w-full rounded-xl bg-[var(--hush-accent)] px-4 py-3 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40">{submitting ? 'Submitting payment…' : 'Submit payment for approval'}</button>
                </div>
              )}
            </div>

            <aside className="h-fit rounded-2xl border border-[var(--hush-line)] bg-[var(--hush-bg)] p-4">
              <h3 className="text-sm font-semibold">Order summary</h3>
              {selectedPlan && <><div className="mt-4 flex items-start justify-between gap-2"><span className="text-xs text-[var(--hush-muted)]">{selectedPlan.name} plan</span><span className="text-sm font-semibold tabular-nums">${selectedPlan.priceUsd}.00</span></div><div className="mt-3 border-t border-[var(--hush-line)] pt-3"><div className="flex justify-between text-xs"><span className="text-[var(--hush-muted)]">Billing period</span><span>1 month</span></div><div className="mt-2 flex justify-between text-xs"><span className="text-[var(--hush-muted)]">Due today</span><span className="font-semibold">${selectedPlan.priceUsd}.00 USD</span></div></div></>}
              <div className="mt-4 flex items-center gap-2 text-[10px] text-[var(--hush-muted)]"><ShieldCheck className="h-4 w-4" />Payment verified by HUSH Admin</div>
              <p className="mt-3 text-[10px] leading-relaxed text-[var(--hush-muted)]">Your subscription stays pending until an administrator confirms the payment. Once approved, your selected plan is activated for 30 days.</p>
            </aside>
          </div>
        )}

        <footer className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--hush-line)] pt-4">
          <div className="flex items-center gap-2 text-[10px] text-[var(--hush-muted)]"><ShieldCheck className="h-3.5 w-3.5" />Protected manual payment review</div>
          <button type="button" onClick={onClose} className="rounded-xl border border-[var(--hush-line)] px-3 py-2 text-xs text-[var(--hush-muted)] hover:bg-[var(--hush-btn)]">Close</button>
        </footer>
      </section>
    </div>
  );
};
