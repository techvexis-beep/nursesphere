'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, ChevronRight, Shield, GraduationCap, Plane, Building2, Scale, CheckCircle, AlertTriangle, Mail } from 'lucide-react';
import NurseSphereLogo from '@/components/NurseSphereLogo';
import { Button } from '@/components/ui';
import { Input } from '@/components/ui';
import { normalizeUser } from '@/context/UserContext';

const roles = [
  { value: 'NURSE_STUDENT', label: 'Nursing Student', icon: GraduationCap, description: 'Currently enrolled in a nursing program', color: 'bg-blue-50' },
  { value: 'LICENSED_NURSE', label: 'Licensed Nurse', icon: Shield, description: 'Currently licensed to practice nursing', color: 'bg-emerald-50' },
  { value: 'MIGRATING_NURSE', label: 'Migrating Nurse', icon: Plane, description: 'Planning to work abroad as a nurse', color: 'bg-indigo-50' },
  { value: 'REGULATORY_BODY', label: 'Regulatory Body', icon: Building2, description: 'Nursing board or regulatory organization', color: 'bg-violet-50' },
  { value: 'NURSE_ADVOCATE', label: 'Nurse Advocate', icon: Scale, description: 'Advocate for nursing rights and welfare', color: 'bg-rose-50' },
];

export default function RegisterPage() {
  const [step, setStep] = useState(1);
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: '',
    agreeTerms: false,
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    if (!formData.role) {
      setError('Please select a role');
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email,
          password: formData.password,
          firstName: formData.firstName,
          lastName: formData.lastName,
          role: formData.role,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.message || 'Registration failed. Please try again.');
        setLoading(false);
        return;
      }

      localStorage.setItem('token', data.token);
      // See login/page.tsx: auth responses omit client-only flags, so restore
      // the per-user onboarding state before the dashboard reads this record.
      localStorage.setItem('user', JSON.stringify(normalizeUser(data.user) ?? data.user));
      router.push('/verify-email?email=' + encodeURIComponent(formData.email));
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const canProceedStep1 =
    formData.firstName &&
    formData.lastName &&
    formData.email &&
    formData.password &&
    formData.confirmPassword &&
    formData.agreeTerms;

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const isValidEmail = emailRegex.test(formData.email);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-slate-100 to-slate-200 dark:from-slate-950 dark:via-slate-900 dark:to-indigo-950 flex">
      {/* Left Side - Form */}
      <div className="flex-1 flex items-center justify-center p-8 lg:p-0">
        <div className="w-full max-w-lg">
          <div className="bg-white/80 dark:bg-slate-900/85 backdrop-blur-md rounded-3xl shadow-2xl border border-white/50 dark:border-slate-700/60 p-8 sm:p-12">
            <div className="text-center mb-8">
              <Link href="/" className="flex items-center gap-2 justify-center mb-6">
                <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-md shadow-primary/30">
                  <NurseSphereLogo size={32} animated={false} />
                </div>
                <span className="font-bold text-foreground text-xl">NurseSphere</span>
              </Link>

              <h1 className="text-3xl font-bold text-foreground mb-2">Create your account</h1>
              <p className="text-muted-foreground">Join thousands of nurses worldwide</p>
            </div>

            {error && (
              <div className="mb-6 p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Progress Steps */}
            <div className="flex items-center justify-between mb-8">
              {[1, 2, 3].map((s) => (
                <div key={s} className="flex flex-col items-center gap-2 relative z-10">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold transition-all ${
                    step >= s
                      ? 'bg-primary text-white shadow-lg shadow-primary/30'
                      : 'bg-slate-200 text-slate-400'
                  }`}>
                    {step > s ? <CheckCircle className="w-5 h-5" /> : s}
                  </div>
                  <span className={`text-xs font-medium ${step >= s ? 'text-primary' : 'text-slate-400'}`}>
                    {s === 1 ? 'Account' : s === 2 ? 'Role' : 'Verify'}
                  </span>
                  {s < 3 && (
                    <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-px h-3 bg-slate-300 z-0" />
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={handleSubmit}>
              {/* Step 1: Account Info */}
              {step === 1 && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">First Name</label>
                      <Input
                        value={formData.firstName}
                        onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                        placeholder="First name"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-foreground mb-2">Last Name</label>
                      <Input
                        value={formData.lastName}
                        onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                        placeholder="Last name"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">Email Address</label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4" />
                      <Input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        placeholder="name@hospital.com"
                        required
                        className="pl-10"
                      />
                    </div>
                    {!isValidEmail && formData.email && (
                      <p className="text-xs text-destructive mt-1">Please enter a valid email address</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">Password</label>
                    <div className="relative">
                      <Input
                        type={showPassword ? 'text' : 'password'}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        placeholder="Create a strong password"
                        required
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">Must be at least 8 characters</p>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-foreground mb-2">Confirm Password</label>
                    <div className="relative">
                      <Input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={formData.confirmPassword}
                        onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                        placeholder="Confirm your password"
                        required
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      id="terms"
                      checked={formData.agreeTerms}
                      onChange={(e) => setFormData({ ...formData, agreeTerms: e.target.checked })}
                      className="mt-1 h-4 w-4 rounded border-primary text-primary focus:ring-primary"
                    />
                    <label htmlFor="terms" className="text-sm text-muted-foreground leading-relaxed">
                      I agree to the{' '}
                      <Link href="#" className="text-primary font-medium hover:text-primary/80">
                        Terms of Service
                      </Link>{' '}
                      and{' '}
                      <Link href="#" className="text-primary font-medium hover:text-primary/80">
                        Privacy Policy
                      </Link>
                    </label>
                  </div>

                  <Button
                    type="button"
                    onClick={() => canProceedStep1 && isValidEmail && setStep(2)}
                    disabled={!canProceedStep1 || !isValidEmail}
                    className="w-full"
                  >
                    Continue to Role Selection
                    <ChevronRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              )}

              {/* Step 2: Role Selection */}
              {step === 2 && (
                <div className="space-y-5">
                  <p className="text-muted-foreground">Select your role to personalize your experience</p>

                  <div className="space-y-3">
                    {roles.map((role) => {
                      const Icon = role.icon;
                      const isSelected = formData.role === role.value;
                      return (
                        <button
                          key={role.value}
                          type="button"
                          onClick={() => setFormData({ ...formData, role: role.value })}
                          className={`w-full p-4 rounded-xl border text-left transition-all flex items-center gap-4 ${
                            isSelected
                              ? 'border-primary bg-primary/5 shadow-sm shadow-primary/10'
                              : 'border-slate-200 hover:border-primary/30 hover:bg-primary/5'
                          }`}
                        >
                          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${isSelected ? 'bg-primary text-white' : 'bg-slate-100 text-slate-500'}`}>
                            <Icon className="w-6 h-6" />
                          </div>
                          <div className="flex-1">
                            <div className="font-medium text-foreground">{role.label}</div>
                            <div className="text-sm text-muted-foreground">{role.description}</div>
                          </div>
                          {isSelected && <CheckCircle className="w-5 h-5 text-primary" />}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex gap-3">
                    <Button type="button" variant="outline" onClick={() => setStep(1)} className="flex-1">
                      Back
                    </Button>
                    <Button
                      type="button"
                      onClick={() => formData.role && setStep(3)}
                      disabled={!formData.role}
                      className="flex-1"
                    >
                      Continue
                      <ChevronRight className="w-4 h-4 ml-2" />
                    </Button>
                  </div>
                </div>
              )}

              {/* Step 3: Submit */}
              {step === 3 && (
                <div className="space-y-6">
                  <div className="p-6 rounded-2xl bg-blue-50 border border-blue-100 text-blue-900 flex items-start gap-4">
                    <Shield className="w-6 h-6 flex-shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-semibold mb-1">Account Verification</h3>
                      <p className="text-sm text-blue-800">
                        Your account will be created and a verification code will be sent to your email. Please check your inbox to activate your account.
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <Button type="button" variant="outline" onClick={() => setStep(2)} className="flex-1">
                      Back
                    </Button>
                    <Button type="submit" disabled={loading} className="flex-1">
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                          Creating account...
                        </>
                      ) : (
                        <>
                          Create Account
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </form>

            <p className="mt-8 text-center text-sm text-muted-foreground">
              Already have an account?{' '}
              <Link href="/login" className="text-primary font-semibold hover:text-primary/80 transition-colors">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* Right Side - Features */}
      <div className="hidden lg:flex flex-1 bg-slate-900 items-center justify-center p-12">
        <div className="max-w-md space-y-8">
          <NurseSphereLogo size={120} animated={true} className="mx-auto" />

          <div className="space-y-6">
            {[
              { icon: GraduationCap, title: 'CBT Exam Platform', desc: 'Practice with AI-adaptive tests for NCLEX and other nursing exams', color: 'text-blue-400' },
              { icon: Plane, title: 'Migration Tracker', desc: 'Track your NCLEX, IELTS, visa, and credentialing progress', color: 'text-indigo-400' },
              { icon: Shield, title: 'Verified Credentials', desc: 'Securely store and verify your nursing license and certifications', color: 'text-emerald-400' },
            ].map((feature) => (
              <div key={feature.title} className="flex items-start gap-4">
                <div className={`w-12 h-12 rounded-xl ${feature.color}/20 flex items-center justify-center flex-shrink-0`}>
                  <feature.icon className="w-6 h-6" />
                </div>
                <div>
                  <div className="font-medium text-slate-100">{feature.title}</div>
                  <div className="text-sm text-slate-400">{feature.desc}</div>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-8 border-t border-slate-800 flex items-center justify-center gap-6 text-slate-500 text-xs">
            <span>🔒 Secure</span>
            <span>✅ Verified</span>
            <span>🌍 Global</span>
          </div>
        </div>
      </div>
    </div>
  );
}
