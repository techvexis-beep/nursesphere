import { NextResponse } from 'next/server';

// In-production: This would fetch from a database or AI service
// For now, mock motivation messages based on streak and achievements

const motivationMessages: Record<string, Array<string>> = {
  '0': [
    'Keep going! Every expert was once a beginner. \u2764\uFE0F\u200D🌱',
    'You have got this! Each study session brings you closer to your goals.',
    'Small steps each day lead to big results.',
  ],
  '1': [
    'Day 1 completed! You are building a habit that will transform your career. \u2764\uFE0F\u200D💪',
    'Streak started! Consistency is the key to mastery.',
    'First day in the books. Keep the momentum going!',
  ],
  '3': [
    'Week warrior! 3 days straight - that is how habits are formed. \u2764\uFE0F\u200D🔥',
    'Three days strong! You are building unstoppable momentum.',
    'Great work hitting 3 days. Your future self is thanking you!',
  ],
  '7': [
    'Weekly Master! Seven days straight is amazing. \u2764\uFE0F\u200D🏆',
    'You have conquered a full week of consistent learning. Incredible!',
    'Seven days straight - you are in the elite circle of dedicated learners.',
  ],
  '30': [
    'Monthly Master! Thirty days straight is legendary. \u2764\uFE0F\u200D👑',
    'A full month of consistent study - this is what mastery is made of.',
    'Thirty days straight - you are not just learning, you are transforming.',
  ],
};

const achievementMessages: Record<string, string> = {
  week_warrior: '\uD83D\uDCEA Week Warrior unlocked! You studied 3 days in a row!',
  weekly_master: '\uD83C\uDFC6 Weekly Master unlocked! You studied 7 days in a row!',
  monthly_master: '\uD83C\uDFC1 Monthly Master unlocked! You studied 30 days in a row!',
  dedicated_learner: '\uD83D\uDDDD Dedicated Learner unlocked! 10 total days active!',
};

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    if (!userId) {
      return NextResponse.json(
        { error: 'userId is required' },
        { status: 400 }
      );
    }

    // In production, fetch from DB; here we use mock data based on streak
    const streaks = {
      'user_001': { currentStreak: 5, longestStreak: 10, totalDaysActive: 15, xp: 450, level: 5, achievements: ['week_warrior', 'dedicated_learner'] },
      'user_002': { currentStreak: 1, longestStreak: 3, totalDaysActive: 5, xp: 120, level: 2, achievements: [] },
    }[userId] || { currentStreak: 0, longestStreak: 0, totalDaysActive: 0, xp: 0, level: 1, achievements: [] };

    const { currentStreak, longestStreak, totalDaysActive, xp, level, achievements } = streaks;

    // Get motivation message based on current streak
    const streakKey = String(currentStreak);
    const messages = motivationMessages[streakKey] || motivationMessages['0'];

    // Get random message
    const randomMessage =
      messages[Math.floor(Math.random() * messages.length)];

    // Build achievement messages
    const newAchievementMessages: Array<string> = [];
    achievements.forEach((ach: string) => {
      if (achievementMessages[ach]) {
        newAchievementMessages.push(achievementMessages[ach]);
      }
    });

    return NextResponse.json({
      userId,
      currentStreak,
      longestStreak,
      totalDaysActive,
      xp,
      level,
      achievements,
      motivationMessage: randomMessage,
      newAchievements: newAchievementMessages,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch motivation data' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { userId, activityType, xpEarned = 10 } = body;

    if (!userId) {
      return NextResponse.json(
        { error: 'userId is required' },
        { status: 400 }
      );
    }

    // In production, this would update the database
    // For now, return success with updated data
    return NextResponse.json({
      success: true,
      userId,
      message: `Activity logged: ${activityType || 'study'} - ${xpEarned} XP earned`,
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to log activity' },
      { status: 500 }
    );
  }
}