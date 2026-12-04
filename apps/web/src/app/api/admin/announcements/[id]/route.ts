import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(request);
  if ('response' in auth) return auth.response;

  const body = await request.json().catch(() => null);
  if (!['active', 'draft', 'archived'].includes(body?.status)) {
    return NextResponse.json({ error: 'Choose a valid announcement status.' }, { status: 400 });
  }

  const result = await prisma.adminAnnouncement.updateMany({
    where: { id: params.id },
    data: { status: body.status },
  });
  if (!result.count) return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 });

  const announcement = await prisma.adminAnnouncement.findUnique({ where: { id: params.id } });
  return NextResponse.json({ announcement });
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(request);
  if ('response' in auth) return auth.response;

  const result = await prisma.adminAnnouncement.deleteMany({ where: { id: params.id } });
  if (!result.count) return NextResponse.json({ error: 'Announcement not found.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
