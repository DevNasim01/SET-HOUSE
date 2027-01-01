'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useClerk, useSignIn, useSignUp, useUser } from '@clerk/nextjs';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { OAuthStrategy } from '@clerk/shared/types';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useApp } from '@/components/app-provider';
import { CLERK_APPLICATION_ID } from '@/lib/clerk-config';

export type AuthTab = 'signin' | 'signup';

type SignInStep = 'credentials' | 'verify_mfa' | 'forgot_email' | 'forgot_reset';
type SignUpStep = 'form' | 'verify_email';

interface OAuthOption {
  strategy: OAuthStrategy;
  label: string;
}

interface ClerkEnvShape {
  loaded?: boolean;
  environment?: {
    userSettings?: {
      authenticatableSocialStrategies?: string[];
      social?: Record<
        string,
        {
          enabled?: boolean;
          authenticatable?: boolean;
          name?: string;
          strategy?: string;
        }
      >;
    };
  };
}

const DEFAULT_OAUTH_OPTIONS: OAuthOption[] = [
  { strategy: 'oauth_google', label: 'Google' },
];

function getEnabledOAuthOptions(clerkObj: unknown): {
  options: OAuthOption[];
  hasConfiguredProviders: boolean;
} {
  const envClerk = clerkObj as ClerkEnvShape | null | undefined;
  const userSettings = envClerk?.environment?.userSettings;
  const socialMap = userSettings?.social || {};
  const strategies = userSettings?.authenticatableSocialStrategies || [];

  const configured: OAuthOption[] = [];
  for (const strategy of strategies) {
    if (!strategy.startsWith('oauth_')) continue;
    const provider = socialMap[strategy];
    const fallbackName = strategy
      .replace(/^oauth_/, '')
      .replace(/^custom_/, '')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    configured.push({
      strategy: strategy as OAuthStrategy,
      label: provider?.name || fallbackName,
    });
  }

  if (configured.length > 0) {
    return { options: configured, hasConfiguredProviders: true };
  }

  return { options: DEFAULT_OAUTH_OPTIONS, hasConfiguredProviders: false };
}

function extractErrorMessage(
  err: { message?: string; longMessage?: string } | null | undefined,
  fallback: string
) {
  if (!err) return fallback;
  return err.longMessage || err.message || fallback;
}

function splitFullName(fullName: string): {
  firstName?: string;
  lastName?: string;
} {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return {};
  return {
    firstName: parts[0],
    lastName: parts.length > 1 ? parts.slice(1).join(' ') : undefined,
  };
}

function AuthTabSwitcher({
  tab,
  onSelect,
}: {
  tab: AuthTab;
  onSelect: (next: AuthTab) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label="Authentication mode"
      className="grid grid-cols-2 rounded-xl border border-[#1E2633] bg-[#0B0F16] p-1"
    >
      <button
        type="button"
        role="tab"
        aria-selected={tab === 'signin'}
        onClick={() => onSelect('signin')}
        className={`rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
          tab === 'signin'
            ? 'bg-amber-500 text-[#0A0D12] shadow-sm'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        Sign In
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={tab === 'signup'}
        onClick={() => onSelect('signup')}
        className={`rounded-lg py-2 text-xs font-bold transition-all cursor-pointer ${
          tab === 'signup'
            ? 'bg-amber-500 text-[#0A0D12] shadow-sm'
            : 'text-slate-400 hover:text-slate-200'
        }`}
      >
        Create Account
      </button>
    </div>
  );
}

export function ClerkConnectedAuth({
  initialTab,
}: {
  initialTab: AuthTab;
}) {
  const router = useRouter();
  const { toast } = useApp();
  const clerk = useClerk();
  const { isLoaded: userLoaded, isSignedIn, user } = useUser();
  const { signOut } = clerk;
  const {
    signIn,
    errors: signInErrors,
    fetchStatus: signInFetchStatus,
  } = useSignIn();
  const {
    signUp,
    errors: signUpErrors,
    fetchStatus: signUpFetchStatus,
  } = useSignUp();

  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [signInStep, setSignInStep] = useState<SignInStep>('credentials');
  const [signUpStep, setSignUpStep] = useState<SignUpStep>('form');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [code, setCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [oauthStrategy, setOauthStrategy] = useState<string | null>(null);

  const { options: oauthOptions, hasConfiguredProviders } =
    getEnabledOAuthOptions(clerk);

  const busy =
    submitting ||
    oauthStrategy !== null ||
    signInFetchStatus === 'fetching' ||
    signUpFetchStatus === 'fetching';

  const handleOAuthClick = async (strategy: OAuthStrategy, label: string) => {
    setLocalError(null);
    if (!hasConfiguredProviders) {
      setLocalError(
        `${label} OAuth is not turned on yet for this Clerk app (${CLERK_APPLICATION_ID}). Enable ${label} under Configure → SSO Connections in your Clerk Dashboard to activate one-click ${label} sign-in.`
      );
      return;
    }

    setOauthStrategy(strategy);
    try {
      if (tab === 'signin') {
        const { error } = await signIn.sso({
          strategy,
          redirectUrl: '/account',
          redirectCallbackUrl: '/sso-callback',
        });
        if (error) {
          setLocalError(
            extractErrorMessage(
              error,
              `Unable to continue with ${label}. Ensure ${label} SSO is enabled in Clerk.`
            )
          );
        }
      } else {
        const { error } = await signUp.sso({
          strategy,
          redirectUrl: '/account',
          redirectCallbackUrl: '/sso-callback',
        });
        if (error) {
          setLocalError(
            extractErrorMessage(
              error,
              `Unable to continue with ${label}. Ensure ${label} SSO is enabled in Clerk.`
            )
          );
        }
      }
    } finally {
      setOauthStrategy(null);
    }
  };

  const switchTab = (next: AuthTab) => {
    setTab(next);
    setLocalError(null);
    setCode('');
    if (next === 'signin') {
      setSignInStep('credentials');
    } else {
      setSignUpStep('form');
    }
  };

  const clerkFieldError =
    tab === 'signin'
      ? signInErrors?.fields?.identifier?.longMessage ||
        signInErrors?.fields?.identifier?.message ||
        signInErrors?.fields?.password?.longMessage ||
        signInErrors?.fields?.password?.message ||
        signInErrors?.fields?.code?.longMessage ||
        signInErrors?.fields?.code?.message ||
        signInErrors?.global?.[0]?.longMessage ||
        signInErrors?.global?.[0]?.message ||
        null
      : signUpErrors?.fields?.emailAddress?.longMessage ||
        signUpErrors?.fields?.emailAddress?.message ||
        signUpErrors?.fields?.password?.longMessage ||
        signUpErrors?.fields?.password?.message ||
        signUpErrors?.fields?.firstName?.longMessage ||
        signUpErrors?.fields?.code?.longMessage ||
        signUpErrors?.fields?.code?.message ||
        signUpErrors?.global?.[0]?.longMessage ||
        signUpErrors?.global?.[0]?.message ||
        null;

  const displayError = localError || clerkFieldError;

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!email.trim() || !password) {
      setLocalError('Enter your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await signIn.password({
        emailAddress: email.trim(),
        password,
      });

      if (error) {
        setLocalError(
          extractErrorMessage(error, 'Unable to sign in. Check your email and password.')
        );
        return;
      }

      if (signIn.status === 'complete') {
        const { error: finErr } = await signIn.finalize();
        if (finErr) {
          setLocalError(extractErrorMessage(finErr, 'Could not complete sign-in session.'));
          return;
        }
        toast('Signed in to SetHouse', 'success');
        router.push('/account');
        router.refresh();
        return;
      }

      if (
        signIn.status === 'needs_second_factor' ||
        signIn.status === 'needs_client_trust'
      ) {
        const { error: sendErr } = await signIn.mfa.sendEmailCode();
        if (sendErr) {
          setLocalError(
            extractErrorMessage(sendErr, 'Additional verification is required.')
          );
          return;
        }
        setCode('');
        setSignInStep('verify_mfa');
        toast('Verification code sent to your email', 'info');
        return;
      }

      setLocalError('Additional verification step required. Check your email or reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!code.trim()) {
      setLocalError('Enter the 6-digit verification code from your email.');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await signIn.mfa.verifyEmailCode({ code: code.trim() });
      if (error) {
        setLocalError(extractErrorMessage(error, 'Invalid verification code.'));
        return;
      }

      if (signIn.status === 'complete') {
        const { error: finErr } = await signIn.finalize();
        if (finErr) {
          setLocalError(extractErrorMessage(finErr, 'Could not finalize sign-in.'));
          return;
        }
        toast('Signed in to SetHouse', 'success');
        router.push('/account');
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendResetCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!email.trim()) {
      setLocalError('Enter the email address for your account.');
      return;
    }

    setSubmitting(true);
    try {
      const { error: createErr } = await signIn.create({
        identifier: email.trim(),
      });
      if (createErr) {
        setLocalError(extractErrorMessage(createErr, 'Account not found for that email.'));
        return;
      }

      const { error: sendErr } = await signIn.resetPasswordEmailCode.sendCode();
      if (sendErr) {
        setLocalError(extractErrorMessage(sendErr, 'Could not send reset code.'));
        return;
      }

      setCode('');
      setNewPassword('');
      setSignInStep('forgot_reset');
      toast('Password reset code sent to your email', 'info');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!code.trim() || newPassword.length < 8) {
      setLocalError('Enter the reset code and a new password (8+ characters).');
      return;
    }

    setSubmitting(true);
    try {
      const { error: verifyErr } = await signIn.resetPasswordEmailCode.verifyCode({
        code: code.trim(),
      });
      if (verifyErr) {
        setLocalError(extractErrorMessage(verifyErr, 'Invalid or expired reset code.'));
        return;
      }

      const { error: submitErr } = await signIn.resetPasswordEmailCode.submitPassword({
        password: newPassword,
      });
      if (submitErr) {
        setLocalError(extractErrorMessage(submitErr, 'Could not update password.'));
        return;
      }

      if (signIn.status === 'complete') {
        const { error: finErr } = await signIn.finalize();
        if (finErr) {
          setLocalError(extractErrorMessage(finErr, 'Password updated, but session failed.'));
          return;
        }
        toast('Password updated and signed in', 'success');
        router.push('/account');
        router.refresh();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!fullName.trim() || !email.trim() || password.length < 8) {
      setLocalError('Enter your name, email address, and a password (at least 8 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const { firstName, lastName } = splitFullName(fullName);
      const { error } = await signUp.password({
        emailAddress: email.trim(),
        password,
        firstName,
        lastName,
      });

      if (error) {
        setLocalError(
          extractErrorMessage(error, 'Unable to create account with those details.')
        );
        return;
      }

      if (signUp.status === 'complete') {
        const { error: finErr } = await signUp.finalize();
        if (finErr) {
          setLocalError(extractErrorMessage(finErr, 'Could not finish account setup.'));
          return;
        }
        toast('Account created! Welcome to SetHouse', 'success');
        router.push('/account');
        router.refresh();
        return;
      }

      const { error: sendErr } = await signUp.verifications.sendEmailCode();
      if (sendErr) {
        setLocalError(extractErrorMessage(sendErr, 'Could not send email verification code.'));
        return;
      }

      setCode('');
      setSignUpStep('verify_email');
      toast('Verification code sent to your email', 'info');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifySignUpCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!code.trim()) {
      setLocalError('Enter the verification code sent to your email.');
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await signUp.verifications.verifyEmailCode({
        code: code.trim(),
      });
      if (error) {
        setLocalError(extractErrorMessage(error, 'Incorrect verification code.'));
        return;
      }

      if (signUp.status === 'complete') {
        const { error: finErr } = await signUp.finalize();
        if (finErr) {
          setLocalError(extractErrorMessage(finErr, 'Verified, but could not start session.'));
          return;
        }
        toast('Email verified! Welcome to SetHouse', 'success');
        router.push('/account');
        router.refresh();
        return;
      }

      setLocalError('Account verification still requires an additional field.');
    } finally {
      setSubmitting(false);
    }
  };

  if (userLoaded && isSignedIn && user) {
    const displayName =
      user.fullName ||
      [user.firstName, user.lastName].filter(Boolean).join(' ') ||
      user.username ||
      'SetHouse Member';
    const primaryEmail = user.primaryEmailAddress?.emailAddress || '';

    return (
      <Card className="p-7 space-y-6">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/10">
            <CheckCircle2 className="h-6 w-6 text-emerald-400" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
              Active Session
            </p>
            <h1 className="truncate text-lg font-extrabold text-white">
              {displayName}
            </h1>
            {primaryEmail && (
              <p className="truncate text-xs text-slate-400">{primaryEmail}</p>
            )}
          </div>
        </div>

        <div className="space-y-2.5">
          <Button
            type="button"
            size="lg"
            className="w-full justify-between"
            onClick={() => router.push('/account')}
          >
            <span>Go to My Account & Listings</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            loading={submitting}
            loadingText="Signing out..."
            className="w-full justify-between"
            onClick={async () => {
              setSubmitting(true);
              try {
                await signOut();
                toast('Signed out', 'info');
                router.refresh();
              } finally {
                setSubmitting(false);
              }
            }}
          >
            <span>Sign out</span>
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card className="p-6 sm:p-7 space-y-5">
      <div className="space-y-1.5 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10">
          <ShieldCheck className="h-5 w-5 text-amber-400" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">
          {tab === 'signin'
            ? signInStep === 'forgot_email' || signInStep === 'forgot_reset'
              ? 'Reset Password'
              : signInStep === 'verify_mfa'
                ? 'Verify Your Device'
                : 'Sign In to SetHouse'
            : signUpStep === 'verify_email'
              ? 'Verify Your Email'
              : 'Create Your Account'}
        </h1>
        <p className="text-xs text-slate-400">
          Book cinema gear, manage listings, and confirm shoot requests.
        </p>
      </div>

      <AuthTabSwitcher tab={tab} onSelect={switchTab} />

      {((tab === 'signin' && signInStep === 'credentials') ||
        (tab === 'signup' && signUpStep === 'form')) && (
        <div className="space-y-3">
          <div className="grid gap-2">
            {oauthOptions.map((provider) => (
              <Button
                key={provider.strategy}
                type="button"
                variant="outline"
                size="lg"
                loading={oauthStrategy === provider.strategy}
                loadingText={`Connecting ${provider.label}...`}
                disabled={busy}
                onClick={() =>
                  handleOAuthClick(provider.strategy, provider.label)
                }
                className="w-full justify-between"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Globe className="h-4 w-4 text-amber-400" />
                  <span>Continue with {provider.label}</span>
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </Button>
            ))}
          </div>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-[#1E2633]" />
            <span className="mx-3 shrink text-[11px] font-medium uppercase tracking-wider text-slate-500">
              or with email
            </span>
            <div className="flex-grow border-t border-[#1E2633]" />
          </div>
        </div>
      )}

      {displayError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200"
        >
          {displayError}
        </div>
      )}

      {tab === 'signin' && signInStep === 'credentials' && (
        <form onSubmit={handleSignInSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="signin-email"
              className="block text-xs font-semibold text-slate-300"
            >
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                id="signin-email"
                type="email"
                autoComplete="email"
                placeholder="you@studio.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="signin-password"
                className="block text-xs font-semibold text-slate-300"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setLocalError(null);
                  setSignInStep('forgot_email');
                }}
                className="text-[11px] font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
              >
                Forgot password?
              </button>
            </div>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                id="signin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-9 pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            size="lg"
            loading={busy}
            loadingText="Signing in..."
            className="w-full justify-between"
          >
            <span>Sign in to SetHouse</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      )}

      {tab === 'signin' && signInStep === 'verify_mfa' && (
        <form onSubmit={handleMfaVerify} className="space-y-4">
          <p className="text-xs text-slate-300">
            Enter the verification code sent to{' '}
            <span className="font-semibold text-white">{email}</span>.
          </p>
          <div className="space-y-1.5">
            <label
              htmlFor="signin-mfa-code"
              className="block text-xs font-semibold text-slate-300"
            >
              Verification code
            </label>
            <Input
              id="signin-mfa-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>
          <Button
            type="submit"
            size="lg"
            loading={busy}
            loadingText="Verifying..."
            className="w-full justify-between"
          >
            <span>Verify & Sign In</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
          <button
            type="button"
            onClick={async () => {
              await signIn.reset();
              setSignInStep('credentials');
              setLocalError(null);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </button>
        </form>
      )}

      {tab === 'signin' && signInStep === 'forgot_email' && (
        <form onSubmit={handleSendResetCode} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="reset-email"
              className="block text-xs font-semibold text-slate-300"
            >
              Account email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                placeholder="you@studio.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9"
                required
              />
            </div>
          </div>
          <Button
            type="submit"
            size="lg"
            loading={busy}
            loadingText="Sending reset code..."
            className="w-full justify-between"
          >
            <span>Send Reset Code</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              setSignInStep('credentials');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Sign In
          </button>
        </form>
      )}

      {tab === 'signin' && signInStep === 'forgot_reset' && (
        <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="reset-code"
              className="block text-xs font-semibold text-slate-300"
            >
              Email reset code
            </label>
            <Input
              id="reset-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor="reset-new-password"
              className="block text-xs font-semibold text-slate-300"
            >
              New password
            </label>
            <Input
              id="reset-new-password"
              type="password"
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <Button
            type="submit"
            size="lg"
            loading={busy}
            loadingText="Updating password..."
            className="w-full justify-between"
          >
            <span>Update Password & Sign In</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
          <button
            type="button"
            onClick={() => {
              setLocalError(null);
              setSignInStep('credentials');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Cancel
          </button>
        </form>
      )}

      {tab === 'signup' && signUpStep === 'form' && (
        <form onSubmit={handleSignUpSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="signup-name"
              className="block text-xs font-semibold text-slate-300"
            >
              Full name or studio name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                id="signup-name"
                type="text"
                autoComplete="name"
                placeholder="Aarav Mehta"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="pl-9"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="signup-email"
              className="block text-xs font-semibold text-slate-300"
            >
              Email address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                id="signup-email"
                type="email"
                autoComplete="email"
                placeholder="you@studio.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="pl-9"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="signup-password"
              className="block text-xs font-semibold text-slate-300"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Minimum 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="pl-9 pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <div id="clerk-captcha" />

          <Button
            type="submit"
            size="lg"
            loading={busy}
            loadingText="Creating account..."
            className="w-full justify-between"
          >
            <span>Create SetHouse Account</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      )}

      {tab === 'signup' && signUpStep === 'verify_email' && (
        <form onSubmit={handleVerifySignUpCode} className="space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">
            We sent a 6-digit verification code to{' '}
            <span className="font-semibold text-white">{email}</span>.
          </p>
          <div className="space-y-1.5">
            <label
              htmlFor="signup-code"
              className="block text-xs font-semibold text-slate-300"
            >
              Verification code
            </label>
            <Input
              id="signup-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="Enter 6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
          </div>

          <Button
            type="submit"
            size="lg"
            loading={busy}
            loadingText="Verifying email..."
            className="w-full justify-between"
          >
            <span>Verify & Complete Sign Up</span>
            <ArrowRight className="h-4 w-4" />
          </Button>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={async () => {
                setLocalError(null);
                const { error } = await signUp.verifications.sendEmailCode();
                if (error) {
                  setLocalError(
                    extractErrorMessage(error, 'Could not resend verification code.')
                  );
                } else {
                  toast('Verification code re-sent', 'info');
                }
              }}
              className="font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Resend code
            </button>
            <button
              type="button"
              onClick={async () => {
                await signUp.reset();
                setSignUpStep('form');
                setLocalError(null);
              }}
              className="inline-flex items-center gap-1 font-medium text-slate-400 hover:text-white cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Edit details
            </button>
          </div>
        </form>
      )}
    </Card>
  );
}

export function PrototypeAuthView({ initialTab }: { initialTab: AuthTab }) {
  const router = useRouter();
  const { toast } = useApp();
  const [tab, setTab] = useState<AuthTab>(initialTab);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const handlePrototypeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setNotice('Enter your email address and password to continue.');
      return;
    }
    if (tab === 'signup' && !fullName.trim()) {
      setNotice('Enter your full name or studio name to create an account.');
      return;
    }
    setNotice(
      `Add NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY for app ${CLERK_APPLICATION_ID} in Settings → Secrets to activate live account login.`
    );
    toast('Clerk keys needed in Settings → Secrets for live login', 'info');
  };

  return (
    <Card className="p-6 sm:p-7 space-y-5">
      <div className="space-y-1.5 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10">
          <KeyRound className="h-5 w-5 text-amber-400" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white">
          {tab === 'signin' ? 'Sign In to SetHouse' : 'Create Your Account'}
        </h1>
        <p className="text-xs text-slate-400">
          Book cinema gear, manage listings, and confirm shoot requests.
        </p>
      </div>

      <AuthTabSwitcher
        tab={tab}
        onSelect={(next) => {
          setTab(next);
          setNotice(null);
        }}
      />

      <div className="space-y-3">
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full justify-between"
          onClick={() => {
            setNotice(
              `Add NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY for app ${CLERK_APPLICATION_ID} in Settings → Secrets and enable Google SSO in Clerk Dashboard to sign in with Google.`
            );
          }}
        >
          <span className="inline-flex items-center gap-2.5">
            <Globe className="h-4 w-4 text-amber-400" />
            <span>Continue with Google</span>
          </span>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-[#1E2633]" />
          <span className="mx-3 shrink text-[11px] font-medium uppercase tracking-wider text-slate-500">
            or with email
          </span>
          <div className="flex-grow border-t border-[#1E2633]" />
        </div>
      </div>

      {notice && (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed"
        >
          {notice}
        </div>
      )}

      <form onSubmit={handlePrototypeSubmit} className="space-y-4">
        {tab === 'signup' && (
          <div className="space-y-1.5">
            <label
              htmlFor="proto-name"
              className="block text-xs font-semibold text-slate-300"
            >
              Full name or studio name
            </label>
            <div className="relative">
              <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <Input
                id="proto-name"
                type="text"
                autoComplete="name"
                placeholder="Aarav Mehta"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="proto-email"
            className="block text-xs font-semibold text-slate-300"
          >
            Email address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              id="proto-email"
              type="email"
              autoComplete="email"
              placeholder="you@studio.in"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="pl-9"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="proto-password"
            className="block text-xs font-semibold text-slate-300"
          >
            Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <Input
              id="proto-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
              placeholder={
                tab === 'signin' ? 'Enter your password' : 'Minimum 8 characters'
              }
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pl-9 pr-10"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <Button type="submit" size="lg" className="w-full justify-between">
          <span>
            {tab === 'signin'
              ? 'Sign in to SetHouse'
              : 'Create SetHouse Account'}
          </span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <div className="border-t border-[#1E2633] pt-4 space-y-2">
        <Button
          type="button"
          variant="teal"
          size="default"
          className="w-full justify-between"
          onClick={() => router.push('/account')}
        >
          <span>Continue to My Account (Demo)</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
        <Link
          href="/"
          className="block text-center text-xs font-medium text-slate-400 hover:text-white transition-colors pt-1"
        >
          Browse Explore Listings
        </Link>
      </div>
    </Card>
  );
}
