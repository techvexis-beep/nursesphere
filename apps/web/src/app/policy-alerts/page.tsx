'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Clock,
  Shield,
  Bell,
  ChevronRight,
  X,
  Check,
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

const SEVERITY_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  URGENT: { bg: 'bg-red-500/20', text: 'text-red-400', border: 'border-red-500/30' },
  HIGH: { bg: 'bg-orange-500/20', text: 'text-orange-400', border: 'border-orange-500/30' },
  MEDIUM: { bg: 'bg-amber-500/20', text: 'text-amber-400', border: 'border-amber-500/30' },
  LOW: { bg: 'bg-blue-500/20', text: 'text-blue-400', border: 'border-blue-500/30' },
};

const CHANGE_TYPE_LABELS: Record<string, string> = {
  EXAM_FORMAT: 'Exam Format Change',
  REVALIDATION: 'Revalidation Update',
  LICENSING: 'Licensing Policy',
  PORTAL: 'Portal Migration',
  FEES: 'Fee Structure Update',
  DOCUMENTS: 'Document Requirements',
};

export default function PolicyAlertsPage() {
  const [alerts, setAlerts] = useState<PolicyAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterSeverity, setFilterSeverity] = useState('all');
  const [filterUnread, setFilterUnread] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    fetchAlerts();
  }, []);

  async function fetchAlerts() {
    try {
      const params = new URLSearchParams();
      if (filterSeverity !== 'all') params.set('severity', filterSeverity);
      if (filterUnread) params.set('isRead', 'false');

      const res = await fetch(`/api/regulators/policy-alerts?${params}`);
      const data = await res.json();
      setAlerts(data.alerts || []);
      setUnreadCount(data.unreadCount || 0);
    } catch (error) {
      console.error('Failed to fetch alerts:', error);
    } finally {
      setLoading(false);
    }
  }

  const markAsRead = async (alertId: string) => {
    try {
      const res = await fetch('/api/regulators/policy-alerts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ alertId, isRead: true }),
      });
      if (res.ok) {
        setAlerts(alerts.map((a) =>
          a.id === alertId ? { ...a, isRead: true } : a
        ));
        setUnreadCount(Math.max(0, unreadCount - 1));
      }
    } catch (error) {
      console.error('Failed to mark alert as read:', error);
    }
  };

  const severityOptions = ['all', 'URGENT', 'HIGH', 'MEDIUM', 'LOW'];
  const filteredAlerts = alerts.filter((a) => {
    if (filterSeverity !== 'all' && a.severity !== filterSeverity) return false;
    if (filterUnread && a.isRead) return false;
    return true;
  });

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border/50 backdrop-blur-xl py-6 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold text-foreground">
                Policy Change Alerts
              </h1>
              <p className="text-muted-foreground mt-1">
                Stay informed about regulatory changes affecting your nursing license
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
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Filter Bar */}
        <div className="flex flex-wrap gap-3 mb-6">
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
            onClick={() => setFilterUnread(!filterUnread)}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm transition-colors ${
              filterUnread ? 'border-primary/50 text-primary bg-primary/5' : 'border-border text-muted-foreground hover:bg-muted'
            }`}
          >
            {filterUnread ? <X className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
            <span>Unread Only</span>
          </Button>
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
                You&rsquo;re up to date on all regulatory changes.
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
                      <span className="text-xs text-muted-foreground">·</span>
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

        {/* Empty State for filtered */}
        {!loading && filteredAlerts.length === 0 && alerts.length > 0 && (
          <div className="mt-8 py-8 text-center">
            <p className="text-muted-foreground">
              No alerts match your current filters.
            </p>
            <Button
              onClick={() => {
                setFilterSeverity('all');
                setFilterUnread(false);
              }}
              variant="outline"
            >
              Reset Filters
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}