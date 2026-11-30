'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { OwnerListingWorkspace } from '@/components/owner-listing-workspace';

export default function OwnerListingByIdPage() {
  const params = useParams<{ owner: string; id: string }>();
  const id = params?.id || '';

  return <OwnerListingWorkspace listingId={id} />;
}
