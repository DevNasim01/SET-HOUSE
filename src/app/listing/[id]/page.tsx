'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Heart,
  Star,
  Calendar,
  ShieldCheck,
  MapPin,
  Settings,
} from 'lucide-react';
import {
  ListingRecord,
  formatINR,
  calculateDaysBetween,
  isDateAvailableForListing,
} from '@/lib/rules';
import { PRICE_UNIT_LABELS } from '@/lib/taxonomy';
import { ListingCoverVisual } from '@/components/listing-card';
import {
  AvailabilityCalendar,
  DateRangeSelection,
} from '@/components/availability-calendar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { useApp } from '@/components/app-provider';

const DEMO_BRIEFS = [
  '2-day D2C commercial shoot at Stage 4 Madh Island. Pickup at 6:30 AM.',
  '3-day music video shoot in Alibaug. Require camera attendant & backup batteries.',
  '1-shift corporate brand film in Bandra BKC. GST invoice required.',
];

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';
  const router = useRouter();
  const { toast, startLoader, stopLoader, currentUser } = useApp();

  const [listing, setListing] = useState<ListingRecord | null>(null);
  const [shortlisted, setShortlisted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [notFoundError, setNotFoundError] = useState<string>('');

  const [range, setRange] = useState<DateRangeSelection>({
    start: '',
    end: '',
  });
  const [brief, setBrief] = useState<string>('');
  const [bookingError, setBookingError] = useState<string>('');
  const [submittingBooking, setSubmittingBooking] = useState<boolean>(false);
  const [togglingShortlist, setTogglingShortlist] = useState<boolean>(false);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/listings/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error('Listing not found');
        return r.json();
      })
      .then((data) => {
        setListing(data.listing);
        setShortlisted(Boolean(data.shortlisted));
      })
      .catch((err) => {
        setNotFoundError(err.message || 'Listing unavailable');
      })
      .finally(() => {
        setLoading(false);
        stopLoader();
      });
  }, [id, stopLoader]);

  async function handleToggleShortlist() {
    if (!listing) return;
    setTogglingShortlist(true);
    try {
      const res = await fetch(`/api/listings/${listing.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'toggle_shortlist' }),
      });
      const data = await res.json();
      setShortlisted(Boolean(data.shortlisted));
      toast(
        data.shortlisted
          ? 'Saved to your shortlist'
          : 'Removed from your shortlist',
        'info'
      );
    } finally {
      setTogglingShortlist(false);
    }
  }

  function handleAutoPickAvailableDates() {
    if (!listing) return;
    // Find first 2 consecutive available dates starting tomorrow
    for (let offset = 1; offset <= 180; offset++) {
      const d1 = new Date();
      d1.setDate(d1.getDate() + offset);
      const d2 = new Date();
      d2.setDate(d2.getDate() + offset + 1);
      const s1 = d1.toISOString().slice(0, 10);
      const s2 = d2.toISOString().slice(0, 10);
      if (
        isDateAvailableForListing(s1, listing) &&
        isDateAvailableForListing(s2, listing)
      ) {
        setRange({ start: s1, end: s2 });
        setBookingError('');
        return;
      }
    }
  }

  async function handleBookingSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!listing) return;

    if (!range.start) {
      setBookingError(
        'Please pick any available date or date range on the calendar to book.'
      );
      return;
    }

    setBookingError('');
    setSubmittingBooking(true);
    startLoader();

    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          listing_id: listing.id,
          start_date: range.start,
          end_date: range.end || range.start,
          brief:
            brief.trim() ||
            `Shoot booking inquiry for ${listing.title} in ${listing.city}.`,
          customer_name: `${currentUser.name} (${currentUser.studioName})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not send booking request.');
      }

      toast('Booking request sent! Redirecting to your booking status page…');
      router.push(`/bookings/${data.id}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to create booking.';
      setBookingError(msg);
      toast(msg, 'error');
      stopLoader();
    } finally {
      setSubmittingBooking(false);
    }
  }

  if (loading) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="aspect-[16/9] w-full rounded-xl" />
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="h-32 w-full" />
        </div>
        <div>
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (notFoundError || !listing) {
    return (
      <Card className="mx-auto max-w-lg p-10 text-center space-y-4">
        <h1 className="text-xl font-bold text-white">
          This listing is not available
        </h1>
        <p className="text-sm text-slate-400">
          It may have been removed or hidden by its provider.
        </p>
        <Link href="/">
          <Button>Explore SetHouse Listings</Button>
        </Link>
      </Card>
    );
  }

  const isForSale = listing.kind === 'equipment_sale';
  const isMyListing = listing.owner_id === currentUser.id;
  const shootDays = range.start
    ? calculateDaysBetween(range.start, range.end || range.start)
    : 1;
  const estimatedPaise =
    listing.price_paise !== null
      ? isForSale
        ? listing.price_paise
        : listing.price_paise * shootDays
      : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Explore
        </Link>

        <div className="flex items-center gap-2">
          {isMyListing && (
            <Link href={`/${listing.owner_slug}/listing/${listing.id}`}>
              <Button type="button" variant="secondary" size="sm">
                <Settings className="h-3.5 w-3.5" />
                Manage My Listing & Requests
              </Button>
            </Link>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            loading={togglingShortlist}
            onClick={handleToggleShortlist}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                shortlisted ? 'fill-amber-400 text-amber-400' : 'text-slate-400'
              }`}
            />
            {shortlisted ? 'Shortlisted' : 'Save to Shortlist'}
          </Button>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        {/* Left Column: Visual, Title, Description, Specs, and Hirer Booking Calendar */}
        <div className="min-w-0 space-y-6">
          <div className="overflow-hidden rounded-xl border border-[#1E2633] bg-[#11161F]">
            <ListingCoverVisual
              listing={listing}
              className="aspect-[16/9] sm:aspect-[16/8]"
            />
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold text-amber-400">
                {listing.category_label}
              </span>
              <span aria-hidden="true">·</span>
              <span>{listing.kind_label}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-slate-300">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {listing.city}
              </span>
              {listing.verified_until && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    SetHouse Verified
                  </span>
                </>
              )}
              {listing.condition && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize text-slate-200">
                    Condition: {listing.condition}
                  </span>
                </>
              )}
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {listing.title}
            </h1>

            <div className="flex flex-wrap items-center gap-4 text-sm text-slate-300">
              <span>
                Provider:{' '}
                <strong className="text-white">{listing.owner_name}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {listing.rating
                  ? `${listing.rating.toFixed(1)} (${listing.review_count} reviews)`
                  : 'New provider'}
              </span>
            </div>
          </div>

          {/* Description & Included Kit */}
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-bold text-white">
              About this {isForSale ? 'equipment' : 'listing'}
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {listing.description}
            </p>

            {listing.specs && listing.specs.length > 0 && (
              <div className="border-t border-[#1E2633] pt-4">
                <h3 className="mb-2.5 text-xs font-semibold text-slate-400">
                  Included Specifications & Highlights
                </h3>
                <ul className="grid gap-2 sm:grid-cols-2">
                  {listing.specs.map((spec, idx) => (
                    <li
                      key={`${spec}-${idx}`}
                      className="flex items-start gap-2 text-xs text-slate-200"
                    >
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{spec}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>

          {/* Interactive Hirer Availability Calendar (No day limit) */}
          {!isForSale && (
            <Card className="p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-amber-400" />
                    Pick Shoot Dates to Book
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Pick any available single date or click a start and end date
                     across any month. Confirmed bookings are shown in blue.
                  </p>
                </div>
              </div>

              <AvailabilityCalendar
                mode="view"
                availabilityMode={listing.availability_mode}
                availableUntil={listing.available_until}
                blockedDates={listing.blocked_dates}
                bookedDates={listing.booked_dates}
                range={range}
                onRangeChange={(next) => {
                  setRange(next);
                  setBookingError('');
                }}
                onUnavailableSpanAttempt={(conflict) => {
                  toast(
                    `Date ${conflict} is unavailable, so selection started from your clicked date.`,
                    'info'
                  );
                }}
              />
            </Card>
          )}
        </div>

        {/* Right Column: Contiguous Hirer Booking Request Module */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="p-6 space-y-5 border-[#263144] shadow-xl">
            <div className="flex items-baseline justify-between border-b border-[#1E2633] pb-4">
              <div>
                <div className="font-mono text-2xl font-extrabold tabular-nums text-white">
                  {formatINR(listing.price_paise)}
                </div>
                {listing.price_paise !== null && (
                  <div className="text-xs text-slate-400">
                    Base rate {PRICE_UNIT_LABELS[listing.price_unit]}
                  </div>
                )}
              </div>
              <span className="text-xs font-medium text-emerald-400">
                {listing.availability_mode === 'until_date' &&
                listing.available_until
                  ? `Open till ${listing.available_until}`
                  : 'Open for booking'}
              </span>
            </div>

            {isForSale ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-300">
                  This item is listed for direct equipment sale in{' '}
                  <strong>{listing.city}</strong>. Send an inspection and
                  purchase request below.
                </p>
                <Button
                  type="button"
                  className="w-full"
                  onClick={() => {
                    const today = new Date().toISOString().slice(0, 10);
                    setRange({ start: today, end: today });
                    toast(
                      'Selected today for equipment inspection request',
                      'info'
                    );
                  }}
                >
                  Select Today for Inspection & Purchase
                </Button>
              </div>
            ) : null}

            <form onSubmit={handleBookingSubmit} className="space-y-4">
              {/* Selected Date Range Summary */}
              <div className="rounded-lg border border-[#242E3D] bg-[#0A0D12] p-3.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-400">
                    Selected Shoot Dates
                  </span>
                  {range.start && (
                    <button
                      type="button"
                      onClick={() => setRange({ start: '', end: '' })}
                      className="text-amber-400 hover:underline cursor-pointer"
                    >
                      Clear dates
                    </button>
                  )}
                </div>

                {range.start ? (
                  <div className="flex items-center justify-between font-mono text-xs text-white tabular-nums">
                    <span>
                      {range.start} → {range.end || range.start}
                    </span>
                    <span className="text-amber-400 font-semibold">
                      {shootDays} {shootDays === 1 ? 'day' : 'days'}
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-400">
                      Pick dates on calendar
                    </span>
                    <button
                      type="button"
                      onClick={handleAutoPickAvailableDates}
                      className="text-xs font-semibold text-amber-400 hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Auto-pick 2 open days
                    </button>
                  </div>
                )}

                {range.start && estimatedPaise !== null && (
                  <div className="flex items-center justify-between border-t border-[#1E2633] pt-2 text-xs">
                    <span className="text-slate-400">
                      Estimated total ({shootDays}d)
                    </span>
                    <span className="font-mono font-bold text-emerald-400 tabular-nums">
                      {formatINR(estimatedPaise)}
                    </span>
                  </div>
                )}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="brief"
                    className="text-xs font-semibold text-slate-300"
                  >
                    Project Brief & Call Sheet Notes
                  </label>
                </div>
                <Textarea
                  id="brief"
                  rows={4}
                  required
                  placeholder="Shoot type, location, call time, pickup or delivery requirements…"
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                />

                {/* Quick Demo Brief Fillers */}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DEMO_BRIEFS.map((sample, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setBrief(sample)}
                      className="rounded border border-[#242E3D] bg-[#0D1118] px-2 py-1 text-[11px] text-slate-400 hover:border-amber-500/50 hover:text-slate-200 cursor-pointer transition-colors"
                    >
                      Demo brief #{idx + 1}
                    </button>
                  ))}
                </div>
              </div>

              {bookingError && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  role="alert"
                  className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200"
                >
                  {bookingError}
                </motion.p>
              )}

              <Button
                type="submit"
                size="lg"
                loading={submittingBooking}
                loadingText="Sending booking request…"
                className="w-full"
              >
                Request Booking
              </Button>

              <p className="text-center text-[11px] text-slate-500 leading-relaxed">
                Once the provider accepts & confirms your request on their
                listing page, these dates are automatically marked as Booked on
                the calendar.
              </p>
            </form>
          </Card>
        </aside>
      </div>
    </div>
  );
}
