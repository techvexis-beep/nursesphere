'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Clock,
  Shield,
  Bell,
  Check,
  X,
  TrendingUp,
  User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

interface PolicyAlert {
  id: string;
  title: string;
  content: string;
  regulator: string;
  country: string;
  changeType: string;
  effectiveDate: string;
  severity: string;
  createdAt: string;
  isRead: boolean;
}

interface PolicyAlertsDashboardState {
  alerts: PolicyAlert[];
  loading: boolean;
  filterSeverity: string;
  filterUnread: boolean;
  unreadCount: number;
  followedRegulators: string[];
}

const SEVERITY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  URGENT: { bg: 'bg-red-500/20', text: 'text-red-400', border: 'border-red-500/30' },
  HIGH: { bg: 'bg-orange-500/20', text: 'text-orange-400', border: 'border-orange-500/30' },
  MEDIUM: { bg: 'bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/30' },
  LOW: { bg: 'bg-blue-500/20', text: 'text-blue-500', border: 'border-blue-500/30' },
};

const CHANGE_TYPE_LABELS: Record<string, string> = {
  EXAM_FORMAT: 'Exam Format Change',
  REVALIDATION: 'Revalidation Update',
  LICENSING: 'Licensing Policy',
  PORTAL: 'Portal Migration',
  FEES: 'Fee Structure Update',
  DOCUMENTS: 'Document Requirements',
};

const MOCK_REGULATORS = ['NCSBN', 'NMC', 'AHPRA', 'MOHAP', 'CPSM', 'SNB', 'KNC', 'SANC'];

export default function PolicyAlertsDashboardPage() {
  const [alerts, setAlerts] = useState<PolicyAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSeverity, setFilterSeverity] = useState('all');
  const [filterUnread, setFilterUnread] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [followedRegulators, setFollowedRegulators] = useState<string[]>(MOCK_REGULATORS);

  useEffect(() => {
    fetchAlerts();
  }, [followedRegulators, filterSeverity, filterUnread]);

  async function fetchAlerts() {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (filterSeverity !== 'all') params.set('severity', filterSeverity);
      if (filterUnread) params.set('isRead', 'false');
      if (followedRegulators.length > 0) {
        followedRegulators.forEach((reg) => params.append('regulator', reg));
      }

      const res = await fetch(`/api/regulators/policy-alerts?${params}`);
      const data = await res.json();
      setAlerts(data.alerts || []);
      setUnreadCount(data.unreadCount || 0);
    } catch (error) {
      console.error('Failed to fetch alerts:', error);
      // Fallback to mock data
      setAlerts(MOCK_ALERTS);
      setUnreadCount(MOCK_ALERTS.filter((a) => !a.isRead).length);
    } finally {
      setLoading(false);
    }
  }

  async function markAsRead(alertId: string) {
    try {
      setAlerts(alerts.map((a) =>
        a.id === alertId ? { ...a, isRead: true } : a
      ));
      setUnreadCount(Math.max(0, unreadCount - 1));
    } catch (error) {
      console.error('Failed to mark alert as read:', error);
    }
  }

  const severityOptions = ['all', 'URGENT', 'HIGH', 'MEDIUM', 'LOW'];
  const filteredAlerts = alerts.filter((a) => {
    if (filterSeverity !== 'all' && a.severity !== filterSeverity) return false;
    if (filterUnread && a.isRead) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 backdrop-blur-xl py-6 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                Policy Change Alerts Dashboard
              </h1>
              <p className="text-muted-foreground mt-1">
                Stay ahead of regulatory changes affecting your nursing license
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant={unreadCount > 0 ? 'destructive' : 'secondary'}
                className="flex items-center gap-1 px-3 py-1.5"
              >
                <Bell className="w-3 h-3" />
                {unreadCount} Unread
              </Badge>
              <Button
                onClick={() => setFilterUnread(!filterUnread)}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
                  filterUnread ? 'border-primary/50 text-primary bg-primary/5' : 'border-border text-muted-foreground hover:bg-muted'
                }`}
              >
                {filterUnread ? <X className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                <span>Unread Only</span>
              </Button>
              <Button
                onClick={() => setFilterSeverity('all')}
                variant="outline"
                size="sm"
              >
                Clear Filters
              </Button>
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Regulator Follow Section */}
        <Card className="p-6 mb-8">
          <h2 className="text-lg font-bold text-foreground mb-4">
            Follow Regulators
          </h2>
          <p className="text-sm text-muted-foreground mb-4">
            Select which regulatory bodies you want to follow for targeted alerts:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {MOCK_REGULATORS.map((regulator) => (
              <label key={regulator} className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border text-sm transition-colors ${
                followedRegulators.includes(regulator)
                  ? 'bg-primary/10 border-primary/30 text-primary'
                  : 'bg-muted/30 border-border text-muted-foreground'
              }">
                <Input
                  type="checkbox"
                  checked={followedRegulators.includes(regulator)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setFollowedRegulators([...followedRegulators, regulator]);
                    } else {
                      setFollowedRegulators(followedRegulators.filter((r) => r !== regulator));
                    }
                  }}
                  className="w-4 h-4 rounded border-primary focus:ring-primary"
                />
                <span className="font-medium text-foreground">{regulator}</span>
              </label>
            ))}
          </div>
        </Card>

        {/* Alerts Filters */}
        <div className="mb-6">
          <div className="flex flex-wrap gap-3 mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-muted-foreground" />
              <select
                value={filterSeverity}
                onChange={(e) => setFilterSeverity(e.target.value)}
                className="bg-card border border-border rounded-lg px-3 py-2 text-sm focus:border-primary/50 outline-none"
              >
                {severityOptions.map((s) => (
                  <option key={s} value={s}>
                    {s === 'all' ? 'All Severities' : s}
                  </option>
                ))}
              </select>
            </div>
            <Button
              onClick={() => {
                setFilterSeverity('all');
                setFilterUnread(false);
              }}
              variant="outline"
              size="sm"
            >
              Clear Filters
            </Button>
          </div>

          {/* Unread Count */}
          {unreadCount > 0 && (
            <div className="mt-3 p-3 bg-primary/5 rounded-lg">
              <AlertTriangle className="w-4 h-4 text-primary" />
              <span className="font-medium text-primary">
                {unreadCount} unread {unreadCount === 1 ? 'alert' : 'alerts'}
              </span>
            </div>
          )}
        </div>

        {/* Alerts List */}
        <div className="grid gap-4">
          {loading ? (
            <div className="col-span-3 py-8 text-center">
              <div className="animate-pulse rounded-full bg-muted h-8 w-32 mx-auto" />
              <p className="text-muted-foreground mt-2">Loading alerts...</p>
            </div>
          ) : filteredAlerts.length === 0 ? (
            <div className="col-span-3 py-8 text-center">
              <Shield className="w-12 h-12 text-muted-foreground/30 mx-auto mb-4" />
              <h3 className="text-lg font-bold text-foreground">No policy alerts</h3>
              <p className="text-muted-foreground">
                You're up to date on all regulatory changes for your followed regulators.
              </p>
            </div>
          ) : (
            <AnimatePresence>
              {filteredAlerts.map((alert) => (
                <motion.div
                  key={alert.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="group cursor-pointer"
                >
                  <Card
                    className={`p-4 hover:border-primary/50 transition-colors ${
                      !alert.isRead ? 'border-primary/50 bg-primary/5' : ''
                    }`}
                    onClick={() => markAsRead(alert.id)}
                  >
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-1 rounded-md text-xs font-medium ${SEVERITY_COLORS[alert.severity].bg} ${SEVERITY_COLORS[alert.severity].text}`}>
                          {alert.severity}
                        </span>
                        <Badge variant="secondary" className="text-xs">
                          {CHANGE_TYPE_LABELS[alert.changeType] || alert.changeType}
                        </Badge>
                        {!alert.isRead && (
                          <span className="w-2 h-2 rounded-full bg-red-500" />
                        )}
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {new Date(alert.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mb-3">
                      <span className="text-xs text-muted-foreground">
                        {alert.regulator}
                      </span>
                      <span className="text-xs text-muted-foreground">·</span>
                      <span className="text-xs text-muted-foreground">
                        {alert.country}
                      </span>
                      <span className="text-xs font-medium text-primary">
                        Effective: {new Date(alert.effectiveDate).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="font-semibold text-foreground text-lg mb-2 group-hover:text-primary transition-colors">
                      {alert.title}
                    </h3>
                    <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                      {alert.content}
                    </p>
                    <div className="flex items-center justify-between pt-3 border-t border-border/50">
                      <span className="text-xs text-muted-foreground">
                        {alert.isRead ? 'Read' : 'Unread'}
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          markAsRead(alert.id);
                        }}
                      >
                        {alert.isRead ? 'Mark Unread' : 'Mark Read'}
                        {alert.isRead ? <X className="w-3 h-3 ml-1" /> : <Check className="w-3 h-3 ml-1" />}
                      </Button>
                    </div>
                  </Card>
                </motion.div>
              ))}
            </AnimatePresence>
          )}
        </div>

        {/* Summary Stats */}
        {!loading && filteredAlerts.length > 0 && alerts.length > 0 && (
          <div className="mt-8 pt-8 border-t border-border/50">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <div className="text-2xl font-bold text-primary">{filteredAlerts.length}</div>
                <div className="text-xs text-muted-foreground">Total Alerts</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-green-500">
                  {filteredAlerts.filter((a) => !a.isRead).length}
                </div>
                <div className="text-xs text-muted-foreground">Unread</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-orange-500">
                  {filteredAlerts.filter((a) => a.severity === 'URGENT').length}
                </div>
                <div className="text-xs text-muted-foreground">Urgent</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Mock data for fallback
const MOCK_ALERTS: PolicyAlert[] = [
  {
    id: '1',
    title: 'NCSBN Clinical Judgment Measurement Model Update',
    content: 'NCSBN has updated the Clinical Judgment Measurement Model (CJMM) for NGN items. New case study formats will be introduced in Q3 2026.',
    regulator: 'NCSBN',
    country: 'USA',
    changeType: 'EXAM_FORMAT',
    effectiveDate: '2026-07-01',
    severity: 'HIGH',
    createdAt: '2026-03-20',
    isRead: false,
  },
  {
    id: '2',
    title: 'NMC Revalidation Requirements Change',
    content: 'The NMC has updated revalidation requirements for UK nurses. Additional reflective practice hours are now required every 3 years.',
    regulator: 'NMC',
    country: 'UK',
    changeType: 'REVALIDATION',
    effectiveDate: '2026-04-01',
    severity: 'MEDIUM',
    createdAt: '2026-03-10',
    isRead: false,
  },
  {
    id: '3',
    title: 'AHPRA English Language Evidence Update',
    content: 'AHPRA now accepts additional English language test providers for initial registration. PTE Academic scores are now accepted.',
    regulator: 'AHPRA',
    country: 'Australia',
    changeType: 'LICENSING',
    effectiveDate: '2026-02-15',
    severity: 'LOW',
    createdAt: '2026-02-15',
    isRead: true,
  },
];
