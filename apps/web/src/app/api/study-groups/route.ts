import { NextResponse } from 'next/server';

// In-production: This would fetch from a database with real-time sync
// For now, mock study groups

const studyGroups = [
  {
    id: '1',
    name: 'Post-Op Recovery Nurses',
    subject: 'Post-operative care and recovery',
    memberCount: 47,
    onlineCount: 12,
    mentor: 'Sarah Johnson, RN',
    schedule: 'Mon/Wed/Fri 8PM ET',
    level: 'All Levels',
    status: 'active',
  },
  {
    id: '2',
    name: 'NCLEX Preparation',
    subject: 'NCLEX-RN exam preparation',
    memberCount: 89,
    onlineCount: 23,
    mentor: 'Marcus Chen, RN',
    schedule: 'Tue/Thu 7PM ET',
    level: 'Exam Prep',
    status: 'active',
  },
  {
    id: '3',
    name: 'ICU Fundamentals',
    subject: 'Critical care nursing basics',
    memberCount: 34,
    onlineCount: 8,
    mentor: 'Dr. Williams, MD',
    schedule: 'Mon/Wed 6PM ET',
    level: 'Intermediate',
    status: 'active',
  },
  {
    id: '4',
    name: 'Leadership & Management',
    subject: 'Nurse leadership development',
    memberCount: 21,
    onlineCount: 5,
    mentor: 'Lisa Martinez, RN-BSN',
    schedule: 'Thu 9PM ET',
    level: 'Experienced',
    status: 'active',
  },
];

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const level = searchParams.get('level');

    let filtered = studyGroups;

    if (status) {
      filtered = filtered.filter((g) => g.status === status);
    }
    if (level) {
      filtered = filtered.filter((g) => g.level === level);
    }

    return NextResponse.json({
      groups: filtered,
      total: filtered.length,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch study groups' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, subject, mentor, schedule, level } = body;

    if (!name || !subject) {
      return NextResponse.json(
        { error: 'Name and subject are required' },
        { status: 400 }
      );
    }

    const newGroup = {
      id: String(studyGroups.length + 1),
      name,
      subject,
      memberCount: 1,
      onlineCount: 0,
      mentor: mentor || 'TBD',
      schedule: schedule || 'TBD',
      level: level || 'All Levels',
      status: 'active',
    };

    studyGroups.push(newGroup);

    return NextResponse.json({
      success: true,
      group: newGroup,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to create study group' },
      { status: 500 }
    );
  }
}