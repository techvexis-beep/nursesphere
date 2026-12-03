'use client';

import Link from 'next/link';
import { Activity, ArrowUpRight, BadgeCheck, Building2, HelpCircle, FileText, MessageSquareText, RefreshCw, Route, Users } from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { RegulatorDashboardData } from '@/lib/regulator-api';
import { RegulatorWorkspaceNav } from './RegulatorWorkspaceNav';

interface Props {
  dashboard: RegulatorDashboardData;
  organizations: Array<{ id: string; name: string; country: string; isVerified: boolean }>;
  selectedId: string;
  onSelect: (id: string) => void;
  isRefreshing: boolean;
  onRefresh: () => void;
}

const dateLabel = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value));
const timeLabel = (value: string) => new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));

const statDetails = (dashboard: RegulatorDashboardData) => [
  { label: 'Nurses tracking', value: dashboard.stats.trackedNurses, note: `${dashboard.stats.newTrackers} added in 30 days`, icon: Users, color: 'text-cyan-400' },
  { label: 'Questions to answer', value: dashboard.stats.pendingQuestions, note: 'Awaiting an official response', icon: MessageSquareText, color: 'text-amber-400' },
  { label: 'Active pathways', value: dashboard.stats.activePathways, note: 'Visible to the nursing community', icon: Route, color: 'text-emerald-400' },
  { label: 'Published guidance', value: dashboard.stats.publishedAnnouncements + dashboard.stats.publishedFAQs, note: `${dashboard.stats.publishedAnnouncements} notices · ${dashboard.stats.publishedFAQs} FAQs`, icon: FileText, color: 'text-violet-400' },
];

export function RegulatorDashboardView({ dashboard, organizations, selectedId, onSelect, isRefreshing, onRefresh }: Props) {
  const stats = statDetails(dashboard);
  const hasAnalytics = dashboard.analytics.length > 0;
  const displayName = dashboard.regulator.region ? `${dashboard.regulator.name} · ${dashboard.regulator.region}` : dashboard.regulator.name;

  return (
    <div className="mx-auto w-full max-w-7xl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
            <Building2 aria-hidden="true" className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">Regulatory overview</h1>
              {dashboard.regulator.isVerified && <Badge variant="success" className="gap-1"><BadgeCheck aria-hidden="true" className="h-3.5 w-3.5" />Verified</Badge>}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{displayName} · {dashboard.regulator.country}</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {organizations.length > 1 && (
            <label className="sr-only" htmlFor="regulator-select">Select regulator organization</label>
          )}
          {organizations.length > 1 && (
            <select
              id="regulator-select"
              value={selectedId}
              onChange={(event) => onSelect(event.target.value)}
              className="min-h-11 max-w-full rounded-lg border border-border bg-card px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name} · {organization.country}</option>)}
            </select>
          )}
          <Button variant="outline" onClick={onRefresh} disabled={isRefreshing} aria-label="Refresh dashboard" className="min-h-11">
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
        </div>
      </div>

      <RegulatorWorkspaceNav />

      <section aria-label="Regulator performance" className="mb-6 grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, note, icon: Icon, color }) => (
          <div key={label} className="bg-card px-5 py-5 sm:px-6">
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-medium text-muted-foreground">{label}</p>
              <Icon aria-hidden="true" className={`h-4 w-4 ${color}`} />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{value.toLocaleString()}</p>
            <p className="mt-1 text-xs text-muted-foreground">{note}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.45fr)_minmax(20rem,0.9fr)]">
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6" aria-labelledby="interest-heading">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h2 id="interest-heading" className="text-base font-semibold">Nurse interest</h2>
              <p className="mt-1 text-sm text-muted-foreground">Active nurses tracked in recent reporting periods</p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Activity aria-hidden="true" className="h-3.5 w-3.5 text-emerald-400" />Last 30 days</span>
          </div>
          {hasAnalytics ? (
            <div className="h-64 w-full" role="img" aria-label="Line chart of active nurse interest over the last 30 days">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dashboard.analytics} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="nurseInterest" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#2dd4bf" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#2dd4bf" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={dateLabel} tickLine={false} axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} minTickGap={28} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} allowDecimals={false} />
                  <Tooltip labelFormatter={(label) => dateLabel(String(label))} contentStyle={{ background: 'hsl(var(--popover))', border: '1px solid hsl(var(--border))', borderRadius: 10, color: 'hsl(var(--popover-foreground))' }} />
                  <Area type="monotone" dataKey="activeNurses" name="Active nurses" stroke="#2dd4bf" strokeWidth={2.5} fill="url(#nurseInterest)" activeDot={{ r: 4 }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex h-64 flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 text-center">
              <Activity aria-hidden="true" className="mb-3 h-6 w-6 text-muted-foreground" />
              <p className="text-sm font-medium">Analytics will appear here</p>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">There is no reporting history for this regulator yet. Activity will populate as analytics are recorded.</p>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card" aria-labelledby="queue-heading">
          <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-5 sm:px-6">
            <div>
              <h2 id="queue-heading" className="text-base font-semibold">Question queue</h2>
              <p className="mt-1 text-sm text-muted-foreground">Official questions awaiting your review</p>
            </div>
            <Badge variant={dashboard.stats.pendingQuestions ? 'warning' : 'secondary'}>{dashboard.stats.pendingQuestions.toLocaleString()} pending</Badge>
          </div>
          {dashboard.questions.length > 0 ? (
            <ul className="divide-y divide-border">
              {dashboard.questions.map((question) => (
                <li key={question.id} className="px-5 py-4 sm:px-6">
                  <p className="line-clamp-2 text-sm leading-6">{question.question}</p>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <time className="text-xs text-muted-foreground" dateTime={question.createdAt}>{timeLabel(question.createdAt)}</time>
                    <Link href={`/regulator-dashboard/questions?question=${encodeURIComponent(question.id)}`} className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 text-sm font-medium text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      Review <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex min-h-56 flex-col items-center justify-center px-6 text-center">
              <HelpCircle aria-hidden="true" className="mb-3 h-6 w-6 text-muted-foreground" />
              <p className="text-sm font-medium">You’re all caught up</p>
              <p className="mt-1 text-sm text-muted-foreground">New questions from nurses will appear in this queue.</p>
            </div>
          )}
          <div className="border-t border-border p-4">
            <Link href="/regulator-dashboard/questions" className="inline-flex min-h-11 w-full items-center justify-center rounded-md border border-input bg-background px-4 text-sm font-medium text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Open question inbox</Link>
          </div>
        </section>
      </div>

      <section className="mt-6 overflow-hidden rounded-xl border border-border bg-card" aria-labelledby="activity-heading">
        <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-5 sm:px-6">
          <div>
            <h2 id="activity-heading" className="text-base font-semibold">Recent content activity</h2>
            <p className="mt-1 text-sm text-muted-foreground">Latest changes across your regulator workspace</p>
          </div>
          <Link href="/regulator-dashboard/announcements" className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 text-sm font-medium text-primary hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Manage content <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
          </Link>
        </div>
        {dashboard.activity.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead className="bg-muted/60 text-xs font-medium text-muted-foreground">
                <tr><th scope="col" className="px-6 py-3">Type</th><th scope="col" className="px-6 py-3">Title</th><th scope="col" className="px-6 py-3">Status</th><th scope="col" className="px-6 py-3">Last updated</th></tr>
              </thead>
              <tbody className="divide-y divide-border">
                {dashboard.activity.map((item) => (
                  <tr key={`${item.type}-${item.id}`}>
                    <td className="whitespace-nowrap px-6 py-4 capitalize text-muted-foreground">{item.type}</td>
                    <td className="max-w-md truncate px-6 py-4 font-medium">{item.title}</td>
                    <td className="px-6 py-4"><Badge variant={item.isPublished ? 'success' : 'secondary'}>{item.isPublished ? 'Published' : 'Draft'}</Badge></td>
                    <td className="whitespace-nowrap px-6 py-4 text-muted-foreground">{timeLabel(item.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex min-h-40 flex-col items-center justify-center px-6 text-center">
            <FileText aria-hidden="true" className="mb-3 h-6 w-6 text-muted-foreground" />
            <p className="text-sm font-medium">No content activity yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Your latest announcements, pathways and FAQs will show here.</p>
          </div>
        )}
      </section>
    </div>
  );
}
