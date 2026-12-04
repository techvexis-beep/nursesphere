'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Megaphone,
  Globe,
  Clock,
  Shield,
  Clock as ClockIcon,
  ChevronRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface Announcement {
  id: string;
  title: string;
  content: string;
  regulator: string;
  country: string;
  category: string;
  priority: string;
  isPinned: boolean;
  publishedAt: string;
  status: string;
}

const CATEGORY_COLORS: Record<string, { bg: string; text: string }> = {
  EXAM: { bg: 'bg-pink-500/20', text: 'text-pink-400' },
  LICENSING: { bg: 'bg-indigo-500/20', text: 'text-indigo-400' },
  POLICY: { bg: 'bg-amber-500/20', text: 'text-amber-400' },
  EMERGENCY: { bg: 'bg-red-500/20', text: 'text-red-400' },
};

const COUNTRY_FLAGS: Record<string, string> = {
  USA: '🇺🇸',
  UK: '🇬🇧',
  Australia: '🇦🇺',
  Canada: '🇨🇦',
  UAE: '🇦🇪',
  Ireland: '🇮🇪',
  Germany: '🇩🇪',
  Singapore: '🇸🇬',
  Philippines: '🇵🇭',
};

export default function RegulatorAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCountry, setSelectedCountry] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');

  useEffect(() => {
    fetchAnnouncements();
  }, []);

  async function fetchAnnouncements() {
    try {
      const params = new URLSearchParams();
      if (selectedCountry !== 'all') params.set('country', selectedCountry);
      if (selectedCategory !== 'all') params.set('category', selectedCategory);
      if (selectedPriority !== 'all') params.set('priority', selectedPriority);

      const res = await fetch(`/api/regulators/announcements?${params}`);
      const data = await res.json();
      setAnnouncements(data.announcements || []);
    } catch (error) {
      console.error('Failed to fetch announcements:', error);
    } finally {
      setLoading(false);
    }
  }

  const countries = ['all', 'USA', 'UK', 'Australia', 'Canada', 'UAE', 'Ireland', 'Germany', 'Singapore', 'Philippines'];
  const categories = ['all', 'EXAM', 'LICENSING', 'POLICY', 'EMERGENCY'];
  const priorities = ['all', 'URGENT', 'HIGH', 'NORMAL'];

  const pinnedAnnouncements = announcements.filter(a => a.isPinned);
  const regularAnnouncements = announcements.filter(a => !a.isPinned);

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/50 backdrop-blur-xl py-6 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                Regulator Announcements
              </h1>
              <p className="text-muted-foreground mt-1">
                Official updates from nursing regulatory bodies worldwide
              </p>
            </div>
            <Link href="/regulators" className="px-4 py-2 bg-card border border-border rounded-xl hover:bg-muted transition-colors">
              <Shield className="w-4 h-4 mr-2" />
              Regulator Directory
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Filter Bar */}
        <div className="flex flex-wrap gap-3 mb-6">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-muted-foreground" />
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none"
            >
              {countries.map((c) => (
                <option key={c} value={c}>
                  {COUNTRY_FLAGS[c] || '🌍'} {c}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-muted-foreground" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none"
            >
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <ClockIcon className="w-4 h-4 text-muted-foreground" />
            <select
              value={selectedPriority}
              onChange={(e) => setSelectedPriority(e.target.value)}
              className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none"
            >
              {priorities.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <Button
            onClick={() => {
              setSelectedCountry('all');
              setSelectedCategory('all');
              setSelectedPriority('all');
            }}
            variant="outline"
            size="sm"
          >
            Clear Filters
          </Button>
        </div>

        {/* Pinned Announcements */}
        {pinnedAnnouncements.length > 0 && (
          <div className="mb-8">
            <h2 className="text-lg font-bold text-foreground mb-4 flex items-center gap-2">
              <Pin className="w-4 h-4 text-amber-400" />
              Pinned Announcements
            </h2>
            <div className="grid gap-4">
              {pinnedAnnouncements.map((announcement) => (
                <AnnouncementCard key={announcement.id} announcement={announcement} featured={true} />
              ))}
            </div>
          </div>
        )}

        {/* Regular Announcements */}
        <div>
          <h2 className="text-lg font-bold text-foreground mb-4">
            Recent Announcements
          </h2>
          <div className="grid gap-4">
            {loading ? (
              <div className="col-span-3 py-8 text-center">
                <div className="animate-pulse rounded-full bg-muted h-8 w-32 mx-auto" />
                <p className="text-muted-foreground mt-2">Loading announcements...</p>
              </div>
            ) : regularAnnouncements.length === 0 ? (
              <div className="col-span-3 py-8 text-center">
                <p className="text-muted-foreground">No announcements found.</p>
              </div>
            ) : (
              <AnimatePresence>
                {regularAnnouncements.map((announcement) => (
                  <motion.div
                    key={announcement.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="group"
                  >
                    <AnnouncementCard key={announcement.id} announcement={announcement} featured={false} />
                  </motion.div>
                ))}
              </AnimatePresence>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Pin({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function AnnouncementCard({ announcement, featured }: { announcement: Announcement; featured?: boolean }) {
  const catColor = CATEGORY_COLORS[announcement.category] || CATEGORY_COLORS['EXAM'];
  const priorityColors: Record<string, string> = {
    URGENT: 'bg-destructive/20 text-destructive',
    HIGH: 'bg-orange-500/20 text-orange-400',
    NORMAL: 'bg-secondary/20 text-secondary-foreground',
  };

  return (
    <Card className="p-4 hover:border-primary/50 transition-colors cursor-pointer">
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className={`px-2 py-1 rounded-md text-xs font-medium ${catColor.bg} ${catColor.text}`}>
            {announcement.category}
          </span>
          {announcement.priority !== 'NORMAL' && (
            <span className={`px-2 py-1 rounded-md text-xs font-medium ${priorityColors[announcement.priority]}`}>
              {announcement.priority}
            </span>
          )}
          {announcement.isPinned && (
            <span className="px-2 py-1 rounded-md text-xs font-medium bg-amber-500/20 text-amber-400">
              PINNED
            </span>
          )}
        </div>
        <span className="text-xs text-muted-foreground">
          {new Date(announcement.publishedAt).toLocaleDateString()}
        </span>
      </div>
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs text-muted-foreground">{COUNTRY_FLAGS[announcement.country] || '🌍'}</span>
        <span className="text-sm font-medium text-foreground">{announcement.regulator}</span>
        <span className="text-xs text-muted-foreground">· {announcement.country}</span>
      </div>
      <h3 className="font-semibold text-foreground text-lg mb-2 group-hover:text-primary transition-colors">
        {announcement.title}
      </h3>
      <p className="text-sm text-muted-foreground leading-relaxed mb-4">
        {announcement.content}
      </p>
      <div className="flex items-center justify-between">
        <Badge variant="secondary">{announcement.status.toUpperCase()}</Badge>
        <Link href={`/regulators/${announcement.regulator.toLowerCase().replace(/\s+/g, '-')}`} className="text-sm text-primary hover:underline">
          View Regulator <ChevronRight className="w-3 h-3 ml-1" />
        </Link>
      </div>
    </Card>
  );
}