'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Heart, Search } from 'lucide-react';
import { ListingRecord } from '@/lib/rules';
import { ListingCard } from '@/components/listing-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ListingGridSkeleton } from '@/components/ui/skeleton';
import { useApp } from '@/components/app-provider';

export default function ShortlistPage() {
  const { stopLoader, currentUser } = useApp();
  const [items, setItems] = useState<ListingRecord[] | null>(null);
  const [error, setError] = useState<string>('');
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/shortlist', { signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          throw new Error(data.detail || 'Could not load shortlist.');
        }
        return data;
      })
      .then((data) => {
        setItems(data.results || []);
        setError('');
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setItems([]);
        setError(
          err instanceof Error ? err.message : 'Could not load shortlist.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          stopLoader();
        }
      });

    return () => controller.abort();
  }, [currentUser.id, retryToken, stopLoader]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          Saved Shortlist
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Gear, crew, and shoot locations saved for your upcoming production.
        </p>
      </div>

      {items === null ? (
        <ListingGridSkeleton count={3} />
      ) : error ? (
        <Card className="p-10 text-center space-y-4">
          <p className="text-sm text-rose-300">{error}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setItems(null);
              setError('');
              setRetryToken((t) => t + 1);
            }}
          >
            Retry
          </Button>
        </Card>
      ) : items.length === 0 ? (
        <Card className="p-12 text-center space-y-4">
          <Heart className="mx-auto h-10 w-10 text-slate-500" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white">
              Your shortlist is empty
            </h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Save cameras, lighting packages, crew profiles, or studios while
              browsing to compare rates and availability.
            </p>
          </div>
          <Link href="/">
            <Button>
              <Search className="h-4 w-4" />
              Explore Listings
            </Button>
          </Link>
        </Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <ListingCard key={item.id} listing={item} />
          ))}
        </div>
      )}
    </div>
  );
}
