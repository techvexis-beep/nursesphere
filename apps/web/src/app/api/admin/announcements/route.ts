import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ('response' in auth) return auth.response;

  const announcements = await prisma.adminAnnouncement.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return NextResponse.json({ announcements });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ('response' in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const content = typeof body?.content === 'string' ? body.content.trim() : '';
  const targetAudience = typeof body?.targetAudience === 'string' ? body.targetAudience.trim() : '';
  const status = body?.status;

  if (!title || title.length > 160 || !content || content.length > 10000) {
    return NextResponse.json({ error: 'Enter a title and announcement content within the allowed length.' }, { status: 400 });
  }
  if (!['All Users', 'Migrating Nurses', 'Nursing Students', 'Licensed Nurses'].includes(targetAudience)) {
    return NextResponse.json({ error: 'Choose a valid target audience.' }, { status: 400 });
  }
  if (!['active', 'draft'].includes(status)) {
    return NextResponse.json({ error: 'Choose draft or active status.' }, { status: 400 });
  }

  const authorRecord = await prisma.user.findUnique({
    where: { id: auth.userId },
    select: { firstName: true, lastName: true },
  });
  const author = [authorRecord?.firstName, authorRecord?.lastName].filter(Boolean).join(' ') || 'Administrator';

  const announcement = await prisma.adminAnnouncement.create({
    data: { title, content, author, targetAudience, status },
  });
  return NextResponse.json({ announcement }, { status: 201 });
}
