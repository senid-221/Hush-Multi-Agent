import { prisma } from './prisma.ts';

export const FREE_TRIAL_TOKEN_LIMIT = 10_000;
export const FREE_TRIAL_DURATION_MS = 3 * 24 * 60 * 60 * 1000;

export const SUBSCRIPTION_PLANS = [
  { id: 'FREE_TRIAL', name: 'Free Trial', priceUsd: 0, interval: '3 days', trialDays: 3, tokenLimit: FREE_TRIAL_TOKEN_LIMIT },
  { id: 'STARTER', name: 'Starter', priceUsd: 10, interval: 'month', trialDays: 0, tokenLimit: null },
  { id: 'BUSINESS', name: 'Business', priceUsd: 40, interval: 'month', trialDays: 0, tokenLimit: null },
  { id: 'PRO', name: 'Pro', priceUsd: 100, interval: 'month', trialDays: 0, tokenLimit: null },
] as const;

export type TrialReservation = {
  allowed: boolean;
  reservationId?: string;
  maxOutputTokens?: number;
  status: Awaited<ReturnType<typeof getBillingStatus>>;
  code?: 'trial_expired' | 'trial_limit_reached';
};

export async function getBillingStatus(userId: string) {
  const now = new Date();
  const trialEndsAt = new Date(now.getTime() + FREE_TRIAL_DURATION_MS);
  const subscription = await prisma.userSubscription.upsert({
    where: { userId },
    create: { userId, plan: 'FREE_TRIAL', status: 'active', trialStartedAt: now, trialEndsAt },
    update: {},
  });

  const expired = subscription.plan === 'FREE_TRIAL' &&
    (subscription.status !== 'active' || now >= subscription.trialEndsAt);
  if (expired && subscription.status === 'active') {
    await prisma.userSubscription.update({
      where: { userId },
      data: { status: 'expired' },
    });
  }
  const usage = await prisma.tokenUsage.aggregate({
    where: {
      userId,
      createdAt: { gte: subscription.trialStartedAt, lte: subscription.trialEndsAt },
      status: { in: ['reserved', 'settled'] },
    },
    _sum: { totalTokens: true },
  });
  const usedTokens = usage._sum.totalTokens ?? 0;
  const remainingTokens = subscription.plan === 'FREE_TRIAL'
    ? Math.max(0, FREE_TRIAL_TOKEN_LIMIT - usedTokens)
    : null;
  const isTrialActive = subscription.plan === 'FREE_TRIAL' &&
    subscription.status === 'active' && now < subscription.trialEndsAt &&
    usedTokens < FREE_TRIAL_TOKEN_LIMIT;
  const plan = SUBSCRIPTION_PLANS.find((item) => item.id === subscription.plan) ?? SUBSCRIPTION_PLANS[0];
  return {
    plan,
    status: expired ? 'expired' : subscription.status,
    trialStartedAt: subscription.trialStartedAt,
    trialEndsAt: subscription.trialEndsAt,
    usedTokens,
    tokenLimit: plan.tokenLimit,
    remainingTokens,
    canUseAi: subscription.plan === 'FREE_TRIAL' ? isTrialActive : subscription.status === 'active',
  };
}

export async function reserveTrialTokens(
  userId: string,
  provider: string,
  model: string,
  estimatedInputTokens: number,
  requestedOutputTokens = 4096,
): Promise<TrialReservation> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${userId}))`;
    const now = new Date();
    const subscription = await tx.userSubscription.upsert({
      where: { userId },
      create: {
        userId,
        plan: 'FREE_TRIAL',
        status: 'active',
        trialStartedAt: now,
        trialEndsAt: new Date(now.getTime() + FREE_TRIAL_DURATION_MS),
      },
      update: {},
    });
    const expired = subscription.plan === 'FREE_TRIAL' &&
      (subscription.status !== 'active' || now >= subscription.trialEndsAt);
    const aggregate = await tx.tokenUsage.aggregate({
      where: {
        userId,
        createdAt: { gte: subscription.trialStartedAt, lte: subscription.trialEndsAt },
        status: { in: ['reserved', 'settled'] },
      },
      _sum: { totalTokens: true },
    });
    const usedTokens = aggregate._sum.totalTokens ?? 0;
    const remaining = Math.max(0, FREE_TRIAL_TOKEN_LIMIT - usedTokens);
    const plan = SUBSCRIPTION_PLANS.find((item) => item.id === subscription.plan) ?? SUBSCRIPTION_PLANS[0];
    if (subscription.plan === 'FREE_TRIAL' && (expired || remaining <= 0)) {
      if (expired && subscription.status === 'active') {
        await tx.userSubscription.update({ where: { userId }, data: { status: 'expired' } });
      }
      return {
        allowed: false,
        code: expired ? 'trial_expired' : 'trial_limit_reached',
        status: {
          plan, status: expired ? 'expired' : subscription.status,
          trialStartedAt: subscription.trialStartedAt, trialEndsAt: subscription.trialEndsAt,
          usedTokens, tokenLimit: FREE_TRIAL_TOKEN_LIMIT, remainingTokens: 0, canUseAi: false,
        },
      };
    }
    if (subscription.plan !== 'FREE_TRIAL' && subscription.status !== 'active') {
      return {
        allowed: false,
        code: 'trial_expired',
        status: {
          plan, status: subscription.status, trialStartedAt: subscription.trialStartedAt,
          trialEndsAt: subscription.trialEndsAt, usedTokens, tokenLimit: plan.tokenLimit,
          remainingTokens: null, canUseAi: false,
        },
      };
    }
    const outputBudget = subscription.plan === 'FREE_TRIAL'
      ? Math.min(requestedOutputTokens, Math.max(0, remaining - estimatedInputTokens))
      : requestedOutputTokens;
    if (subscription.plan === 'FREE_TRIAL' && (estimatedInputTokens >= remaining || outputBudget < 1)) {
      return {
        allowed: false,
        code: 'trial_limit_reached',
        status: {
          plan, status: subscription.status, trialStartedAt: subscription.trialStartedAt,
          trialEndsAt: subscription.trialEndsAt, usedTokens, tokenLimit: FREE_TRIAL_TOKEN_LIMIT,
          remainingTokens: remaining, canUseAi: false,
        },
      };
    }
    const reservedTokens = estimatedInputTokens + outputBudget;
    const reservation = await tx.tokenUsage.create({
      data: {
        userId, provider, model, inputTokens: estimatedInputTokens,
        outputTokens: outputBudget, totalTokens: reservedTokens, status: 'reserved',
      },
    });
    return {
      allowed: true,
      reservationId: reservation.id,
      maxOutputTokens: outputBudget,
      status: {
        plan, status: subscription.status, trialStartedAt: subscription.trialStartedAt,
        trialEndsAt: subscription.trialEndsAt, usedTokens: usedTokens + reservedTokens,
        tokenLimit: plan.tokenLimit,
        remainingTokens: subscription.plan === 'FREE_TRIAL' ? Math.max(0, remaining - reservedTokens) : null,
        canUseAi: true,
      },
    };
  }, { isolationLevel: 'Serializable' });
}

export async function settleTokenReservation(
  reservationId: string,
  inputTokens: number,
  outputTokens: number,
) {
  const safeInput = Math.max(0, Math.ceil(inputTokens));
  const safeOutput = Math.max(0, Math.ceil(outputTokens));
  return prisma.tokenUsage.update({
    where: { id: reservationId },
    data: {
      inputTokens: safeInput,
      outputTokens: safeOutput,
      totalTokens: safeInput + safeOutput,
      status: 'settled',
    },
  });
}

export async function releaseTokenReservation(reservationId: string) {
  return prisma.tokenUsage.deleteMany({ where: { id: reservationId, status: 'reserved' } });
}

export function estimateTokensFromText(value: string): number {
  return Math.ceil(value.length / 4);
}
