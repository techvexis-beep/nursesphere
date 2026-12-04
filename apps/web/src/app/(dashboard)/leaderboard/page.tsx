'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy,
  Flame,
  Award,
  TrendingUp,
  Star,
  Crown,
  Users,
  Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface LeaderboardEntry {
  id: string;
  name: string;
  avatar?: string;
  level: number;
  xp: number;
  streak: number;
  rank: number;
  badge: string;
  isCurrentUser: boolean;
}

const mockLeaderboard: LeaderboardEntry[] = [
  { id: '1', name: 'Sarah Williams', level: 12, xp: 1250, streak: 14, rank: 1, badge: 'NCLEX Champion', isCurrentUser: false },
  { id: '2', name: 'Michael Chen', level: 11, xp: 1100, streak: 10, rank: 2, badge: 'Week Warrior', isCurrentUser: false },
  { id: '3', name: 'Emily Johnson', level: 10, xp: 980, streak: 7, rank: 3, badge: 'Question Pro', isCurrentUser: false },
  { id: '4', name: 'James Wilson', level: 9, xp: 850, streak: 5, rank: 4, badge: 'Dedicated Learner', isCurrentUser: false },
  { id: '5', name: 'Anna Martinez', level: 8, xp: 720, streak: 3, rank: 5, badge: 'Newcomer', isCurrentUser: false },
  { id: '6', name: 'David Kim', level: 7, xp: 600, streak: 2, rank: 6, badge: 'Getting Started', isCurrentUser: true },
  { id: '7', name: 'Rachel Green', level: 6, xp: 450, streak: 1, rank: 7, badge: 'Newcomer', isCurrentUser: false },
  { id: '8', name: 'Marcus Lee', level: 5, xp: 320, streak: 1, rank: 8, badge: 'Newcomer', isCurrentUser: false },
];

export default function LeaderboardPage() {
  const [viewMode, setViewMode] = useState<'global' | 'friends'>('global');
  const [userStats, setUserStats] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchUserStats();
  }, []);

  async function fetchUserStats() {
    try {
      setLoading(true);
      const res = await fetch('/api/streak?userId=user_001');
      const data = await res.json();
      setUserStats({
        userId: 'user_001',
        currentStreak: data.currentStreak,
        longestStreak: data.longestStreak,
        totalDaysActive: data.totalDaysActive,
        xp: data.xp,
        level: data.level,
        achievements: data.achievements,
      });
    } catch (error) {
      console.error('Failed to fetch user stats:', error);
    } finally {
      setLoading(false);
    }
  }

  async function updateStreak() {
    try {
      const res = await fetch('/api/streak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: 'user_001', activityType: 'study', xpEarned: 10 }),
      });
      const data = await res.json();
      if (data.success !== false) {
        setUserStats((prev: any) => prev ? {
          ...prev,
          currentStreak: data.currentStreak,
          longestStreak: data.longestStreak,
          totalDaysActive: data.totalDaysActive,
          xp: data.xp,
          level: data.level,
          achievements: data.achievements,
        } : null);
      }
    } catch (error) {
      console.error('Failed to update streak:', error);
    }
  }

  const currentUserEntry = mockLeaderboard.find((e) => e.isCurrentUser);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 backdrop-blur-xl py-6 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground">Leaderboard</h1>
              <p className="text-muted-foreground mt-1">
                Compare your progress with other nurses worldwide
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={viewMode}
                onChange={(e) => setViewMode(e.target.value as 'global' | 'friends')}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none"
              >
                <option value="global">Global Leaderboard</option>
                <option value="friends">Friends Only</option>
              </select>
              <Button onClick={updateStreak} className="hidden sm:block">
                <Clock className="w-4 h-4 mr-2" /> Log Activity Today
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* User Stats Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          {userStats && [
            { label: 'Current Streak', value: userStats.currentStreak, icon: '🔥', color: 'text-orange-500' },
            { label: 'Longest Streak', value: userStats.longestStreak, icon: '🏆', color: 'text-yellow-500' },
            { label: 'Total Days Active', value: userStats.totalDaysActive, icon: '📅', color: 'text-blue-500' },
            { label: 'Level', value: userStats.level, icon: '⭐', color: 'text-purple-500' },
          ].map((stat) => (
            <Card key={stat.label} className="p-4">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-lg ${stat.color}/20 flex items-center justify-center`}>{stat.icon}</div>
                <div>
                  <p className="text-xs text-muted-foreground">{stat.label}</p>
                  <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>

        {/* Achievements */}
        {userStats && userStats.achievements && userStats.achievements.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-bold text-foreground mb-4">Your Achievements</h2>
            <div className="flex gap-3">
              {userStats.achievements.map((achId: string) => (
                <div key={achId} className="flex items-center gap-2 px-3 py-2 rounded-lg border bg-amber-500/10 text-amber-400/20 border-amber-500/30">
                  <span>🏆</span>
                  <span className="text-xs font-medium">{achId}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Leaderboard Tabs */}
        <div className="flex gap-4 mb-6 border-b border-border pb-2">
          {['global', 'friends'].map((mode, index) => (
            <button key={index} onClick={() => setViewMode(mode as 'global' | 'friends')} className={viewMode === (mode as 'global' | 'friends') ? 'px-4 py-2 text-sm font-medium border-b-2 border-primary text-primary transition-colors' : 'px-4 py-2 text-sm font-medium border-b-2 border-transparent text-muted-foreground hover:text-foreground'}>
              {mode === 'global' ? 'Global' : 'Friends'}
            </button>
          ))}
        </div>

        {/* Leaderboard List */}
        <div className="space-y-2">
          <div className="grid grid-cols-7 gap-2 p-3 bg-muted/50 rounded-xl text-xs font-medium text-muted-foreground">
            <div>Rank</div>
            <div className="col-span-3">Nurse</div>
            <div>Level</div>
            <div>XP</div>
            <div>Streak</div>
            <div>Badge</div>
          </div>
          <AnimatePresence>
            {mockLeaderboard.slice(0, 10).map((entry) => (
              <motion.div key={entry.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className={`grid grid-cols-7 gap-2 p-3 rounded-xl border border-border ${entry.isCurrentUser ? 'bg-primary/10 border-primary/30' : 'bg-muted/30 hover:bg-muted transition-colors'}`}>
                <div className={`text-sm font-bold ${entry.rank === 1 ? 'text-yellow-500' : entry.rank === 2 ? 'text-gray-400' : entry.rank === 3 ? 'text-orange-500' : 'text-muted-foreground'}`}>#{entry.rank}</div>
                <div className="col-span-3 flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center"><span className="text-primary font-bold text-sm">{entry.name.charAt(0)}</span></div>
                  <div>
                    <p className="text-sm font-medium text-foreground">{entry.name}</p>
                    <p className="text-xs text-muted-foreground">Level {entry.level}</p>
                  </div>
                </div>
                <div className="text-sm text-muted-foreground">{entry.level}</div>
                <div className="text-sm text-muted-foreground">{entry.xp}</div>
                <div className="flex items-center gap-1 text-sm"><Flame className="w-3 h-3 text-orange-500" /><span className="font-medium">{entry.streak}</span></div>
                <div className="flex items-center"><Badge variant="secondary" className="text-xs">{entry.badge}</Badge></div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {/* Current User Highlight */}
        {currentUserEntry && (
          <Card className="mt-8 p-4 border-primary/20 bg-primary/5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="text-2xl">👤</span>
                <div>
                  <p className="font-bold text-foreground">You're #{currentUserEntry.rank}</p>
                  <p className="text-sm text-muted-foreground">{currentUserEntry.xp} XP • {currentUserEntry.streak} day streak</p>
                </div>
              </div>
              <Button variant="outline" onClick={updateStreak}>Log Activity Today</Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}