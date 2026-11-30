'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { UserCheck, ArrowRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useApp } from '@/components/app-provider';

export default function DemoLoginPage() {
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
            Prototype Demo Access
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            No login is required. Explore listings and book shoot dates on
            Explore, or manage your profile, listings, and booking requests in
            My Account.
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
