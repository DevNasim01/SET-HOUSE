'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { OwnerListingWorkspace } from '@/components/owner-listing-workspace';
import { Skeleton } from '@/components/ui/skeleton';

function OwnerListingContent() {
  const searchParams = useSearchParams();
  const id = searchParams.get('id') || 'lst-fx6-mumbai';

  return <OwnerListingWorkspace listingId={id} />;
}

export default function OwnerListingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <OwnerListingContent />
    </Suspense>
  );
}
