'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Mail, Loader2, ArrowRight, AlertTriangle } from 'lucide-react';
import NurseSphereLogo from '@/components/NurseSphereLogo';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!email) {
      setError('Please enter your email address');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError('Please enter a valid email address');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.message || 'Failed to send reset email');
        setLoading(false);
        return;
      }

      setSent(true);
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-slate-100 to-slate-200 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950 flex">
      <div className="flex-1 flex items-center justify-center p-8 lg:p-0">
        <div className="w-full max-w-md">
          <div className="bg-white/80 dark:bg-slate-900/85 backdrop-blur-md rounded-3xl shadow-2xl border border-white/50 dark:border-slate-700/60 p-8 sm:p-12">
            <div className="text-center mb-8">
              <Link href="/" className="flex items-center gap-2 justify-center mb-6">
                <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-md shadow-primary/30">
                  <NurseSphereLogo size={32} animated={false} />
                </div>
                <span className="font-bold text-foreground text-xl">NurseSphere</span>
              </Link>

              {!sent ? (
                <>
                  <h1 className="text-3xl font-bold text-foreground mb-2">Forgot Password</h1>
                  <p className="text-muted-foreground">
                    Enter your email and we&apos;ll send you a link to reset your password.
                  </p>

                  {error && (
                    <div className="mb-6 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-start gap-3">
                      <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                      <span>{error}</span>
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="space-y-5">
                    <div>
                      <label htmlFor="email" className="block text-sm font-medium text-foreground mb-2">
                        Email Address
                      </label>
                      <div className="relative">
                        <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                        <Input
                          id="email"
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="name@hospital.com"
                          required
                          className="pl-10"
                        />
                      </div>
                    </div>

                    <Button type="submit" className="w-full" disabled={loading}>
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                          Sending...
                        </>
                      ) : (
                        <>
                          Send Reset Link
                          <ArrowRight className="w-4 h-4 ml-2" />
                        </>
                      )}
                    </Button>
                  </form>

                  <p className="mt-10 text-center text-sm text-muted-foreground">
                    Remember your password?{' '}
                    <Link href="/login" className="text-primary font-semibold hover:text-primary/80 transition-colors">
                      Sign in
                    </Link>
                  </p>
                </>
              ) : (
                <>
                  <div className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-6">
                    <Mail className="w-8 h-8 text-emerald-500 mx-auto" />
                  </div>

                  <h2 className="text-2xl font-bold text-foreground mb-2">Check your email</h2>
                  <p className="text-muted-foreground mb-8">
                    We&apos;ve sent a password reset link to{' '}
                    <span className="font-medium text-foreground">{email}</span>.
                  </p>

                  <Button
                    onClick={() => {
                      setSent(false);
                      setEmail('');
                    }}
                    className="w-full"
                  >
                    Send another code
                  </Button>

                  <p className="mt-8 text-center text-sm text-muted-foreground">
                    <Link href="/login" className="text-primary font-semibold hover:text-primary/80 transition-colors">
                      Back to sign in
                    </Link>
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
