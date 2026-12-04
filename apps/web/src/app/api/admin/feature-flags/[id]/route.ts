import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(request);
  if ('response' in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const data: { enabled?: boolean; rolloutPercentage?: number } = {};
  if (typeof body?.enabled === 'boolean') data.enabled = body.enabled;
  if (typeof body?.rolloutPercentage === 'number' && Number.isInteger(body.rolloutPercentage) && body.rolloutPercentage >= 0 && body.rolloutPercentage <= 100) {
    data.rolloutPercentage = body.rolloutPercentage;
  } else if (body?.rolloutPercentage !== undefined) {
    return NextResponse.json({ error: 'Rollout must be a whole number from 0 to 100.' }, { status: 400 });
  }
  if (!Object.keys(data).length) return NextResponse.json({ error: 'No valid flag changes were provided.' }, { status: 400 });

  const result = await prisma.featureFlag.updateMany({ where: { id: params.id }, data });
  if (!result.count) return NextResponse.json({ error: 'Feature flag not found.' }, { status: 404 });

  const featureFlag = await prisma.featureFlag.findUnique({ where: { id: params.id } });
  return NextResponse.json({ featureFlag });
}
