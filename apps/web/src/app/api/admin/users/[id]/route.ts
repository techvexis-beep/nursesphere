import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

const allowedRoles = new Set(['LICENSED_NURSE', 'NURSE_STUDENT', 'MIGRATING_NURSE', 'REGULATORY_BODY', 'NURSE_ADVOCATE', 'ADMIN']);

export async function PATCH(request: NextRequest, { params }: { params: { id: string } }) {
  const auth = await requireAdmin(request);
  if ('response' in auth) return auth.response;

  const id = params.id;
  const existing = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true, isActive: true } });
  if (!existing) return NextResponse.json({ error: 'User not found' }, { status: 404 });

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }

  const data: { firstName?: string; lastName?: string; email?: string; phone?: string | null; role?: string; isActive?: boolean; isVerified?: boolean } = {};
  const profileData: { country?: string | null; bio?: string | null } = {};
  if (typeof body.firstName === 'string' && body.firstName.trim()) data.firstName = body.firstName.trim().slice(0, 100);
  if (typeof body.lastName === 'string' && body.lastName.trim()) data.lastName = body.lastName.trim().slice(0, 100);
  if (typeof body.email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email)) data.email = body.email.trim().toLowerCase();
  if (typeof body.phone === 'string' || body.phone === null) data.phone = typeof body.phone === 'string' ? body.phone.slice(0, 40) : null;
  if (typeof body.country === 'string' || body.country === null) profileData.country = typeof body.country === 'string' ? body.country.slice(0, 100) : null;
  if (typeof body.bio === 'string' || body.bio === null) profileData.bio = typeof body.bio === 'string' ? body.bio.slice(0, 2000) : null;
  if (typeof body.role === 'string' && allowedRoles.has(body.role)) data.role = body.role;
  if (typeof body.isActive === 'boolean') data.isActive = body.isActive;
  if (typeof body.isVerified === 'boolean') data.isVerified = body.isVerified;

  if (id === auth.userId && (data.role && data.role !== 'ADMIN' || data.isActive === false)) {
    return NextResponse.json({ error: 'You cannot remove your own admin access' }, { status: 400 });
  }
  if (Object.keys(data).length === 0 && Object.keys(profileData).length === 0) return NextResponse.json({ error: 'No valid fields provided' }, { status: 400 });

  try {
    if (Object.keys(data).length) await prisma.user.update({ where: { id }, data });
    if (Object.keys(profileData).length) {
      await prisma.userProfile.upsert({
        where: { userId: id },
        create: { userId: id, ...profileData },
        update: profileData,
      });
    }
    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, firstName: true, lastName: true, phone: true, role: true, isVerified: true, isActive: true, createdAt: true, profile: { select: { country: true, bio: true } } },
    });
    return NextResponse.json({ user });
  } catch {
    return NextResponse.json({ error: 'Unable to update user. Check that the email is not already in use.' }, { status: 409 });
  }
}
