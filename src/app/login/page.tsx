'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { UserCheck, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useApp } from '@/components/app-provider';

export default function LoginPage() {
  const router = useRouter();
  const { stopLoader } = useApp();

  useEffect(() => {
    stopLoader();
  }, [stopLoader]);

  return (
    <div className="mx-auto max-w-md py-8">
      <Card className="p-8 space-y-6 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10">
          <UserCheck className="h-6 w-6 text-amber-400" />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-white">
            Continue to SetHouse
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Explore listings and bookings or manage your profile, listings, and
            requests under your current account.
          </p>
        </div>

        <div className="space-y-3">
          <Button
            type="button"
            size="lg"
            className="w-full justify-between"
            onClick={() => router.push('/')}
          >
            <span>Explore & Book Listings</span>
            <ArrowRight className="h-4 w-4" />
          </Button>

          <Button
            type="button"
            variant="teal"
            size="lg"
            className="w-full justify-between"
            onClick={() => router.push('/account')}
          >
            <span>My Account & My Listings</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </Card>
    </div>
  );
}
