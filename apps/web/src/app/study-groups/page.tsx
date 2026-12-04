'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Users,
  Video,
  Calendar,
  Clock,
  Filter,
  CheckCircle,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface StudyGroup {
  id: string;
  name: string;
  subject: string;
  memberCount: number;
  onlineCount: number;
  mentor: string;
  schedule: string;
  level: string;
  status: string;
}

interface StudyGroupsPageState {
  groups: StudyGroup[];
  loading: boolean;
  filterStatus: string;
  filterLevel: string;
  searchQuery: string;
  submitting: boolean;
  name: string;
  subject: string;
  mentor: string;
  schedule: string;
  level: string;
}

export default function StudyGroupsPage() {
  const [groups, setGroups] = useState<StudyGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterLevel, setFilterLevel] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [mentor, setMentor] = useState('');
  const [schedule, setSchedule] = useState('');
  const [level, setLevel] = useState('all');

  useEffect(() => {
    fetchGroups();
  }, [filterStatus, filterLevel, searchQuery]);

  async function fetchGroups() {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filterStatus !== 'all') params.set('status', filterStatus);
      if (filterLevel !== 'all') params.set('level', filterLevel);
      if (searchQuery) params.set('search', searchQuery);
      const res = await fetch(`/api/study-groups?${params}`);
      const data = await res.json();
      setGroups(data.groups || []);
    } catch (error) {
      console.error('Failed to fetch study groups:', error);
    } finally {
      setLoading(false);
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await fetch('/api/study-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, subject, mentor, schedule, level }),
      });
      setSubmitting(false);
      setName('');
      setSubject('');
      setMentor('');
      setSchedule('');
      setLevel('all');
      fetchGroups();
    } catch (error) {
      console.error('Failed to create study group:', error);
      setSubmitting(false);
    }
  };

  const filteredGroups = groups.filter((group) => {
    const matchesStatus =
      filterStatus === 'all' || group.status === filterStatus;
    const matchesLevel =
      filterLevel === 'all' || group.level === filterLevel;
    const matchesSearch =
      group.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      group.subject.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesLevel && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 backdrop-blur-xl py-6 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                Study Groups & Live Rooms
              </h1>
              <p className="text-muted-foreground mt-1">
                Connect with fellow nurses for focused learning sessions
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none"
              >
                <option value="all">All Groups</option>
                <option value="active">Active</option>
              </select>
              <select
                value={filterLevel}
                onChange={(e) => setFilterLevel(e.target.value)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm ml-2 focus:border-primary/50 outline-none"
              >
                <option value="all">All Levels</option>
                <option value="exam prep">Exam Prep</option>
                <option value="intermediate">Intermediate</option>
                <option value="experienced">Experienced</option>
              </select>
              <Input
                placeholder="Search groups..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm mr-2 focus:border-primary/50 outline-none w-48"
              />
              <Button onClick={fetchGroups} className="hidden sm:block">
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
            <p className="text-muted-foreground mt-2">Loading groups...</p>
          </div>
        ) : filteredGroups.length === 0 ? (
          <div className="col-span-3 py-8 text-center">
            <Users className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-foreground">No groups found</h3>
            <p className="text-muted-foreground">
              Start your own group below or try different filters.
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {filteredGroups.map((group) => (
              <motion.div
                key={group.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="group cursor-pointer"
              >
                <Card className="p-5 hover:border-primary/50 transition-colors">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-lg bg-primary/20 flex items-center justify-center flex-shrink-0">
                      <Users className="text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-foreground text-lg mb-1">
                        {group.name}
                      </h3>
                      <p className="text-xs text-muted-foreground mb-1">
                        {group.subject}
                      </p>
                      <p className="text-xs text-muted-foreground mb-2">
                        Mentor: {group.mentor}
                      </p>
                      <p className="text-xs text-muted-foreground mb-3">
                        {group.schedule}
                      </p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{group.memberCount} members</span>
                        <span>•</span>
                        <span>{group.onlineCount} online</span>
                      </div>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        )}

        {/* Create Study Group Section */}
        <div className="mt-8 pt-8 border-t border-border/50">
          <h2 className="text-2xl font-bold text-foreground mb-6">
            Create a Study Group
          </h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-6">
            <div>
              <Input
                placeholder="Group Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
                required
                className="grid-col"
              />
              <Input
                placeholder="Subject/Focus"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                disabled={submitting}
                required
                className="grid-col"
              />
            </div>
            <div>
              <Input
                placeholder="Mentor (optional)"
                value={mentor}
                onChange={(e) => setMentor(e.target.value)}
                disabled={submitting}
                className="grid-col"
              />
              <Input
                placeholder="Schedule (e.g., Mon/Wed 8PM ET)"
                value={schedule}
                onChange={(e) => setSchedule(e.target.value)}
                disabled={submitting}
                className="grid-col"
              />
            </div>

            <div>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value)}
                disabled={submitting}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm w-full focus:border-primary/50 outline-none"
              >
                <option value="all">Level</option>
                <option value="exam prep">Exam Prep</option>
                <option value="intermediate">Intermediate</option>
                <option value="experienced">Experienced</option>
              </select>
            </div>

            <div className="col-span-2 pt-4">
              <Button
                type="submit"
                disabled={submitting}
                className="w-full"
              >
                {submitting ? 'Creating...' : 'Create Study Group'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}