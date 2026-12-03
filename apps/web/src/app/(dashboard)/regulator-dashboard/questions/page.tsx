'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { AlertCircle, Check, HelpCircle, Clock3, Loader2, MessageSquareText, Search, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useUser } from '@/context/UserContext';
import { regulatorApi } from '@/lib/regulator-api';
import type { RegulatorQuestion, RegulatorSummary } from '@/lib/regulator-api';
import { RegulatorWorkspaceNav } from '@/components/regulator/RegulatorWorkspaceNav';

const formatTime = (date: string) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(date));

type StatusFilter = 'ALL' | 'PENDING' | 'ANSWERED';

export default function RegulatorQuestionsPage() {
  const { token, user, isLoading: authLoading } = useUser();
  const [selectedId, setSelectedId] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('PENDING');
  const [search, setSearch] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');
  const [successId, setSuccessId] = useState<string | null>(null);

  const { data: organizations, error: organizationError, isLoading: organizationsLoading } = useSWR<RegulatorSummary[], Error>(
    token ? ['regulator-organizations', token] : null,
    ([, authToken]: [string, string]) => regulatorApi.getMine(authToken),
  );
  const activeId = organizations?.some((organization) => organization.id === selectedId)
    ? selectedId
    : organizations?.[0]?.id ?? '';
  const { data: questions, error: questionsError, isLoading: questionsLoading, mutate } = useSWR<RegulatorQuestion[], Error>(
    token && activeId ? ['regulator-questions', token, activeId] : null,
    ([, authToken, regulatorId]: [string, string, string]) => regulatorApi.getQuestions(authToken, regulatorId),
  );

  const visibleQuestions = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return (questions ?? []).filter((question) => {
      const matchesFilter = filter === 'ALL' || question.status === filter;
      const matchesSearch = !normalizedSearch || question.question.toLocaleLowerCase().includes(normalizedSearch) || question.answer?.toLocaleLowerCase().includes(normalizedSearch);
      return matchesFilter && matchesSearch;
    });
  }, [filter, questions, search]);

  const counts = useMemo(() => ({
    pending: questions?.filter((question) => question.status === 'PENDING').length ?? 0,
    answered: questions?.filter((question) => question.status === 'ANSWERED').length ?? 0,
  }), [questions]);

  const handleAnswer = async (question: RegulatorQuestion) => {
    const answer = (answers[question.id] ?? question.answer ?? '').trim();
    if (!token || !activeId || !answer) return;
    setSavingId(question.id);
    setActionError('');
    setSuccessId(null);
    try {
      await regulatorApi.answerQuestion(token, activeId, question.id, answer);
      setAnswers((current) => ({ ...current, [question.id]: '' }));
      setSuccessId(question.id);
      await mutate();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The answer could not be saved. Try again.');
    } finally {
      setSavingId(null);
    }
  };

  if (authLoading || organizationsLoading) {
    return <LoadingState label="Loading regulator access" />;
  }

  if (!user || !token) {
    return <AccessState title="Sign in to your regulator workspace" detail="Use an authorized regulator account to review and answer questions." />;
  }

  if (organizationError) {
    return <ErrorState message={organizationError.message} onRetry={() => window.location.reload()} />;
  }

  if (!organizations?.length) {
    return <AccessState title="No regulator workspace linked" detail="Your account does not have access to a regulator organization. Ask an organization owner to invite you." />;
  }

  if (questionsLoading && !questions) {
    return <LoadingState label="Loading regulator questions" />;
  }

  if (questionsError) {
    return <ErrorState message={questionsError.message} onRetry={() => void mutate()} />;
  }

  return (
    <main className="mx-auto w-full max-w-7xl">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-primary"><MessageSquareText aria-hidden="true" className="h-4 w-4" />Regulator workspace</div>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Questions from nurses</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">Review incoming questions and publish clear, official answers for the nurses who asked.</p>
        </div>
        {organizations.length > 1 && (
          <div className="min-w-56">
            <label htmlFor="organization-select" className="mb-1.5 block text-xs font-medium text-muted-foreground">Organization</label>
            <select id="organization-select" value={activeId} onChange={(event) => setSelectedId(event.target.value)} className="min-h-11 w-full rounded-lg border border-border bg-card px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {organizations.map((organization) => <option key={organization.id} value={organization.id}>{organization.name}</option>)}
            </select>
          </div>
        )}
      </header>

      <RegulatorWorkspaceNav />

      <section aria-label="Question summary" className="mb-6 grid grid-cols-2 gap-3 sm:gap-4">
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 sm:p-5">
          <p className="text-sm text-muted-foreground">Awaiting response</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-amber-300">{counts.pending}</p>
        </div>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 sm:p-5">
          <p className="text-sm text-muted-foreground">Answered</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums text-emerald-300">{counts.answered}</p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-card" aria-labelledby="inbox-heading">
        <div className="flex flex-col gap-4 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <h2 id="inbox-heading" className="font-semibold">Question inbox</h2>
            <p className="mt-1 text-sm text-muted-foreground">{visibleQuestions.length} {visibleQuestions.length === 1 ? 'question' : 'questions'}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative block min-w-56">
              <span className="sr-only">Search questions</span>
              <Search aria-hidden="true" className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search questions" className="min-h-11 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
            </label>
            <div className="flex rounded-lg border border-border bg-background p-1" role="group" aria-label="Filter questions">
              {(['PENDING', 'ANSWERED', 'ALL'] as const).map((item) => (
                <button key={item} type="button" onClick={() => setFilter(item)} aria-pressed={filter === item} className={`min-h-9 rounded-md px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${filter === item ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                  {item === 'ALL' ? 'All' : item === 'PENDING' ? 'Pending' : 'Answered'}
                </button>
              ))}
            </div>
          </div>
        </div>

        {actionError && <div role="alert" className="mx-4 mt-4 flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive sm:mx-5"><AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{actionError}</div>}

        {visibleQuestions.length ? (
          <ul className="divide-y divide-border">
            {visibleQuestions.map((question) => {
              const answered = question.status === 'ANSWERED';
              const answerValue = answers[question.id] ?? question.answer ?? '';
              return (
                <li key={question.id} className="p-4 sm:p-6">
                  <article className="mx-auto max-w-4xl">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Badge variant={answered ? 'success' : 'warning'}>{answered ? 'Answered' : 'Needs response'}</Badge>
                        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><Clock3 aria-hidden="true" className="h-3.5 w-3.5" /><time dateTime={question.createdAt}>{formatTime(question.createdAt)}</time></span>
                      </div>
                    </div>
                    <h3 className="text-base font-medium leading-7">{question.question}</h3>
                    {answered && question.answer ? (
                      <div className="mt-4 rounded-lg border border-emerald-500/15 bg-emerald-500/5 p-4">
                        <div className="mb-2 flex items-center gap-2 text-xs font-medium text-emerald-300"><Check aria-hidden="true" className="h-4 w-4" />Official response <time dateTime={question.answeredAt ?? undefined} className="font-normal text-muted-foreground">{question.answeredAt ? formatTime(question.answeredAt) : ''}</time></div>
                        <p className="whitespace-pre-wrap text-sm leading-6 text-foreground">{question.answer}</p>
                      </div>
                    ) : (
                      <div className="mt-4">
                        <label htmlFor={`answer-${question.id}`} className="mb-2 block text-sm font-medium">Your official answer</label>
                        <textarea
                          id={`answer-${question.id}`}
                          value={answerValue}
                          onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))}
                          placeholder="Write a clear, accurate response. Include a link to the relevant policy or licensing page when helpful."
                          maxLength={5000}
                          rows={4}
                          className="w-full resize-y rounded-lg border border-border bg-background p-3 text-sm leading-6 placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        />
                        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <p className="text-xs text-muted-foreground">Responses are published to the nurse who submitted this question.</p>
                          <Button className="min-h-11" onClick={() => void handleAnswer(question)} disabled={!answerValue.trim() || savingId === question.id}>
                            {savingId === question.id ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Check aria-hidden="true" className="h-4 w-4" />}
                            {savingId === question.id ? 'Publishing…' : 'Publish answer'}
                          </Button>
                        </div>
                      </div>
                    )}
                    {successId === question.id && <p role="status" className="mt-3 text-sm text-emerald-300">Answer published successfully.</p>}
                  </article>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="flex min-h-64 flex-col items-center justify-center px-6 py-12 text-center">
            <HelpCircle aria-hidden="true" className="mb-3 h-7 w-7 text-muted-foreground" />
            <h3 className="font-medium">{search ? 'No matching questions' : filter === 'PENDING' ? 'No unanswered questions' : 'No questions to show'}</h3>
            <p className="mt-1 max-w-md text-sm text-muted-foreground">{search ? 'Try a different search phrase.' : filter === 'PENDING' ? 'You’re up to date. New questions from nurses will appear here.' : 'Questions submitted to this regulator will appear here.'}</p>
          </div>
        )}
      </section>
    </main>
  );
}

function LoadingState({ label }: { label: string }) {
  return <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-muted-foreground"><Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />{label}</div>;
}

function AccessState({ title, detail }: { title: string; detail: string }) {
  return <section className="mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center px-6 text-center"><ShieldCheck aria-hidden="true" className="mb-4 h-10 w-10 text-primary" /><h1 className="text-2xl font-semibold">{title}</h1><p className="mt-2 text-sm text-muted-foreground">{detail}</p><Link href="/login?next=%2Fregulator-dashboard%2Fquestions" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Sign in</Link></section>;
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <section role="alert" className="mx-auto flex min-h-[45vh] max-w-xl flex-col items-center justify-center px-6 text-center"><AlertCircle aria-hidden="true" className="mb-4 h-9 w-9 text-destructive" /><h1 className="text-xl font-semibold">Could not load the question inbox</h1><p className="mt-2 text-sm text-muted-foreground">{message}</p><Button variant="outline" className="mt-5 min-h-11" onClick={onRetry}>Try again</Button></section>;
}
