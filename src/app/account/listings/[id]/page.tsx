'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { OwnerListingWorkspace } from '@/components/owner-listing-workspace';

export default function AccountListingManagePage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';

  return <OwnerListingWorkspace listingId={id} />;
}
