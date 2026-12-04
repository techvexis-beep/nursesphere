import { NextResponse } from 'next/server';

// Mock policy alerts - in production, these would come from a database
// and be triggered by actual regulator policy changes
const policyAlerts = [
  {
    id: '1',
    title: 'NCSBN Clinical Judgment Measurement Model Update',
    content: 'NCSBN has updated the Clinical Judgment Measurement Model (CJMM) for NGN items. New case study formats will be introduced in Q3 2026.',
    regulator: 'NCSBN',
    country: 'USA',
    changeType: 'EXAM_FORMAT',
    effectiveDate: '2026-07-01',
    severity: 'HIGH',
    createdAt: '2026-03-20',
    isRead: false,
  },
  {
    id: '2',
    title: 'NMC Revalidation Requirements Change',
    content: 'The NMC has updated revalidation requirements for UK nurses. Additional reflective practice hours are now required every 3 years.',
    regulator: 'NMC',
    country: 'UK',
    changeType: 'REVALIDATION',
    effectiveDate: '2026-04-01',
    severity: 'MEDIUM',
    createdAt: '2026-03-10',
    isRead: false,
  },
  {
    id: '3',
    title: 'AHPRA English Language Evidence Update',
    content: 'AHPRA now accepts additional English language test providers for initial registration. PTE Academic scores are now accepted.',
    regulator: 'AHPRA',
    country: 'Australia',
    changeType: 'LICENSING',
    effectiveDate: '2026-02-15',
    severity: 'LOW',
    createdAt: '2026-02-15',
    isRead: true,
  },
  {
    id: '4',
    title: 'UAE MOHAP Licensing Portal Migration',
    content: 'The UAE Ministry of Health and Prevention is migrating to a new online licensing portal. All applications must be submitted through the new system after March 31, 2026.',
    regulator: 'MOHAP',
    country: 'UAE',
    changeType: 'PORTAL',
    effectiveDate: '2026-03-31',
    severity: 'URGENT',
    createdAt: '2026-03-01',
    isRead: false,
  },
];

// Mock user followed regulators - in production, this would be per-user
const userFollowedRegulators = [
  { regulatorId: 'ncbns', regulator: 'NCSBN', country: 'USA' },
  { regulatorId: 'nmc', regulator: 'NMC', country: 'UK' },
  { regulatorId: 'ahpra', regulator: 'AHPRA', country: 'Australia' },
];

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const isRead = searchParams.get('isRead');
    const severity = searchParams.get('severity');
    const country = searchParams.get('country');

    let filtered = policyAlerts.filter(a => {
      // Only show alerts for regulators the user follows
      const follows = userFollowedRegulators.some(f => f.regulator === a.regulator);
      if (!follows) return false;
      if (isRead !== undefined) {
        const readBool = isRead === 'true';
        return a.isRead === readBool;
      }
      if (severity) return a.severity === severity;
      if (country) return a.country === country;
      return true;
    });

    // Sort by created date descending
    filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const unreadCount = policyAlerts.filter(a => !a.isRead).length;

    return NextResponse.json({
      alerts: filtered,
      total: filtered.length,
      unreadCount,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch policy alerts' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { alertId, isRead } = body;

    if (!alertId || isRead === undefined) {
      return NextResponse.json(
        { error: 'alertId and isRead are required' },
        { status: 400 }
      );
    }

    // In production, update the database
    const alert = policyAlerts.find(a => a.id === alertId);
    if (!alert) {
      return NextResponse.json({ error: 'Alert not found' }, { status: 404 });
    }

    alert.isRead = isRead;

    return NextResponse.json({ success: true, alert });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to update alert' },
      { status: 500 }
    );
  }
}