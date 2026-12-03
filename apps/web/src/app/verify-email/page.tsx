'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Mail, CheckCircle, Loader2, ArrowRight, AlertTriangle } from 'lucide-react';
import NurseSphereLogo from '@/components/NurseSphereLogo';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui';

export const dynamic = 'force-dynamic';

export default function VerifyEmailPage() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<'enter' | 'success'>('enter');
  const router = useRouter();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const emailParam = params.get('email');
    if (emailParam) {
      setEmail(emailParam);
    }
  }, []);

  const handleResend = async () => {
    if (!email) return;
    setLoading(true);
    try {
      const res = await fetch('/api/auth/send-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name: email.split('@')[0] }),
      });
      if (!res.ok) {
        setError('Failed to resend verification code');
      } else {
        setError('');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || 'Verification failed');
        setLoading(false);
        return;
      }

      setStep('success');
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'success') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-emerald-50 via-emerald-100 to-emerald-200 flex items-center justify-center p-8">
        <div className="w-full max-w-md text-center">
          <Link href="/" className="flex items-center gap-2 justify-center mb-8">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/30">
              <NurseSphereLogo size={32} animated={false} />
            </div>
            <span className="font-bold text-emerald-900 text-xl">NurseSphere</span>
          </Link>

          <div className="w-20 h-20 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-6">
            <CheckCircle className="w-10 h-10 text-emerald-600 mx-auto" />
          </div>

          <h2 className="text-3xl font-bold text-emerald-900 mb-2">Email Verified!</h2>
          <p className="text-emerald-800/80 mb-8">
            Your email has been successfully verified. You now have full access to NurseSphere.
          </p>

          <Button
            onClick={() => router.push('/dashboard')}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-500/30"
          >
            Go to Dashboard
            <ArrowRight className="w-4 h-4 ml-2" />
          </Button>

          <p className="mt-8 text-sm text-emerald-800/70">
            <Link href="/login" className="font-medium hover:underline">
              Already have an account? Sign in
            </Link>
          </p>
        </div>
      </div>
    );
  }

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

              <h1 className="text-3xl font-bold text-foreground mb-2">Verify Email</h1>
              <p className="text-muted-foreground">
                Enter the 6-digit code sent to{' '}
                <span className="font-medium text-foreground">{email}</span>
              </p>

              {error && (
                <div className="mb-6 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-start gap-3">
                  <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleVerify} className="space-y-5">
                <div>
                  <label htmlFor="code" className="block text-sm font-medium text-foreground mb-2">
                    Verification Code
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                    <Input
                      id="code"
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="123456"
                      maxLength={6}
                      required
                      className="pl-10 text-center letter-spacing-widest font-mono"
                      inputMode="numeric"
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      Verifying...
                    </>
                  ) : (
                    <>
                      Verify Code
                      <ArrowRight className="w-4 h-4 ml-2" />
                    </>
                  )}
                </Button>

                <div className="mt-6 flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={handleResend}
                    disabled={loading}
                    className="flex-1"
                  >
                    Resend code
                  </Button>
                </div>

                <p className="mt-4 text-center text-sm text-muted-foreground">
                  Didn&apos;t receive a code?{' '}
                  <span
                    onClick={handleResend}
                    className="text-primary font-medium hover:text-primary/80 transition-colors cursor-pointer"
                  >
                    Resend code
                  </span>
                </p>

                <p className="mt-6 text-center text-sm text-muted-foreground">
                  <Link href="/login" className="text-primary font-semibold hover:text-primary/80 transition-colors">
                    Back to sign in
                  </Link>
                </p>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
