'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Sparkles,
  Flame,
  Award,
  TrendingUp,
  GraduationCap,
  Briefcase,
  Globe,
  ArrowRight,
  Activity,
  Clock,
  Target,
  CheckCircle,
  Users,
  MessageCircle,
  Calendar,
  ChevronRight,
  Shield,
  BookOpen,
} from 'lucide-react';
import { useUser, ROLE_ABBREVIATIONS } from '@/context/UserContext';
import { Button } from '@/components/ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui';
import { Badge } from '@/components/ui';

// ---------------------------------------------------------------------------
// Mock data — replace with real API calls when backend is ready
// ---------------------------------------------------------------------------

const quickActions = [
  { href: '/study-tutor', label: 'AI Study Tutor', icon: Sparkles, color: 'bg-violet-500' },
  { href: '/exams', label: 'NCLEX / Exam Prep', icon: GraduationCap, color: 'bg-emerald-500' },
  { href: '/migration', label: 'Migration Pathways', icon: Globe, color: 'bg-cyan-500' },
  { href: '/logbook', label: 'Clinical Logbook', icon: BookOpen, color: 'bg-blue-500' },
  { href: '/jobs', label: 'Find Jobs / Marketplace', icon: Briefcase, color: 'bg-blue-500' },
  { href: '/community', label: 'Community & AMAs', icon: Users, color: 'bg-purple-500' },
];

const weeklyActivity = [
  { day: 'Mon', value: 45, label: '45 min' },
  { day: 'Tue', value: 60, label: '60 min' },
  { day: 'Wed', value: 30, label: '30 min' },
  { day: 'Thu', value: 75, label: '75 min' },
  { day: 'Fri', value: 55, label: '55 min' },
  { day: 'Sat', value: 20, label: '20 min' },
  { day: 'Sun', value: 0, label: 'Rest day' },
];

const recentActivity = [
  { id: 1, type: 'exam', title: 'Completed NCLEX Practice Test', score: '85%', time: '2 hours ago' },
  { id: 2, type: 'log', title: 'Logged 8 clinical hours', score: null, time: '5 hours ago' },
  { id: 3, type: 'job', title: 'Applied to St. Mary\'s Hospital', score: null, time: 'Yesterday' },
  { id: 4, type: 'exam', title: 'Cardiac medications quiz', score: '92%', time: '2 days ago' },
  { id: 5, type: 'migration', title: 'Updated NMC pathway progress', score: null, time: '3 days ago' },
];

const upcomingTasks = [
  { id: 1, title: 'Complete 20 NCLEX practice questions', priority: 'high', due: 'Today', completed: false },
  { id: 2, title: 'Review cardiac medications', priority: 'medium', due: 'Tomorrow', completed: false },
  { id: 3, title: 'Log clinical hours', priority: 'low', due: 'This week', completed: true },
  { id: 4, title: 'Schedule NMC document review', priority: 'medium', due: 'Friday', completed: false },
];

const nextBestAction = {
  title: 'Complete your NCLEX preparation',
  description: 'You\'re 78% exam-ready. Finish 20 practice questions today to maintain your streak.',
  action: 'Start NCLEX Prep',
  href: '/exams',
  icon: GraduationCap,
  color: 'bg-emerald-500',
};

// ---------------------------------------------------------------------------
// Helper components
// ---------------------------------------------------------------------------

const StatCard: React.FC<{
  label: string;
  value: string | number;
  sublabel: string;
  trend: string;
  icon: React.ComponentType<any>;
  progress?: number; // 0-100
  trendColor?: 'green' | 'red' | 'gray';
}> = ({
  label,
  value,
  sublabel,
  trend,
  icon: Icon,
  progress,
  trendColor = 'green',
}) => {
  const trendColors = {
    green: 'text-green-500',
    red: 'text-red-500',
    gray: 'text-muted-foreground',
  };
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">{label}</span>
          <Icon className="w-4 h-4 text-muted-foreground" />
        </div>
      </div>
      <div className="text-2xl font-bold text-foreground mb-2">{value}</div>
      {progress !== undefined && (
        <div className="w-full bg-muted/50 rounded-full h-1.5 mb-2 overflow-hidden">
          <div
            className="h-full bg-primary rounded-full transition-all duration-500"
            style={{ width: `${Math.min(progress, 100)}%` }}
          />
        </div>
      )}
      <div className="text-xs text-muted-foreground">{sublabel}</div>
      <div className={`flex items-center gap-1 mt-2 text-xs font-medium ${trendColors[trendColor]}`}>
        <TrendingUp className="w-3 h-3" />
        <span>{trend}</span>
      </div>
    </Card>
  );
};

const StudySparkline: React.FC<{ data: { day: string; value: number; label: string }[] }> = ({
  data,
}) => {
  const maxValue = Math.max(...data.map((d) => d.value));
  return (
    <div className="h-24 w-full flex items-end gap-1 px-2">
      {data.map((point, i) => (
        <div
          key={point.day}
          className="flex flex-col items-center gap-1"
        >
          <div
            className="w-full bg-primary rounded-t-md transition-all duration-500"
            style={{
              height: maxValue > 0 ? `${(point.value / maxValue) * 100}%` : '0%',
            }}
          />
          <span className="text-xs text-muted-foreground">{point.day}</span>
        </div>
      ))}
    </div>
  );
};

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case 'high': return 'bg-red-500/10 text-red-500 border-red-500/20';
    case 'medium': return 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20';
    case 'low': return 'bg-green-500/10 text-green-500 border-green-500/20';
    default: return 'bg-muted text-muted-foreground';
  }
};

// ---------------------------------------------------------------------------
// Dashboard Page
// ---------------------------------------------------------------------------

export default function Dashboard() {
  const { user } = useUser();
  const [greeting, setGreeting] = useState('Good morning');
  const [expandedTasks, setExpandedTasks] = useState(false);

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour < 12) setGreeting('Good morning');
    else if (hour < 18) setGreeting('Good afternoon');
    else setGreeting('Good evening');
  }, []);

  const userName = user?.firstName || user?.name?.split(' ')[0] || 'Nurse';
  const userRole = user?.role || 'NURSE_STUDENT';
  const roleTitle = {
    LICENSED_NURSE: 'Registered Nurse',
    NURSE_STUDENT: 'Student Nurse',
    MIGRATING_NURSE: 'Migrating Nurse',
    REGULATORY_BODY: 'Regulatory Body',
    NURSE_ADVOCATE: 'Nurse Advocate',
    ADMIN: 'Administrator',
  }[userRole] || 'Nurse';

  const userCountry = user?.profile?.country || 'Not set';
  const targetCountry = user?.profile?.targetCountry || 'Not set';
  const specialization = user?.profile?.specialization || 'General Nursing';

  return (
    <div className="space-y-8 pb-20 md:pb-8">
      {/* Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl md:text-3xl font-bold text-foreground">
            {greeting}, {userName}
          </h1>
          <p className="text-sm text-muted-foreground">
            {roleTitle} • {userCountry} → {targetCountry}
          </p>
        </div>
        <Link href="/study-tutor">
          <Button size="lg" className="w-full md:w-auto">
            <Sparkles className="w-4 h-4 mr-2" />
            Start AI Chat
          </Button>
        </Link>
      </div>

      {/* Role Badge */}
      <div className="flex items-center gap-2">
        <Badge variant="secondary" className="uppercase text-xs tracking-wider">
          {ROLE_ABBREVIATIONS[userRole] || 'STN'}
        </Badge>
        <Badge variant="outline">
          Level {user?.level || 1} • XP {user?.xp || 0}
        </Badge>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        {/* Migration Readiness Card - clickable */}
        <StatCard
          label="Migration Readiness"
          value={user?.migrationReadiness || '62%'}
          sublabel={user?.migrationDetails || 'Overall progress'}
          trend={user?.migrationTrend || '+5% this month – driven by consistent study'}
          icon={Globe}
          progress={user?.migrationProgress || 62}
          trendColor="green"
          onClick={() => user?.profile?.targetCountry ? window.location.href = '/migration' : null}
        />

        {/* Exam Readiness Card */}
        <StatCard
          label="Exam Readiness"
          value={user?.examReadiness || '78%'}
          sublabel={user?.nextExam ? `Next: ${user.nextExam}` : 'NCLEX-RN preparedness'}
          trend={user?.examTrend || '+12% this month – AI-driven weak area targeting'}
          icon={Target}
          progress={user?.examProgress || 78}
          trendColor="green"
        />

        {/* Clinical Hours Card - country-specific target */}
        <StatCard
          label="Clinical Hours"
          value={`${user?.profile?.clinicalHours || 45} of ${user?.profile?.clinicalTarget || 100} required`}
          sublabel={user?.profile?.clinicalTarget ? `Target for ${user.profile.targetCountry || 'USA'}` : 'of 100 required'}
          trend={user?.clinicalTrend || 'Logging consistently'}
          icon={Clock}
          progress={user?.clinicalHoursProgress || Math.min((user?.profile?.clinicalHours || 45) / (user?.profile?.clinicalTarget || 100) * 100, 100)}
          trendColor="green"
        />

        {/* Streak Card - gamification */}
        <StatCard
          label="Streak"
          value={`${user?.streak || 0} days`}
          sublabel={user?.streak ? 'Keep it up!' : 'Start today'}
          trend={user?.streak ? 'Active streak – driven by Motivation Agent' : 'Start your journey'}
          icon={Flame}
          progress={Math.min((user?.streak || 0) / 30 * 100, 100)}
          trendColor={user?.streak ? 'green' : 'gray'}
        />

        {/* Pathway Progress Card (optional 5th card on desktop) */}
        <StatCard
          label="Pathway Progress"
          value={`${user?.pathwayProgress || '85%'} complete`}
          sublabel={user?.pathwayDetails || 'NCLEX → Migration → Licensure'}
          trend={user?.pathwayTrend || '+3% this month – progressing through stages'}
          icon={TrendingUp}
          progress={user?.pathwayProgress || 85}
          trendColor="green"
        />
      </div>

      {/* Weekly Study Trend */}
      <Card className="p-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="w-5 h-5" />
            Weekly Study Time
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-end gap-2 h-32 px-4 pb-4">
            {weeklyActivity.map((point) => (
              <div
                key={point.day}
                className="flex flex-col items-center gap-2"
              >
                <div
                  className="w-full bg-primary/20 rounded-t-md hover:bg-primary transition-all duration-300"
                  style={{
                    height: point.value > 0 ? `${point.value}%` : '0%',
                  }}
                />
                <span className="text-xs">{point.label}</span>
                <span className="text-[10px] text-muted-foreground">{point.day}</span>
              </div>
            ))}
          </div>
          <div className="flex justify-between text-xs text-muted-foreground mt-2 px-2">
            <span>Mon</span>
            <span>Sun</span>
          </div>
        </CardContent>
      </Card>

      {/* Next Best Action */}
      <Card className="p-5 bg-gradient-to-br from-primary/5 to-primary/10 border-primary/20">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-lg ${nextBestAction.color} flex items-center justify-center`}>
            <nextBestAction.icon className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-foreground">{nextBestAction.title}</h3>
            <p className="text-sm text-muted-foreground">{nextBestAction.description}</p>
          </div>
          <Link href={nextBestAction.href}>
            <Button size="sm" variant="outline" className="whitespace-nowrap">
              {nextBestAction.action} <ChevronRight className="w-3 h-3 ml-1" />
            </Button>
          </Link>
        </div>
      </Card>

      {/* Main Content Grid */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Quick Actions - Full width on mobile, left on desktop */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex items-center justify-between">
            <CardTitle>Quick Actions</CardTitle>
            <Link href="/dashboard" className="text-sm text-primary hover:underline">
              View all <ChevronRight className="w-3 h-3 ml-1" />
            </Link>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {quickActions.map((action) => (
                <Link key={action.href} href={action.href}>
                  <motion.div
                    whileHover={{ y: -4 }}
                    className="flex flex-col items-center gap-3 p-4 rounded-xl border border-border hover:border-primary/50 transition-colors cursor-pointer"
                  >
                    <div className={`w-12 h-12 rounded-xl ${action.color} flex items-center justify-center`}>
                      <action.icon className="w-6 h-6 text-white" />
                    </div>
                    <span className="text-sm font-medium text-foreground text-center">
                      {action.label}
                    </span>
                  </motion.div>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Upcoming Tasks */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Upcoming Tasks</span>
              <Badge variant="secondary">{upcomingTasks.filter(t => !t.completed).length}</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {upcomingTasks.map((task) => (
              <div
                key={task.id}
                className={`flex items-center gap-3 p-3 rounded-lg border border-border/50 ${
                  task.completed ? 'bg-muted/30 opacity-70' : 'bg-white/50 hover:bg-muted/50 transition-colors'
                }`}
              >
                <input
                  type="checkbox"
                  defaultChecked={task.completed}
                  className="mt-0.5 text-primary"
                />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium ${task.completed ? 'line-through text-muted-foreground' : 'text-foreground'}`}>
                    {task.title}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Due: {task.due}
                  </p>
                </div>
                <span className={`text-xs font-medium px-2 py-0.5 rounded ${getPriorityColor(task.priority)}`}>
                  {task.priority}
                </span>
              </div>
            ))}
            {expandedTasks ? (
              <div className="mt-3 pt-3 border-t border-border/50">
                <Link href="/tasks" className="block">
                  <Button variant="ghost" size="sm" className="w-full">
                    View all tasks <ChevronRight className="w-3 h-3 ml-1" />
                  </Button>
                </Link>
              </div>
            ) : (
              <button
                onClick={() => setExpandedTasks(true)}
                className="mt-2 text-xs text-primary hover:text-primary/80 underline underline-offset-4"
              >
                Show more tasks
              </button>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="w-5 h-5" />
            Recent Activity
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {recentActivity.map((activity) => (
              <div key={activity.id} className="flex items-center gap-4 p-3 rounded-lg hover:bg-muted/50 transition-colors">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                  {activity.type === 'exam' && <GraduationCap className="w-5 h-5 text-primary" />}
                  {activity.type === 'log' && <Clock className="w-5 h-5 text-primary" />}
                  {activity.type === 'job' && <Briefcase className="w-5 h-5 text-primary" />}
                  {activity.type === 'migration' && <Shield className="w-5 h-5 text-primary" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground">
                    {activity.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {activity.time}
                  </p>
                </div>
                {activity.score && (
                  <Badge variant="success">{activity.score}</Badge>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Community Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5" />
            Community
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-primary/5 border border-primary/20">
              <div className="flex items-center gap-3 mb-3">
                <MessageCircle className="w-5 h-5 text-primary" />
                <span className="font-medium text-foreground">Discussion</span>
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                Join conversations with nurses from around the world
              </p>
              <Link href="/community">
                <Button variant="outline" size="sm">
                  Browse Discussions
                </Button>
              </Link>
            </div>
            <div className="p-4 rounded-xl bg-muted">
              <div className="flex items-center gap-3 mb-3">
                <Calendar className="w-5 h-5 text-muted-foreground" />
                <span className="font-medium text-foreground">Live Events</span>
              </div>
              <p className="text-sm text-muted-foreground mb-3">
                Attend live AMAs with nursing experts
              </p>
              <Link href="/ama">
                <Button variant="outline" size="sm">
                  View Schedule
                </Button>
              </Link>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

