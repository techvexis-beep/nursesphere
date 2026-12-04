import { NextResponse } from 'next/server';

// In-production: This would fetch from a database
// For now, mock success stories

const successStories = [
  {
    id: '1',
    name: 'Sarah Johnson',
    previousRole: 'CNA',
    newRole: 'RN',
    program: 'Accelerated BSN',
    graduationYear: 2024,
    timeline: '8 months',
    message: 'NurseSphere helped me stay organized and motivated throughout my BSN program. The streak system kept me daily on track!',
    avatar: '/images/avatar1.png',
    category: 'graduation',
    upvotes: 42,
  },
  {
    id: '2',
    name: 'Marcus Chen',
    previousRole: 'LPN',
    newRole: 'RN',
    program: 'NCLEX Prep',
    graduationYear: 2024,
    timeline: '3 months',
    message: 'The AI motivation messages kept me going during tough study sessions. Worth every penny!',
    avatar: '/images/avatar2.png',
    category: 'certification',
    upvotes: 31,
  },
  {
    id: '3',
    name: 'Emily Rodriguez',
    previousRole: 'Medical Assistant',
    newRole: 'RN',
    program: 'Bridge Program',
    graduationYear: 2024,
    timeline: '6 months',
    message: 'Community support and leaderboards pushed me to finish my degree. Thank you, NurseSphere!',
    avatar: '/images/avatar3.png',
    category: 'degree',
    upvotes: 28,
  },
  {
    id: '4',
    name: 'David Park',
    previousRole: 'CNA',
    newRole: 'LPN',
    program: 'LPN Certification',
    graduationYear: 2023,
    timeline: '4 months',
    message: 'The progress dashboards kept me accountable. I finally passed my licensure exam!',
    avatar: '/images/avatar4.png',
    category: 'licensure',
    upvotes: 19,
  },
];

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category');
    const limit = Number(searchParams.get('limit') || '10');

    let filtered = successStories;

    if (category) {
      filtered = filtered.filter((s) => s.category === category);
    }

    filtered = filtered.sort((a, b) => b.upvotes - a.upvotes);
    const topStories = filtered.slice(0, limit);

    return NextResponse.json({
      stories: topStories,
      total: filtered.length,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch success stories' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, previousRole, newRole, program, timeline, message } = body;

    if (!name || !previousRole || !newRole || !program || !timeline || !message) {
      return NextResponse.json(
        { error: 'All fields are required' },
        { status: 400 }
      );
    }

    const newStory = {
      id: String(successStories.length + 1),
      name,
      previousRole,
      newRole,
      program,
      graduationYear: new Date().getFullYear(),
      timeline,
      message,
      avatar: `/images/avatar${successStories.length + 1}.png`,
      category: 'user-submitted',
      upvotes: 0,
    };

    successStories.push(newStory);

    return NextResponse.json({
      success: true,
      story: newStory,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to submit success story' },
      { status: 500 }
    );
  }
}