'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Flame,
  Trophy,
  Star,
  Calendar,
  Target,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

type MotivationData = {
  userId: string;
  currentStreak: number;
  longestStreak: number;
  totalDaysActive: number;
  xp: number;
  level: number;
  achievements: string[];
  motivationMessage: string;
  newAchievements: string[];
};

export default function MotivationPage() {
  const [motivation, setMotivation] = useState<MotivationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState('user_001');

  useEffect(() => {
    fetchMotivation();
  }, []);

  async function fetchMotivation() {
    try {
      setLoading(true);
      const res = await fetch(`/api/motivation?userId=${userId}`);
      const data = await res.json();
      setMotivation(data);
    } catch (error) {
      console.error('Failed to fetch motivation:', error);
    } finally {
      setLoading(false);
    }
  }

  const handleLogActivity = async (activityType: string, xpEarned: number) => {
    try {
      await fetch('/api/motivation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, activityType, xpEarned }),
      });
      fetchMotivation();
    } catch (error) {
      console.error('Failed to log activity:', error);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 backdrop-blur-xl py-6 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                Daily Motivation
              </h1>
              <p className="text-muted-foreground mt-1">
                AI-powered encouragement for your nursing journey
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Input
                placeholder="User ID"
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none w-48"
              />
              <Button onClick={fetchMotivation} className="hidden sm:block">
                Refresh
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {loading ? (
          <div className="col-span-3 py-8 text-center">
            <div className="animate-pulse rounded-full bg-muted h-8 w-32 mx-auto" />
            <p className="text-muted-foreground mt-2">Loading motivation...</p>
          </div>
        ) : motivation && (
          <div className="grid gap-6 md:grid-grid-cols-2">
            {/* Motivation Message Card */}
            <Card className="p-6">
              <div className="text-4xl font-bold text-primary">{motivation.motivationMessage}</div>
              <p className="text-muted-foreground mt-2">
                Keep pushing forward, nurse. Your dedication matters.
              </p>
            </Card>

            {/* Progress Stats */}
            {motivation && (
              <Card className="p-6">
                <h2 className="text-lg font-bold text-foreground mb-4">Your Progress</h2>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-muted-foreground">Current Streak</p>
                    <p className="text-2xl font-bold text-orange-500">{motivation.currentStreak} days</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Longest Streak</p>
                    <p className="text-2xl font-bold text-yellow-500">{motivation.longestStreak} days</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div>
                    <p className="text-xs text-muted-foreground">Total Days</p>
                    <p className="text-sm text-muted-foreground">{motivation.totalDaysActive}</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Level</p>
                    <p className="text-2xl font-bold text-purple-500">{motivation.level}</p>
                  </div>
                </div>
                <div className="mt-4">
                  <p className="text-xs text-muted-foreground">XP</p>
                  <p className="text-lg font-semibold text-foreground">{motivation.xp} XP</p>
                </div>
              </Card>
            )}

            {/* Achievements */}
            {motivation && motivation.achievements.length > 0 && (
              <Card className="p-6">
                <h2 className="text-lg font-bold text-foreground mb-4">Achievements</h2>
                <div className="flex gap-2">
                  {motivation.achievements.map((ach: string) => (
                    <Badge
                      key={ach}
                      variant="secondary"
                      className="text-xs py-1 px-2 rounded"
                    >
                      {ach}
                    </Badge>
                  ))}
                </div>
              </Card>
            )}

            {/* Action Buttons */}
            <div className="mt-6 pt-6 border-t border-border/50">
              <div className="grid grid-cols-2 gap-3">
                <Button
                  onClick={() => handleLogActivity('study', 10)}
                  className="w-full"
                >
                  <Flame className="w-4 h-4 mr-2" /> Log 10 XP Study Session
                </Button>
                <Button
                  onClick={() => handleLogActivity('quiz', 15)}
                  variant="outline"
                  className="w-full"
                >
                  <Star className="w-4 h-4 mr-2" /> Log 15 XP Quiz Completed
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}