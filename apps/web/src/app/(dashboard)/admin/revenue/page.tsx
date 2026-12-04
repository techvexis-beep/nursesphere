'use client';

import useSWR from 'swr';
import { motion } from 'framer-motion';
import { Activity, BarChart3, CreditCard, Crown, DollarSign, RefreshCw, TrendingUp, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

interface RevenueData {
  metrics: {
    mrr: number;
    arr: number;
    activeSubscribers: number;
    freeUsers: number;
    proUsers: number;
    enterpriseUsers: number;
    arpu: number;
    totalUsers: number;
  };
  monthlyRevenue: { month: string; subscription: number; total: number }[];
  recentSubscriptions: {
    id: string;
    plan: string;
    status: string;
    createdAt: string;
    customer: string;
    user: { email: string };
  }[];
}

async function revenueFetcher(url: string): Promise<RevenueData> {
  const token = window.localStorage.getItem('token');
  const response = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!response.ok) throw new Error(response.status === 403 ? 'Admin access required' : 'Unable to load revenue data');
  return response.json();
}

function MetricCard({ title, value, subtitle, icon: Icon, color }: {
  title: string;
  value: string;
  subtitle: string;
  icon: typeof DollarSign;
  color: string;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl border border-border bg-card p-5">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">{title}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ backgroundColor: `${color}20` }}>
          <Icon size={18} style={{ color }} aria-hidden="true" />
        </span>
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{subtitle}</p>
    </motion.div>
  );
}

export default function RevenueDashboard() {
  const { data, error, mutate, isLoading } = useSWR('/api/admin/revenue', revenueFetcher, { revalidateOnFocus: false });
  const metrics = data?.metrics;
  const monthlyRevenue = data?.monthlyRevenue ?? [];
  const recentSubscriptions = data?.recentSubscriptions ?? [];
  const maxMonthlyRevenue = Math.max(1, ...monthlyRevenue.map((item) => item.subscription));

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-border bg-card p-6">
        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-emerald-500/30 bg-emerald-500/10">
              <DollarSign size={28} className="text-emerald-500" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground">Revenue Dashboard</h1>
              <p className="text-sm text-muted-foreground">Subscription estimates from the connected PostgreSQL database</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={() => mutate()} disabled={isLoading}>
            <RefreshCw size={16} className={isLoading ? 'animate-spin' : ''} aria-hidden="true" />
            Refresh
          </Button>
        </div>
        {error && <p role="alert" className="mb-4 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error.message}</p>}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard title="MRR" value={`$${(metrics?.mrr ?? 0).toLocaleString()}`} subtitle="Estimated active subscription revenue" icon={DollarSign} color="#10B981" />
          <MetricCard title="ARR" value={`$${(metrics?.arr ?? 0).toLocaleString()}`} subtitle="Annualized from current MRR" icon={TrendingUp} color="#6366F1" />
          <MetricCard title="ARPU" value={`$${(metrics?.arpu ?? 0).toFixed(2)}`} subtitle="MRR per active subscription" icon={Users} color="#8B5CF6" />
          <MetricCard title="Active subscribers" value={(metrics?.activeSubscribers ?? 0).toLocaleString()} subtitle="Active or trialing records" icon={Activity} color="#F59E0B" />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Subscription Revenue</CardTitle>
            <CreditCard size={20} className="text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between rounded-lg bg-muted/50 p-4">
                <div><p className="font-medium text-foreground">Enterprise</p><p className="text-xs text-muted-foreground">$99 / active subscription / month</p></div>
                <div className="text-right"><p className="font-semibold text-foreground">{(metrics?.enterpriseUsers ?? 0).toLocaleString()}</p><p className="text-xs text-muted-foreground">${((metrics?.enterpriseUsers ?? 0) * 99).toLocaleString()} MRR</p></div>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted/50 p-4">
                <div><p className="font-medium text-foreground">Pro</p><p className="text-xs text-muted-foreground">$19 / active subscription / month</p></div>
                <div className="text-right"><p className="font-semibold text-foreground">{(metrics?.proUsers ?? 0).toLocaleString()}</p><p className="text-xs text-muted-foreground">${((metrics?.proUsers ?? 0) * 19).toLocaleString()} MRR</p></div>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted/50 p-4">
                <div><p className="font-medium text-foreground">Free accounts</p><p className="text-xs text-muted-foreground">Users without an active subscription record</p></div>
                <p className="font-semibold text-foreground">{(metrics?.freeUsers ?? 0).toLocaleString()}</p>
              </div>
              <p className="text-xs text-muted-foreground">Other plan names have no configured price and are excluded from MRR estimates.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>New Subscription Activity</CardTitle>
            <BarChart3 size={20} className="text-emerald-500" aria-hidden="true" />
          </CardHeader>
          <CardContent>
            {monthlyRevenue.length ? (
              <div className="flex h-52 items-end justify-between gap-2" role="img" aria-label="Estimated subscription revenue by month for the last six months">
                {monthlyRevenue.map((item) => (
                  <div key={item.month} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                    <span className="text-[10px] text-muted-foreground">${item.subscription.toLocaleString()}</span>
                    <div className="flex h-36 w-full items-end rounded-t-md bg-muted/40">
                      <div className="w-full rounded-t-md bg-emerald-500 transition-[height]" style={{ height: `${Math.max(item.subscription ? 4 : 0, item.subscription / maxMonthlyRevenue * 100)}%` }} />
                    </div>
                    <span className="text-xs text-muted-foreground">{item.month}</span>
                  </div>
                ))}
              </div>
            ) : <p className="py-16 text-center text-sm text-muted-foreground">{isLoading ? 'Loading subscription history…' : 'No subscription history for the last six months.'}</p>}
            <p className="mt-4 text-xs text-muted-foreground">Revenue estimate uses subscription creation dates and configured plan prices; invoices and payment confirmations are not stored in this schema.</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Recently Created Subscriptions</CardTitle></CardHeader>
        <CardContent>
          {recentSubscriptions.length ? <div className="space-y-3">
            {recentSubscriptions.map((subscription) => (
              <div key={subscription.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/50 bg-muted/40 p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10"><Crown size={18} className="text-primary" aria-hidden="true" /></span>
                  <div className="min-w-0"><p className="truncate font-medium text-foreground">{subscription.customer}</p><p className="truncate text-xs text-muted-foreground">{subscription.user.email}</p></div>
                </div>
                <div className="flex items-center gap-3"><span className="text-sm font-medium text-foreground">{subscription.plan}</span><Badge variant="secondary">{subscription.status}</Badge><span className="whitespace-nowrap text-xs text-muted-foreground">{new Date(subscription.createdAt).toLocaleDateString()}</span></div>
              </div>
            ))}
          </div> : <p className="py-8 text-center text-sm text-muted-foreground">{isLoading ? 'Loading subscriptions…' : 'No subscription records found.'}</p>}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        <MetricCard title="Customer lifetime value" value="—" subtitle="Requires historical payment data" icon={TrendingUp} color="#10B981" />
        <MetricCard title="Churn / retention" value="—" subtitle="Requires subscription history and cancellations" icon={Activity} color="#F59E0B" />
        <MetricCard title="Paying customers" value={(metrics?.activeSubscribers ?? 0).toLocaleString()} subtitle="Active subscription records" icon={Users} color="#8B5CF6" />
      </div>
    </div>
  );
}
