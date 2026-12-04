'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Star,
  Trophy,
  GraduationCap,
  Shield,
  User,
  CheckCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

interface SuccessStory {
  id: string;
  name: string;
  avatar?: string;
  previousRole: string;
  newRole: string;
  program: string;
  graduationYear: number;
  timeline: string;
  message: string;
  category: string;
  upvotes: number;
}

interface SuccessStoriesPageState {
  stories: SuccessStory[];
  loading: boolean;
  filter: string;
  submitting: boolean;
  name: string;
  previousRole: string;
  newRole: string;
  program: string;
  timeline: string;
  message: string;
}

export default function SuccessStoriesPage() {
  const [stories, setStories] = useState<SuccessStory[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [submitting, setSubmitting] = useState(false);
  const [name, setName] = useState('');
  const [previousRole, setPreviousRole] = useState('');
  const [newRole, setNewRole] = useState('');
  const [program, setProgram] = useState('');
  const [timeline, setTimeline] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    fetchStories();
  }, [filter]);

  async function fetchStories() {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filter !== 'all') params.set('category', filter);
      const res = await fetch(`/api/success-stories?${params}`);
      const data = await res.json();
      setStories(data.stories || []);
    } catch (error) {
      console.error('Failed to fetch success stories:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await fetch('/api/success-stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, previousRole, newRole, program, timeline, message }),
      });
      setSubmitting(false);
      setName('');
      setPreviousRole('');
      setNewRole('');
      setProgram('');
      setTimeline('');
      setMessage('');
      fetchStories();
    } catch (error) {
      console.error('Failed to submit success story:', error);
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 backdrop-blur-xl py-6 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                Success Stories
              </h1>
              <p className="text-muted-foreground mt-1">
                Nurses who achieved their career goals with NurseSphere
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none"
              >
                <option value="all">All Stories</option>
                <option value="graduation">Graduation</option>
                <option value="certification">Certification</option>
                <option value="degree">Degree</option>
                <option value="licensure">Licensure</option>
              </select>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {loading ? (
          <div className="col-span-3 py-8 text-center">
            <div className="animate-pulse rounded-full bg-muted h-8 w-32 mx-auto" />
            <p className="text-muted-foreground mt-2">Loading stories...</p>
          </div>
        ) : stories.length === 0 ? (
          <div className="col-span-3 py-8 text-center">
            <Star className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-bold text-foreground">No success stories yet</h3>
            <p className="text-muted-foreground">
              Be the first to share your journey!
            </p>
          </div>
        ) : (
          <div className="grid gap-4">
            {stories.map((story) => (
              <motion.div
                key={story.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="group cursor-pointer"
              >
                <Card className="p-5 hover:border-primary/50 transition-colors">
                  <div className="flex items-start gap-4">
                    {story.avatar ? (
                      <img
                        src={story.avatar}
                        alt={story.name}
                        className="w-10 h-10 rounded-full flex-shrink-0"
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center flex-shrink-0"
                      >
                        <span className="text-primary font-bold text-sm">
                          {story.name.charAt(0)}
                        </span>
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-foreground text-lg mb-1">
                        {story.name}
                      </h3>
                      <p className="text-xs text-muted-foreground mb-2">
                        {story.previousRole} → {story.newRole}
                      </p>
                      <p className="text-sm text-muted-foreground mb-3">
                        {story.program} • {story.timeline}
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        {story.message}
                      </p>
                    </div>
                    <div className="ml-4 text-right">
                      <span className="text-xs text-muted-foreground">{story.upvotes} ❤️</span>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ))}
          </div>
        )}

        {/* Submit Your Story Section */}
        <div className="mt-8 pt-8 border-t border-border/50">
          <h2 className="text-2xl font-bold text-foreground mb-6">
            Share Your Success Story
          </h2>
          <form onSubmit={handleSubmit} className="grid grid-cols-2 gap-6">
            <div>
              <Input
                placeholder="Your Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={submitting}
                required
                className="grid-col"
              />
              <Input
                placeholder="Previous Role"
                value={previousRole}
                onChange={(e) => setPreviousRole(e.target.value)}
                disabled={submitting}
                required
                className="grid-col"
              />
            </div>
            <div>
              <Input
                placeholder="New Role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
                disabled={submitting}
                required
                className="grid-col"
              />
              <Input
                placeholder="Program/Certification"
                value={program}
                onChange={(e) => setProgram(e.target.value)}
                disabled={submitting}
                required
                className="grid-col"
              />
            </div>

            <div>
              <Input
                placeholder="Timeline (e.g., 6 months)"
                value={timeline}
                onChange={(e) => setTimeline(e.target.value)}
                disabled={submitting}
                required
                className="grid-col"
              />
              <Input
                placeholder="Your story message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={submitting}
                required
                className="grid-col"
                />
            </div>

            <div className="col-span-2 pt-4">
              <Button
                type="submit"
                disabled={submitting}
                className="w-full"
              >
                {submitting ? 'Submitting...' : 'Share Your Story'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}