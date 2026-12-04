import { NextResponse } from 'next/server';

// Mock announcements - in production, this would come from a database
const announcements = [
  {
    id: '1',
    title: 'NCLEX-RN Passing Standard Update 2025',
    content: 'The NCSBN Board of Directors has approved a new passing standard for the NCLEX-RN examination, effective April 1, 2025. All candidates testing on or after this date will be evaluated against the new standard.',
    regulator: 'NCSBN',
    country: 'USA',
    category: 'EXAM',
    priority: 'HIGH',
    isPinned: true,
    publishedAt: '2026-03-15',
    status: 'published',
  },
  {
    id: '2',
    title: 'New NCLEX-RN Test Plan Implementation',
    content: 'A new NCLEX-RN test plan will be implemented on April 1, 2025, introducing updated content areas including clinical judgment measurement model items.',
    regulator: 'NCSBN',
    country: 'USA',
    category: 'EXAM',
    priority: 'NORMAL',
    isPinned: false,
    publishedAt: '2026-03-10',
    status: 'published',
  },
  {
    id: '3',
    title: 'NMC English Language Requirements Update',
    content: 'The Nursing and Midwifery Council has updated acceptable English language test evidence for international applicants. OET and IELTS scores remain valid for 2 years.',
    regulator: 'NMC',
    country: 'UK',
    category: 'LICENSING',
    priority: 'NORMAL',
    isPinned: false,
    publishedAt: '2026-02-20',
    status: 'published',
  },
  {
    id: '4',
    title: 'AHPRA Streamlined Registration Pathway',
    content: 'AHPRA has introduced a streamlined registration pathway for internationally qualified nurses from recognized countries, reducing processing time to 8-12 weeks.',
    regulator: 'AHPRA',
    country: 'Australia',
    category: 'LICENSING',
    priority: 'HIGH',
    isPinned: true,
    publishedAt: '2026-01-30',
    status: 'published',
  },
  {
    id: '5',
    title: 'UAE Health Professional Licensing Fee Changes',
    content: 'The Ministry of Health and Prevention UAE has announced updated licensing fees effective March 1, 2026. New application and renewal fees apply.',
    regulator: 'MOHAP',
    country: 'UAE',
    category: 'POLICY',
    priority: 'URGENT',
    isPinned: false,
    publishedAt: '2026-02-15',
    status: 'published',
  },
  {
    id: '6',
    title: 'Canada NCLEX Transition Update',
    content: 'Several Canadian provinces have transitioned to the NCLEX-RN for RN licensure. Check with your provincial regulator for specific implementation dates.',
    regulator: 'Various Provincial Regulators',
    country: 'Canada',
    category: 'EXAM',
    priority: 'NORMAL',
    isPinned: false,
    publishedAt: '2026-01-10',
    status: 'published',
  },
];

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const country = searchParams.get('country');
    const category = searchParams.get('category');
    const priority = searchParams.get('priority');
    const regulator = searchParams.get('regulator');

    let filtered = announcements.filter(a => a.status === 'published');

    if (country) {
      filtered = filtered.filter(a => a.country === country);
    }
    if (category) {
      filtered = filtered.filter(a => a.category === category);
    }
    if (priority) {
      filtered = filtered.filter(a => a.priority === priority);
    }
    if (regulator) {
      filtered = filtered.filter(a => a.regulator === regulator);
    }

    // Sort: pinned first, then by published date descending
    filtered.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();
    });

    return NextResponse.json({
      announcements: filtered,
      total: filtered.length,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch announcements' },
      { status: 500 }
    );
  }
}