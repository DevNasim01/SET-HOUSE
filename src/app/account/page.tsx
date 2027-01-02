'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  PlusCircle,
  Calendar,
  Check,
  ArrowRight,
  MapPin,
  Clock,
  LogIn,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { ListingRecord, BookingRecord, formatINR } from '@/lib/rules';
import { PRICE_UNIT_LABELS } from '@/lib/taxonomy';
import { ListingCoverVisual } from '@/components/listing-card';
import { ProviderVerificationCard } from '@/components/provider-verification-card';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { BookingListSkeleton } from '@/components/ui/skeleton';
import { useApp } from '@/components/app-provider';

function AccountContent() {
  const searchParams = useSearchParams();
  const onboardingHighlight = searchParams.get('onboarding') === '1';
  const { currentUser, isAuthenticated, clerkEnabled, stopLoader } = useApp();
  const [listings, setListings] = useState<ListingRecord[] | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [error, setError] = useState<string>('');
  const [retryToken, setRetryToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      fetch('/api/listings?mine=true', { signal: controller.signal }).then(
        async (r) => {
          const data = await r.json();
          if (!r.ok) {
            throw new Error(data.detail || 'Could not load your listings.');
          }
          return data;
        }
      ),
      fetch('/api/bookings', { signal: controller.signal }).then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          throw new Error(data.detail || 'Could not load bookings.');
        }
        return data;
      }),
    ])
      .then(([listingsData, bookingsData]) => {
        setListings(listingsData.results || []);
        setBookings(bookingsData.results || []);
        setError('');
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setListings([]);
        setError(
          err instanceof Error
            ? err.message
            : 'Could not load your account workspace.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          stopLoader();
        }
      });

    return () => controller.abort();
  }, [currentUser.id, retryToken, stopLoader]);

  const isVerified = currentUser.verificationStatus === 'verified';

  return (
    <div className="space-y-8">
      {/* User Profile Card */}
      <Card className="p-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          {clerkEnabled && !isAuthenticated ? (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-semibold text-amber-400">My Account</span>
                <span aria-hidden="true">·</span>
                <span>Not signed in</span>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                Sign in to your SetHouse account
              </h1>

              <p className="text-sm text-slate-400">
                Sign in with Google or email to verify your studio, publish
                equipment or spaces (free membership · 2% buyer + 2% provider fee
                on transactions), and manage self-pickup orders.
              </p>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span className="font-semibold text-amber-400">My Profile</span>
                <span aria-hidden="true">·</span>
                <span>{currentUser.studioName}</span>
                <span aria-hidden="true">·</span>
                {isVerified ? (
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Verified Provider
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Verification Incomplete
                  </span>
                )}
                <span aria-hidden="true">·</span>
                <span className="text-slate-300">Free Membership</span>
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                {currentUser.name}
              </h1>

              <p className="text-sm text-slate-400">
                {currentUser.email ? `${currentUser.email} · ` : ''}
                {currentUser.city}
                {currentUser.pickupAddress
                  ? ` · Pickup: ${currentUser.pickupAddress}`
                  : ''}
              </p>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <Link href="/login">
            <Button variant="outline">
              <LogIn className="h-4 w-4" />
              {isAuthenticated ? 'Account & Sign out' : 'Sign in'}
            </Button>
          </Link>
          <Link href="/listings/new">
            <Button>
              <PlusCircle className="h-4 w-4" />+ New Listing
            </Button>
          </Link>
        </div>
      </Card>

      {/* Provider Registration Verification Card (Photos, Video, Bio, Pickup Address, GSTIN) */}
      <ProviderVerificationCard onboardingHighlight={onboardingHighlight} />

      {/* My Listings Management Section (Acting as Provider) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-white">
              My Listings (Provider Workspace)
            </h2>
            <p className="text-xs text-slate-400">
              Open any of your listings below (
              <span className="font-mono text-slate-300">
                /{currentUser.slug}/listing/[id]
              </span>
              ) to review platform-paid requests, enter your GSTIN on your first
              confirmation, manage self-pickup handovers, or remove a listing.
            </p>
          </div>
        </div>

        {listings === null ? (
          <BookingListSkeleton rows={4} />
        ) : error ? (
          <Card className="p-10 text-center space-y-4">
            <p className="text-sm text-rose-300">{error}</p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setListings(null);
                setError('');
                setRetryToken((t) => t + 1);
              }}
            >
              Retry
            </Button>
          </Card>
        ) : listings.length === 0 ? (
          <Card className="p-10 text-center space-y-4">
            <p className="text-sm text-slate-400">
              {clerkEnabled && !isAuthenticated
                ? 'Sign in to view and manage your published listings.'
                : "You haven't published any listings yet."}
            </p>
            {clerkEnabled && !isAuthenticated ? (
              <Link href="/login">
                <Button>
                  <LogIn className="h-4 w-4" />
                  Sign in to Continue
                </Button>
              </Link>
            ) : (
              <Link href="/listings/new">
                <Button>
                  <PlusCircle className="h-4 w-4" />
                  Publish Your First Listing
                </Button>
              </Link>
            )}
          </Card>
        ) : (
          <div className="grid gap-4">
            {listings.map((item) => {
              const isSale = item.kind === 'equipment_sale';
              const itemBookings = bookings.filter(
                (b) => b.listing_id === item.id
              );
              const pendingCount = itemBookings.filter(
                (b) => b.status === 'requested'
              ).length;
              const activeCount = itemBookings.filter((b) =>
                ['accepted_confirmed', 'delivered', 'in_progress'].includes(
                  b.status
                )
              ).length;
              const ownerUrl = `/${item.owner_slug || currentUser.slug}/listing/${item.id}`;

              return (
                <Link
                  key={item.id}
                  href={ownerUrl}
                  className="group flex flex-col justify-between gap-4 rounded-xl border border-[#1E2633] bg-[#11161F] p-4 transition-all hover:border-amber-500/60 hover:bg-[#141B26] sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <div className="h-16 w-24 shrink-0 overflow-hidden rounded-lg border border-[#242E3D]">
                      <ListingCoverVisual
                        listing={item}
                        className="h-full w-full !p-1.5"
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="text-amber-400 font-semibold">
                          {item.category_label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.kind_label}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {item.city}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-300 tabular-nums">
                          {isSale
                            ? 'Direct Sale · Self-Pickup'
                            : item.availability_mode === 'until_date' &&
                                item.available_until
                              ? `Available till ${item.available_until}`
                              : 'Available all the time'}
                        </span>
                      </div>

                      <h3 className="truncate text-base font-bold text-white group-hover:text-amber-400 transition-colors">
                        {item.title}
                      </h3>

                      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                        <span className="font-mono font-semibold text-slate-200 tabular-nums">
                          {formatINR(item.price_paise)}{' '}
                          {item.price_paise !== null
                            ? isSale
                              ? '· Self-Pickup'
                              : PRICE_UNIT_LABELS[item.price_unit]
                            : ''}
                        </span>
                        {!isSale && item.booked_dates.length > 0 && (
                          <span className="text-sky-400">
                            · {item.booked_dates.length} booked{' '}
                            {item.booked_dates.length === 1 ? 'date' : 'dates'}
                          </span>
                        )}
                        {!isSale && item.blocked_dates.length > 0 && (
                          <span className="text-rose-300">
                            · {item.blocked_dates.length} off{' '}
                            {item.blocked_dates.length === 1 ? 'date' : 'dates'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E2633] pt-3 sm:border-0 sm:pt-0 shrink-0">
                    {pendingCount > 0 ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 border border-amber-500/40 px-3 py-1.5 text-xs font-bold text-amber-300">
                        <Clock className="h-3.5 w-3.5" />
                        {isSale
                          ? `${pendingCount} Pickup Request${pendingCount > 1 ? 's' : ''}`
                          : `${pendingCount} Request${pendingCount > 1 ? 's' : ''} to Confirm`}
                      </span>
                    ) : activeCount > 0 ? (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                        <Check className="h-3.5 w-3.5" />
                        {activeCount} Active {isSale ? 'Order' : 'Booking'}
                        {activeCount > 1 ? 's' : ''}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                        <Calendar className="h-3.5 w-3.5" />
                        {isSale ? 'Manage Pickup Orders' : 'Manage Calendar'}
                      </span>
                    )}

                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-200 group-hover:text-amber-400">
                      View
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense fallback={<BookingListSkeleton rows={4} />}>
      <AccountContent />
    </Suspense>
  );
}
