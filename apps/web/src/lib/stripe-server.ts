import type { NextRequest } from 'next/server';
import Stripe from 'stripe';
import jwt from 'jsonwebtoken';
import { prisma } from '@/lib/prisma';
import type { Subscription } from '@/context/UserContext';

/**
 * Server-only Stripe helpers shared by every /api/stripe/* route.
 *
 * Everything here fails loudly with a machine-readable `code` so the UI can
 * say "Billing is not configured yet" instead of silently console.error-ing.
 */

export type StripeErrorCode =
  | 'STRIPE_NOT_CONFIGURED'
  | 'PRICE_NOT_CONFIGURED'
  | 'UNAUTHENTICATED'
  | 'NO_SUBSCRIPTION'
  | 'STRIPE_ERROR';

export class StripeConfigError extends Error {
  constructor(
    public code: StripeErrorCode,
    message: string,
    public status: number = 503,
    public detail?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'StripeConfigError';
  }
}

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !key.startsWith('sk_')) return null;
  return new Stripe(key, { apiVersion: '2026-02-25.clover' });
}

/** Throws StripeConfigError when Stripe or the requested prices are missing. */
export function requireStripe(): Stripe {
  const stripe = getStripe();
  if (!stripe) {
    throw new StripeConfigError(
      'STRIPE_NOT_CONFIGURED',
      'Billing is not configured yet. Add STRIPE_SECRET_KEY to your environment.',
    );
  }
  return stripe;
}

const PRICE_ENV: Record<string, Record<'monthly' | 'annual', string>> = {
  pro: {
    monthly: 'STRIPE_PRO_MONTHLY_PRICE_ID',
    annual: 'STRIPE_PRO_ANNUAL_PRICE_ID',
  },
  enterprise: {
    monthly: 'STRIPE_ENTERPRISE_MONTHLY_PRICE_ID',
    annual: 'STRIPE_ENTERPRISE_ANNUAL_PRICE_ID',
  },
};

export type PaidTier = 'pro' | 'enterprise';
export type BillingCycle = 'monthly' | 'annual';

export function resolvePriceId(tier: string, cycle: BillingCycle): string {
  const envName = PRICE_ENV[tier]?.[cycle];
  if (!envName) {
    throw new StripeConfigError('PRICE_NOT_CONFIGURED', 'Invalid tier or billing cycle.', 400);
  }
  const priceId = process.env[envName];
  if (!priceId || !priceId.startsWith('price_') || priceId.startsWith('price_1') === false && priceId.includes('_')) {
    // Placeholder values such as `price_pro_monthly` are not real Stripe prices.
    if (!priceId || !/^price_[A-Za-z0-9]{6,}$/.test(priceId)) {
      throw new StripeConfigError(
        'PRICE_NOT_CONFIGURED',
        `Missing Stripe price for ${tier} ${cycle}. Set ${envName} in your environment.`,
        503,
        { missing: [envName] },
      );
    }
  }
  return priceId;
}

/** Reverse lookup used by the webhook: price id -> { tier, cycle }. */
export function describePrice(priceId: string): { tier: PaidTier; cycle: BillingCycle } | null {
  for (const [tier, cycles] of Object.entries(PRICE_ENV)) {
    for (const [cycle, envName] of Object.entries(cycles)) {
      if (process.env[envName] === priceId) {
        return { tier: tier as PaidTier, cycle: cycle as BillingCycle };
      }
    }
  }
  return null;
}

// --------------------------------------------------------------------------- #
// Auth — the web app issues an unsigned-by-library JWT in the `token` cookie
// and also sends it as a Bearer header; accept either.
// --------------------------------------------------------------------------- #
export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
}

export async function getAuthUser(request: NextRequest): Promise<AuthUser | null> {
  const bearer = request.headers.get('authorization');
  const token = bearer?.startsWith('Bearer ')
    ? bearer.slice(7)
    : request.cookies.get('token')?.value;

  if (!token) return null;

  try {
    const secret = process.env.JWT_SECRET || 'nursesphere-jwt-secret';
    const payload = jwt.verify(token, secret) as { sub?: string; email?: string };
    if (!payload.sub) return null;

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, firstName: true, lastName: true, isActive: true },
    });
    if (!user || !user.isActive) return null;
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    };
  } catch {
    return null;
  }
}

export async function requireAuthUser(request: NextRequest): Promise<AuthUser> {
  const user = await getAuthUser(request);
  if (!user) {
    throw new StripeConfigError('UNAUTHENTICATED', 'You must be signed in.', 401);
  }
  return user;
}

// --------------------------------------------------------------------------- #
// Subscription persistence
// --------------------------------------------------------------------------- #
const STRIPE_STATUS_MAP: Record<string, string> = {
  canceled: 'cancelled',
  incomplete_expired: 'cancelled',
  incomplete: 'past_due',
  unpaid: 'past_due',
};

export function normalizeStatus(raw: string): Subscription['status'] {
  return (STRIPE_STATUS_MAP[raw] || raw) as Subscription['status'];
}

/** Stripe moved current_period_end onto the subscription item in newer API versions. */
export function currentPeriodEnd(sub: Stripe.Subscription): Date {
  const onSubscription = (sub as unknown as { current_period_end?: number }).current_period_end;
  const onItem = sub.items?.data?.[0] as unknown as { current_period_end?: number } | undefined;
  const epoch = onSubscription || onItem?.current_period_end;
  if (epoch) return new Date(epoch * 1000);
  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
}

/** Row -> the exact shape `user.subscription` expects in the browser. */
export function toClientSubscription(
  row: {
    plan: string;
    status: string;
    startDate: Date;
    endDate: Date;
    stripeCustomerId: string | null;
    stripeSubscriptionId: string | null;
  } | null,
): Subscription | undefined {
  if (!row) return undefined;
  return {
    tier: row.plan as Subscription['tier'],
    status: row.status as Subscription['status'],
    startedAt: row.startDate.toISOString(),
    endsAt: row.endDate.toISOString(),
    stripeCustomerId: row.stripeCustomerId ?? undefined,
    stripeSubscriptionId: row.stripeSubscriptionId ?? undefined,
  };
}

/** Most relevant subscription for a user: an active/trialing one, else the newest. */
export async function getActiveSubscription(userId: string) {
  const live = await prisma.subscription.findFirst({
    where: { userId, status: { in: ['active', 'trialing'] } },
    orderBy: { createdAt: 'desc' },
  });
  if (live) return live;
  return prisma.subscription.findFirst({
    where: { userId },
    orderBy: { createdAt: 'desc' },
  });
}

/** Upserts a subscription row, resolving the user from metadata or an existing row. */
export async function upsertSubscription(input: {
  stripeSubscriptionId?: string | null;
  stripeCustomerId?: string | null;
  userId?: string | null;
  priceId?: string | null;
  tier?: string | null;
  status: string;
  endDate?: Date | null;
}): Promise<{ userId: string } | null> {
  let userId = input.userId ?? null;

  if (!userId && input.stripeSubscriptionId) {
    const existing = await prisma.subscription.findFirst({
      where: { stripeSubscriptionId: input.stripeSubscriptionId },
    });
    userId = existing?.userId ?? null;
  }
  if (!userId && input.stripeCustomerId) {
    const existing = await prisma.subscription.findFirst({
      where: { stripeCustomerId: input.stripeCustomerId },
      orderBy: { createdAt: 'desc' },
    });
    userId = existing?.userId ?? null;
  }
  if (!userId) return null;

  const described = input.priceId ? describePrice(input.priceId) : null;
  const plan = input.tier || described?.tier || 'pro';
  const status = normalizeStatus(input.status);
  const endDate = input.endDate ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  const existing =
    (input.stripeSubscriptionId
      ? await prisma.subscription.findFirst({
          where: { stripeSubscriptionId: input.stripeSubscriptionId },
        })
      : null) ||
    (await prisma.subscription.findFirst({
      where: { userId, status: { in: ['active', 'trialing'] } },
      orderBy: { createdAt: 'desc' },
    }));

  const data = {
    plan,
    status,
    endDate,
    stripeCustomerId: input.stripeCustomerId ?? existing?.stripeCustomerId ?? null,
    stripeSubscriptionId: input.stripeSubscriptionId ?? existing?.stripeSubscriptionId ?? null,
  };

  if (existing) {
    await prisma.subscription.update({ where: { id: existing.id }, data });
  } else {
    await prisma.subscription.create({
      data: { ...data, userId, startDate: new Date() },
    });
  }

  return { userId };
}

/** Absolute origin for Stripe redirect URLs, preferring the configured app URL. */
export function appOrigin(request: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return configured.replace(/\/$/, '');
  const origin = request.headers.get('origin');
  if (origin) return origin;
  const host = request.headers.get('host');
  const proto = request.headers.get('x-forwarded-proto') || 'https';
  return host ? `${proto}://${host}` : 'http://localhost:3000';
}
