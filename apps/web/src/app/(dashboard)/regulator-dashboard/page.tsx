'use client';

import Link from 'next/link';
import { useState } from 'react';
import useSWR from 'swr';
import { AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useUser } from '@/context/UserContext';
import { regulatorApi } from '@/lib/regulator-api';
import type { RegulatorSummary } from '@/lib/regulator-api';
import { RegulatorDashboardView } from '@/components/regulator/RegulatorDashboardView';

export default function RegulatorDashboardPage() {
  const { token, user, isLoading: authLoading } = useUser();
  const { data: organizations, error: organizationError, isLoading: organizationsLoading } = useSWR<RegulatorSummary[], Error>(
    token ? ['regulator-organizations', token] : null,
    ([, authToken]: [string, string]) => regulatorApi.getMine(authToken),
  );
  const [selectedId, setSelectedId] = useState('');
  const activeId = organizations?.some((organization) => organization.id === selectedId)
    ? selectedId
    : organizations?.[0]?.id ?? '';
  const { data: dashboard, error: dashboardError, isLoading: dashboardLoading, isValidating, mutate } = useSWR(
    token && activeId ? ['regulator-dashboard', token, activeId] : null,
    ([, authToken, regulatorId]: [string, string, string]) => regulatorApi.getDashboard(authToken, regulatorId),
  );

  if (authLoading || organizationsLoading) {
    return <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-muted-foreground"><Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />Loading regulator workspace</div>;
  }

  if (!user || !token) {
    return (
      <section className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center px-6 text-center">
        <ShieldCheck aria-hidden="true" className="mb-4 h-10 w-10 text-primary" />
        <h1 className="text-2xl font-semibold">Sign in to your regulator workspace</h1>
        <p className="mt-2 text-sm text-muted-foreground">Use your regulator account to view organization analytics and respond to nursing questions.</p>
        <Link className="mt-6 inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="/login?next=%2Fregulator-dashboard">Sign in</Link>
      </section>
    );
  }

  if (organizationError) {
    return <LoadError title="Could not load regulator access" detail={organizationError.message} onRetry={() => window.location.reload()} />;
  }

  if (!organizations?.length) {
    return (
      <section className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center px-6 text-center">
        <ShieldCheck aria-hidden="true" className="mb-4 h-10 w-10 text-muted-foreground" />
        <h1 className="text-2xl font-semibold">No regulator workspace linked</h1>
        <p className="mt-2 text-sm text-muted-foreground">Your account does not have access to a regulator organization. Ask an organization owner to invite you, or contact NurseSphere support.</p>
      </section>
    );
  }

  if (dashboardError) {
    return <LoadError title="Could not load dashboard data" detail={dashboardError.message} onRetry={() => void mutate()} />;
  }

  if (dashboardLoading || !dashboard) {
    return <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-muted-foreground"><Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />Loading live organization data</div>;
  }

  return (
    <RegulatorDashboardView
      dashboard={dashboard}
      organizations={organizations}
      selectedId={activeId}
      onSelect={setSelectedId}
      isRefreshing={isValidating}
      onRefresh={() => void mutate()}
    />
  );
}

function LoadError({ title, detail, onRetry }: { title: string; detail: string; onRetry: () => void }) {
  return (
    <section role="alert" className="mx-auto flex min-h-[45vh] max-w-xl flex-col items-center justify-center px-6 text-center">
      <AlertCircle aria-hidden="true" className="mb-4 h-9 w-9 text-destructive" />
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
      <Button variant="outline" onClick={onRetry} className="mt-5 min-h-11">Try again</Button>
    </section>
  );
}
