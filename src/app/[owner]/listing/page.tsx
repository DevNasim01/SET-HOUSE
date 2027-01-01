'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { OwnerListingWorkspace } from '@/components/owner-listing-workspace';
import { Skeleton } from '@/components/ui/skeleton';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

function OwnerListingContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id')?.trim() || '';

  if (!id) {
    return (
      <Card className="mx-auto max-w-lg p-10 text-center space-y-4">
        <h1 className="text-xl font-bold text-white">Select a listing</h1>
        <p className="text-sm text-slate-400">
          Choose one of your published listings from My Account to manage
          requests, delivery status, and calendar dates.
        </p>
        <Link href="/account">
          <Button>
            <ArrowLeft className="h-4 w-4" />
            Go to My Account
          </Button>
        </Link>
      </Card>
    );
  }

  return <OwnerListingWorkspace listingId={id} />;
}

export default function OwnerListingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <OwnerListingContent />
    </Suspense>
  );
}
