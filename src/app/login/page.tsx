'use client';

import React, { Suspense, useEffect } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { useApp } from '@/components/app-provider';
import {
  AuthTab,
  ClerkConnectedAuth,
  PrototypeAuthView,
} from '@/components/custom-auth-form';
import { Card } from '@/components/ui/card';

function LoginPageContent() {
  const searchParams = useSearchParams();
  const { stopLoader, clerkEnabled } = useApp();

  const initialTab: AuthTab =
    searchParams.get('mode') === 'signup' ? 'signup' : 'signin';

  useEffect(() => {
    stopLoader();
  }, [stopLoader]);

  return (
    <div className="mx-auto max-w-md py-6 space-y-4">
      <div>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Explore
        </Link>
      </div>

      {clerkEnabled ? (
        <ClerkConnectedAuth key={initialTab} initialTab={initialTab} />
      ) : (
        <PrototypeAuthView key={initialTab} initialTab={initialTab} />
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md py-10">
          <Card className="p-8 text-center text-sm text-slate-400">
            Loading account access…
          </Card>
        </div>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
