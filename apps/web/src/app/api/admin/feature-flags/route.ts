import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-auth';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

const defaults = [
  { key: 'ai-study-tutor', name: 'AI Study Tutor', description: 'Enable AI-powered study assistance', enabled: true, rolloutPercentage: 100, category: 'AI Features' },
  { key: 'video-consultation', name: 'Video Consultation', description: 'Enable video consultation feature', enabled: false, rolloutPercentage: 0, category: 'Features' },
  { key: 'blockchain-credentials', name: 'Blockchain Credentials', description: 'Verify credentials on blockchain', enabled: true, rolloutPercentage: 50, category: 'Security' },
  { key: 'live-qa-sessions', name: 'Live Q&A Sessions', description: 'Enable live Q&A with regulators', enabled: true, rolloutPercentage: 100, category: 'Community' },
  { key: 'gamification', name: 'Gamification', description: 'Enable badges and rewards system', enabled: true, rolloutPercentage: 100, category: 'Engagement' },
  { key: 'marketplace', name: 'Marketplace', description: 'Enable nurse marketplace', enabled: true, rolloutPercentage: 80, category: 'Features' },
];

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if ('response' in auth) return auth.response;

  await Promise.all(defaults.map((flag) => prisma.featureFlag.upsert({
    where: { key: flag.key },
    create: flag,
    update: {},
  })));

  const featureFlags = await prisma.featureFlag.findMany({ orderBy: [{ category: 'asc' }, { name: 'asc' }] });
  return NextResponse.json({ featureFlags });
}
