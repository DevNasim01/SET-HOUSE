import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { ListingForm } from '@/components/listing-form';

export default function NewListingPage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Explore
        </Link>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Publish a New Listing
        </h1>
        <p className="text-sm text-slate-400">
          List production gear, crew services, sound stages, or shoot locations
          for instant booking requests.
        </p>
      </div>

      <ListingForm />
    </div>
  );
}
