import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ('response' in auth) return auth.response;

  const [totalUsers, activeUsers, unverifiedUsers, totalMigrations, examAttempts] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isVerified: false } }),
    prisma.migrationProgress.count(),
    prisma.examAttempt.count(),
  ]);

  return NextResponse.json({ totalUsers, activeUsers, unverifiedUsers, totalMigrations, examAttempts });
}
