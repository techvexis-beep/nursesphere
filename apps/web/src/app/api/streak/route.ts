import { NextResponse } from 'next/server';

// Mock streak data - in production, this would come from a database
// keyed by userId with daily activity records
const userStreaks: Record<string, {
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string | null;
  totalDaysActive: number;
  xp: number;
  level: number;
  achievements: string[];
}> = {};

// Helper to get today's date string (YYYY-MM-DD)
function getTodayString(): string {
  return new Date().toISOString().split('T')[0];
}

// Helper to check if a date is yesterday
function isYesterday(dateStr: string): boolean {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  return dateStr === yesterday.toISOString().split('T')[0];
}

// Helper to check if a date is today
function isToday(dateStr: string): boolean {
  return dateStr === getTodayString();
}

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

    let streak = userStreaks[userId];

    // Initialize if new user
    if (!streak) {
      streak = {
        currentStreak: 0,
        longestStreak: 0,
        lastActivityDate: null,
        totalDaysActive: 0,
        xp: 0,
        level: 1,
        achievements: [],
      };
      userStreaks[userId] = streak;
    }

    return NextResponse.json({
      userId,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      lastActivityDate: streak.lastActivityDate,
      totalDaysActive: streak.totalDaysActive,
      xp: streak.xp,
      level: streak.level,
      achievements: streak.achievements,
      streakProgress: streak.currentStreak, // days in current streak
      streakGoal: 7, // weekly goal
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to fetch streak data' },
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

    let streak = userStreaks[userId];

    // Initialize if new user
    if (!streak) {
      streak = {
        currentStreak: 0,
        longestStreak: 0,
        lastActivityDate: null,
        totalDaysActive: 0,
        xp: 0,
        level: 1,
        achievements: [],
      };
      userStreaks[userId] = streak;
    }

    const today = getTodayString();

    // Check if already active today
    if (streak.lastActivityDate === today) {
      // Already active today - just add XP
      streak.xp += xpEarned;
      // Check for level up
      const newLevel = Math.floor(streak.xp / 100) + 1;
      if (newLevel > streak.level) {
        streak.level = newLevel;
      }
      return NextResponse.json({
        userId,
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
        lastActivityDate: streak.lastActivityDate,
        totalDaysActive: streak.totalDaysActive,
        xp: streak.xp,
        level: streak.level,
        achievements: streak.achievements,
        streakUpdated: false,
        message: 'Already active today. XP added.',
      });
    }

    // Determine if streak continues
    let streakContinued = false;
    if (streak.lastActivityDate) {
      if (isYesterday(streak.lastActivityDate)) {
        streakContinued = true; // Consecutive day
      } else if (!isToday(streak.lastActivityDate)) {
        streakContinued = false; // Streak broken
      }
    }

    if (streakContinued || streak.currentStreak === 0) {
      streak.currentStreak += 1;
    } else {
      streak.currentStreak = 1; // Reset to 1 (today counts)
    }

    // Update longest streak
    if (streak.currentStreak > streak.longestStreak) {
      streak.longestStreak = streak.currentStreak;
    }

    streak.lastActivityDate = today;
    streak.totalDaysActive += 1;
    streak.xp += xpEarned;

    // Level up calculation
    const newLevel = Math.floor(streak.xp / 100) + 1;
    if (newLevel > streak.level) {
      streak.level = newLevel;
    }

    // Achievement logic
    const newAchievements: string[] = [];
    if (streak.currentStreak >= 3 && !streak.achievements.includes('week_warrior')) {
      streak.achievements.push('week_warrior');
      newAchievements.push('week_warrior');
    }
    if (streak.currentStreak >= 7 && !streak.achievements.includes('weekly_master')) {
      streak.achievements.push('weekly_master');
      newAchievements.push('weekly_master');
    }
    if (streak.currentStreak >= 30 && !streak.achievements.includes('monthly_master')) {
      streak.achievements.push('monthly_master');
      newAchievements.push('monthly_master');
    }
    if (streak.totalDaysActive >= 10 && !streak.achievements.includes('dedicated_learner')) {
      streak.achievements.push('dedicated_learner');
      newAchievements.push('dedicated_learner');
    }

    userStreaks[userId] = streak;

    return NextResponse.json({
      userId,
      currentStreak: streak.currentStreak,
      longestStreak: streak.longestStreak,
      lastActivityDate: streak.lastActivityDate,
      totalDaysActive: streak.totalDaysActive,
      xp: streak.xp,
      level: streak.level,
      achievements: streak.achievements,
      streakUpdated: true,
      streakContinued,
      newAchievements,
      xpEarned,
      message: streakContinued
        ? `Streak continued! ${streak.currentStreak} day streak.`
        : streak.currentStreak === 1
        ? 'New streak started!'
        : 'Streak reset. Starting fresh.',
    });
  } catch (error) {
    return NextResponse.json(
      { error: 'Failed to update streak' },
      { status: 500 }
    );
  }
}