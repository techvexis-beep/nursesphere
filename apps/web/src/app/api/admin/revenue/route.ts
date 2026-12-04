import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const monthlyPrice: Record<string, number> = { pro: 19, enterprise: 99 };

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ('response' in auth) return auth.response;

  const now = new Date();
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const [totalUsers, subscriptions, recentSubscriptions] = await Promise.all([
    prisma.user.count(),
    prisma.subscription.findMany({
      where: { status: { in: ['active', 'trialing'] }, startDate: { lte: now }, endDate: { gte: now } },
      distinct: ['userId'],
      orderBy: { createdAt: 'desc' },
      select: { userId: true, plan: true },
    }),
    prisma.subscription.findMany({
      orderBy: { createdAt: 'desc' },
      take: 8,
      select: { id: true, plan: true, status: true, createdAt: true, user: { select: { firstName: true, lastName: true, email: true } } },
    }),
  ]);

  const proUsers = subscriptions.filter((item) => item.plan.toLowerCase() === 'pro').length;
  const enterpriseUsers = subscriptions.filter((item) => item.plan.toLowerCase() === 'enterprise').length;
  const mrr = subscriptions.reduce((total, item) => total + (monthlyPrice[item.plan.toLowerCase()] ?? 0), 0);
  const activeSubscribers = subscriptions.length;
  const monthlySubscriptions = await prisma.subscription.findMany({
    where: { createdAt: { gte: sixMonthsAgo } },
    select: { plan: true, createdAt: true },
  });
  const monthlyRevenue = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(sixMonthsAgo.getFullYear(), sixMonthsAgo.getMonth() + index, 1);
    const monthSubscriptions = monthlySubscriptions.filter((item) => item.createdAt.getFullYear() === date.getFullYear() && item.createdAt.getMonth() === date.getMonth());
    const subscription = monthSubscriptions.reduce((sum, item) => sum + (monthlyPrice[item.plan.toLowerCase()] ?? 0), 0);
    return { month: date.toLocaleString('en', { month: 'short' }), subscription, total: subscription };
  });

  return NextResponse.json({
    metrics: { mrr, arr: mrr * 12, activeSubscribers, freeUsers: Math.max(totalUsers - activeSubscribers, 0), proUsers, enterpriseUsers, arpu: activeSubscribers ? mrr / activeSubscribers : 0, totalUsers },
    monthlyRevenue,
    recentSubscriptions: recentSubscriptions.map((item) => ({ ...item, customer: `${item.user.firstName} ${item.user.lastName}` })),
  });
}
