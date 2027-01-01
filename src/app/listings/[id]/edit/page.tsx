import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ListingForm } from '@/components/listing-form';

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/account"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Account
        </Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Edit Listing & Photos
        </h1>
        <p className="text-sm text-slate-400">
          Update kit details, pricing, availability, and upload up to 4
          Cloudinary photos.
        </p>
      </div>

      <ListingForm listingId={id} />
    </div>
  );
}
