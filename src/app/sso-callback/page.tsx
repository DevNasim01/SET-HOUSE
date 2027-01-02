'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { HandleSSOCallback } from '@clerk/nextjs';
import { Loader2, ArrowLeft } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useApp } from '@/components/app-provider';

function ClerkSSOCallbackHandler() {
  const router = useRouter();

  return (
    <Card className="p-8 text-center space-y-4">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10">
        <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
      </div>
      <div className="space-y-1">
        <h1 className="text-lg font-bold text-white">Completing sign-in…</h1>
        <p className="text-xs text-slate-400">
          Verifying your SetHouse account and opening My Account.
        </p>
      </div>
      <HandleSSOCallback
        navigateToApp={({ decorateUrl }) => {
          const dest = decorateUrl('/account');
          if (dest.startsWith('http')) {
            window.location.href = dest;
            return;
          }
          router.push(dest);
          router.refresh();
        }}
        navigateToSignIn={() => {
          router.push('/login');
        }}
        navigateToSignUp={() => {
          router.push('/login?mode=signup');
        }}
      />
    </Card>
  );
}

export default function SSOCallbackPage() {
  const { clerkEnabled, stopLoader } = useApp();

  useEffect(() => {
    stopLoader();
  }, [stopLoader]);

  return (
    <div className="mx-auto max-w-md py-10 space-y-4">
      <div>
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Sign In
        </Link>
      </div>

      {clerkEnabled ? (
        <ClerkSSOCallbackHandler />
      ) : (
        <Card className="p-8 text-center space-y-4">
          <h1 className="text-lg font-bold text-white">
            Authentication not configured
          </h1>
          <p className="text-xs text-slate-400">
            Configure your Clerk keys to complete OAuth sign-in.
          </p>
          <Link href="/login" className="block">
            <Button className="w-full">Return to Sign In</Button>
          </Link>
        </Card>
      )}
    </div>
  );
}
