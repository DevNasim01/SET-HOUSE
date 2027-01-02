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
  PackageCheck,
  ChevronLeft,
  ChevronRight,
  Camera,
  CreditCard,
  FileCheck2,
  Video,
  UserCheck,
} from 'lucide-react';
import {
  ListingRecord,
  PaymentChannel,
  formatINR,
  calculateDaysBetween,
  calculateBookingQuoteBreakdown,
  validateGSTIN,
} from '@/lib/rules';
import { PRICE_UNIT_LABELS } from '@/lib/taxonomy';
import { ListingCoverVisual } from '@/components/listing-card';
import { CloudinaryPhoto } from '@/components/cloudinary-photo';
import {
  AvailabilityCalendar,
  DateRangeSelection,
} from '@/components/availability-calendar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useApp } from '@/components/app-provider';

const PAYMENT_CHANNELS: { id: PaymentChannel; label: string; hint: string }[] = [
  { id: 'upi', label: 'UPI / QR', hint: 'Instant' },
  { id: 'card', label: 'Card', hint: 'Visa / RuPay' },
  { id: 'netbanking', label: 'NetBanking', hint: 'NEFT / Bank' },
];

export default function ListingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';
  const router = useRouter();
  const { toast, startLoader, stopLoader, currentUser, refreshProfile } =
    useApp();

  const [listing, setListing] = useState<ListingRecord | null>(null);
  const [shortlisted, setShortlisted] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [notFoundError, setNotFoundError] = useState<string>('');

  const [range, setRange] = useState<DateRangeSelection>({
    start: '',
    end: '',
  });
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel>('upi');
  const [buyerGstin, setBuyerGstin] = useState<string>(
    currentUser.gstNumber || ''
  );
  const [brief, setBrief] = useState<string>('');
  const [bookingError, setBookingError] = useState<string>('');
  const [submittingBooking, setSubmittingBooking] = useState<boolean>(false);
  const [togglingShortlist, setTogglingShortlist] = useState<boolean>(false);
  const [activePhotoIdx, setActivePhotoIdx] = useState<number>(0);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();

    fetch(`/api/listings/${id}`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error('Listing not found');
        return r.json();
      })
      .then((data) => {
        setListing(data.listing);
        setShortlisted(Boolean(data.shortlisted));
        setActivePhotoIdx(0);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setNotFoundError(
          err instanceof Error ? err.message : 'Listing unavailable'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          stopLoader();
        }
      });

    return () => controller.abort();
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
      if (!res.ok) {
        if (res.status === 401) {
          toast('Please sign in to save listings to your shortlist.', 'info');
          router.push('/login');
          return;
        }
        throw new Error(data.detail || 'Could not update shortlist.');
      }
      setShortlisted(Boolean(data.shortlisted));
      toast(
        data.shortlisted
          ? 'Saved to your shortlist'
          : 'Removed from your shortlist',
        'info'
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : 'Could not update shortlist.',
        'error'
      );
    } finally {
      setTogglingShortlist(false);
    }
  }

  function handlePickDate() {
    document
      .getElementById('shoot-date-picker')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  async function handleOrderSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!listing) return;

    const isPurchase = listing.kind === 'equipment_sale';

    if (!isPurchase && !range.start) {
      setBookingError(
        'Please pick any available date or date range on the calendar to book.'
      );
      return;
    }

    const effectiveGst = currentUser.gstNumber || buyerGstin;
    const gstCheck = validateGSTIN(effectiveGst);
    if (!gstCheck.valid) {
      setBookingError(
        gstCheck.error ||
          'Enter your valid 15-character GSTIN (mandatory on first transaction).'
      );
      return;
    }

    if (!brief.trim()) {
      setBookingError(
        isPurchase
          ? 'Please add a short inspection or self-pickup schedule note.'
          : 'Please add a brief or call sheet note for the provider.'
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
          start_date: isPurchase ? undefined : range.start,
          end_date: isPurchase ? undefined : range.end || range.start,
          payment_channel: paymentChannel,
          buyer_gstin: gstCheck.value,
          brief:
            brief.trim() ||
            (isPurchase
              ? `Self-pickup purchase request for ${listing.title}.`
              : `Self-pickup booking for ${listing.title} in ${listing.city}.`),
          customer_name: `${currentUser.name} (${currentUser.studioName})`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          toast('Please sign in to place your booking or purchase.', 'info');
          stopLoader();
          router.push('/login');
          return;
        }
        throw new Error(
          data.detail ||
            (isPurchase
              ? 'Could not send purchase request.'
              : 'Could not send booking request.')
        );
      }

      refreshProfile();
      toast(
        isPurchase
          ? 'Purchase paid to escrow! Coordinate self-pickup with the seller.'
          : 'Booking paid to escrow! Redirecting to your booking status…'
      );
      router.push(`/bookings/${data.id}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Failed to submit request.';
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
          It may have been sold, picked up, or removed by its provider.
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
  const estimatedBasePaise =
    listing.price_paise !== null
      ? isForSale
        ? listing.price_paise
        : listing.price_paise * shootDays
      : null;
  const breakdown =
    estimatedBasePaise !== null
      ? calculateBookingQuoteBreakdown(estimatedBasePaise)
      : null;
  const pickupLocation =
    listing.pickup_address ||
    listing.owner_verification?.pickup_address ||
    listing.city;
  const ownerVer = listing.owner_verification;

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

        <div className="flex flex-wrap items-center gap-2">
          {isMyListing && (
            <Link href={`/${listing.owner_slug}/listing/${listing.id}`}>
              <Button type="button" variant="secondary" size="sm">
                <Settings className="h-3.5 w-3.5" />
                {isForSale
                  ? 'Manage Pickup Requests'
                  : 'Manage My Listing & Requests'}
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

      <div className="grid gap-8 lg:grid-cols-[1fr_390px]">
        {/* Left Column: Multi-Photo Gallery, Details, Provider Auth Proof, Specs & Purchase/Rental Section */}
        <div className="min-w-0 space-y-6">
          {(() => {
            const galleryPhotos = (listing.media || [])
              .filter((m) => m.kind === 'photo')
              .slice(0, 4);
            if (galleryPhotos.length === 0 && listing.cover_url) {
              galleryPhotos.push({
                id: `${listing.id}-cover`,
                kind: 'photo',
                url: listing.cover_url,
                caption: listing.title,
              });
            }

            if (galleryPhotos.length === 0) {
              return (
                <div className="overflow-hidden rounded-xl border border-[#1E2633] bg-[#11161F]">
                  <ListingCoverVisual
                    listing={listing}
                    className="aspect-[16/9] sm:aspect-[16/8]"
                  />
                </div>
              );
            }

            const safeIdx = Math.min(activePhotoIdx, galleryPhotos.length - 1);
            const currentPhoto = galleryPhotos[safeIdx];

            return (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-xl border border-[#1E2633] bg-[#0D1118]">
                  <div className="aspect-[16/9] sm:aspect-[16/8] w-full">
                    <CloudinaryPhoto
                      src={currentPhoto.url}
                      alt={currentPhoto.caption || listing.title}
                      width={1200}
                      height={700}
                      loading="eager"
                      className="h-full w-full object-cover"
                    />
                  </div>

                  {galleryPhotos.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Previous photo"
                        onClick={() =>
                          setActivePhotoIdx(
                            (safeIdx - 1 + galleryPhotos.length) %
                              galleryPhotos.length
                          )
                        }
                        className="absolute left-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0A0D12]/80 text-white hover:border-amber-400 cursor-pointer backdrop-blur-sm transition-colors"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="Next photo"
                        onClick={() =>
                          setActivePhotoIdx(
                            (safeIdx + 1) % galleryPhotos.length
                          )
                        }
                        className="absolute right-3 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0A0D12]/80 text-white hover:border-amber-400 cursor-pointer backdrop-blur-sm transition-colors"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <div className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#0A0D12]/80 px-2.5 py-1 font-mono text-xs font-semibold text-white backdrop-blur-sm">
                        <Camera className="h-3.5 w-3.5 text-amber-400" />
                        {safeIdx + 1} / {galleryPhotos.length}
                      </div>
                    </>
                  )}
                </div>

                {galleryPhotos.length > 1 && (
                  <div className="grid grid-cols-4 gap-2.5">
                    {galleryPhotos.map((photo, idx) => (
                      <button
                        key={`${photo.url}-${idx}`}
                        type="button"
                        aria-label={`View photo ${idx + 1}`}
                        onClick={() => setActivePhotoIdx(idx)}
                        className={`relative aspect-[4/3] overflow-hidden rounded-lg border transition-all cursor-pointer ${
                          idx === safeIdx
                            ? 'border-amber-400 ring-2 ring-amber-400/30'
                            : 'border-[#1E2633] opacity-70 hover:opacity-100'
                        }`}
                      >
                        <CloudinaryPhoto
                          src={photo.url}
                          alt={photo.caption || `Photo ${idx + 1}`}
                          width={320}
                          height={240}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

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
                Self-Pickup in {listing.city}
              </span>
              {(listing.verified_until || ownerVer?.verified) && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Verified Provider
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
                {isForSale ? 'Seller' : 'Provider'}:{' '}
                <strong className="text-white">{listing.owner_name}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {listing.rating
                  ? `${listing.rating.toFixed(1)} (${listing.review_count} reviews)`
                  : 'New listing'}
              </span>
            </div>
          </div>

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

          {/* Provider Authentication: About Bio, Pickup Location, Verification Photos & Walkthrough Video */}
          <Card className="p-6 space-y-4 border-[#242E3D]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <UserCheck className="h-5 w-5 text-emerald-400" />
                <h2>Provider Authentication & Self-Pickup Bay</h2>
              </div>
              {ownerVer?.verified && (
                <Badge variant="emerald">Verified Photos & Video</Badge>
              )}
            </div>

            <div className="rounded-lg border border-[#1E2633] bg-[#0A0D12] p-4 space-y-2 text-xs">
              <div className="flex items-start gap-2">
                <MapPin className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-white">
                    Self-Pickup Location (No Delivery)
                  </div>
                  <p className="text-slate-300 mt-0.5">{pickupLocation}</p>
                </div>
              </div>
            </div>

            {ownerVer?.about_bio && (
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-slate-400">
                  About {ownerVer.studio_name || listing.owner_name}
                </h3>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {ownerVer.about_bio}
                </p>
              </div>
            )}

            {ownerVer &&
              (ownerVer.verification_photos.length > 0 ||
                ownerVer.verification_video) && (
                <div className="grid gap-4 sm:grid-cols-2 border-t border-[#1E2633] pt-4">
                  {ownerVer.verification_photos.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                        <Camera className="h-3.5 w-3.5 text-amber-400" />
                        Provider Studio / Bay Photos
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        {ownerVer.verification_photos.slice(0, 4).map((p, i) => (
                          <div
                            key={`${p.url}-${i}`}
                            className="aspect-[4/3] overflow-hidden rounded-lg border border-[#242E3D]"
                          >
                            <CloudinaryPhoto
                              src={p.url}
                              alt={p.caption || `Studio proof ${i + 1}`}
                              width={300}
                              height={225}
                              className="h-full w-full object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {ownerVer.verification_video && (
                    <div className="space-y-2">
                      <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                        <Video className="h-3.5 w-3.5 text-emerald-400" />
                        Provider Walkthrough Video
                      </span>
                      <div className="overflow-hidden rounded-lg border border-[#242E3D] bg-[#070A0E]">
                        {ownerVer.verification_video.url.startsWith('https://') ? (
                          <video
                            src={ownerVer.verification_video.url}
                            controls
                            playsInline
                            className="aspect-video w-full object-cover"
                          />
                        ) : (
                          <div className="p-3 text-xs text-slate-300 flex items-center gap-2">
                            <Video className="h-4 w-4 text-emerald-400 shrink-0" />
                            <span>
                              {ownerVer.verification_video.caption ||
                                'Verified studio walkthrough uploaded'}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
          </Card>

          {isForSale ? (
            <Card className="p-6 space-y-4 border-emerald-500/25">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <PackageCheck className="h-5 w-5 text-emerald-400" />
                <h2>Direct Equipment Purchase · Self-Pickup & Escrow Flow</h2>
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                No calendar or shipping needed. SetHouse holds your online
                payment in escrow until you inspect the serial numbers and pick
                up the gear directly from the seller:
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[#1E2633] bg-[#0A0D12] p-4 space-y-1">
                  <div className="text-xs font-bold text-amber-400">
                    1. Book Request & Pay Online
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Enter your GSTIN (mandatory on first transaction) and pay
                    securely on SetHouse (+2% buyer fee, ₹0 membership).
                  </p>
                </div>
                <div className="rounded-lg border border-[#1E2633] bg-[#0A0D12] p-4 space-y-1">
                  <div className="text-xs font-bold text-emerald-400">
                    2. Picked Up & Settled
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Inspect and pick up at the seller&apos;s location. Once
                    marked Picked Up, escrow releases to the seller and this
                    listing is auto-removed.
                  </p>
                </div>
              </div>
            </Card>
          ) : (
            <Card id="shoot-date-picker" className="p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-amber-400" />
                    Pick Shoot Dates for Self-Pickup
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Pick any available single date or date range across any
                    month. Confirmed bookings are shown in blue.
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

        {/* Right Column: SetHouse Platform Payment Checkout & Self-Pickup Request */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="p-6 space-y-5 border-[#263144] shadow-xl">
            <div className="flex items-baseline justify-between border-b border-[#1E2633] pb-4">
              <div>
                <div className="font-mono text-2xl font-extrabold tabular-nums text-white">
                  {formatINR(listing.price_paise)}
                </div>
                {listing.price_paise !== null && (
                  <div className="text-xs text-slate-400">
                    {isForSale
                      ? 'Purchase price · Self-Pickup'
                      : `Base rate ${PRICE_UNIT_LABELS[listing.price_unit]}`}
                  </div>
                )}
              </div>
              <span className="text-xs font-medium text-emerald-400">
                {isForSale
                  ? 'Self-Pickup Only'
                  : listing.availability_mode === 'until_date' &&
                      listing.available_until
                    ? `Open till ${listing.available_until}`
                    : 'Open for booking'}
              </span>
            </div>

            <form onSubmit={handleOrderSubmit} className="space-y-4">
              {/* Self-Pickup Notice */}
              <div className="rounded-lg border border-[#242E3D] bg-[#0A0D12] p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-amber-400">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  Self-Pickup at Provider Location (No Delivery)
                </div>
                <p className="text-slate-300 leading-relaxed">{pickupLocation}</p>
              </div>

              {!isForSale && (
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
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handlePickDate}
                        className="text-xs font-semibold text-amber-400 hover:underline cursor-pointer"
                      >
                        Pick dates on calendar
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Platform Payment Breakdown (2% Buyer + 2% Provider = 4% Total, Free Membership) */}
              <div className="rounded-lg border border-emerald-500/30 bg-[#0A0D12] p-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                    <CreditCard className="h-3.5 w-3.5" />
                    SetHouse Platform Checkout
                  </span>
                  <span className="font-mono text-[11px] text-slate-400">
                    Membership ₹0
                  </span>
                </div>

                {estimatedBasePaise !== null && breakdown && (
                  <div className="space-y-1.5 border-t border-[#1E2633] pt-2 font-mono tabular-nums">
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="font-sans">
                        {isForSale
                          ? 'Equipment price'
                          : `Rental quote (${shootDays}d)`}
                      </span>
                      <span>{formatINR(breakdown.quote_paise)}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-300">
                      <span className="font-sans">
                        SetHouse buyer fee (2%)
                      </span>
                      <span>+{formatINR(breakdown.hirer_fee_paise)}</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#1E2633] pt-1.5 text-sm font-bold text-white">
                      <span className="font-sans">Total Payable Online</span>
                      <span className="text-emerald-400">
                        {formatINR(breakdown.total_payable_paise)}
                      </span>
                    </div>
                    <p className="font-sans text-[10px] text-slate-500 pt-0.5">
                      4% marketplace fee split evenly: 2% buyer + 2% provider.
                    </p>
                  </div>
                )}
              </div>

              {/* Payment Method Selector */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-slate-300">
                  Pay Through SetHouse
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {PAYMENT_CHANNELS.map((ch) => (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setPaymentChannel(ch.id)}
                      className={`rounded-lg border px-2.5 py-2 text-center transition-colors cursor-pointer ${
                        paymentChannel === ch.id
                          ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                          : 'border-[#242E3D] bg-[#0A0D12] text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-bold">{ch.label}</div>
                      <div className="text-[10px] opacity-80">{ch.hint}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Mandatory GSTIN on First Transaction */}
              {currentUser.gstNumber ? (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <FileCheck2 className="h-3.5 w-3.5 text-emerald-400" />
                    GSTIN verified
                  </span>
                  <span className="font-mono font-bold">
                    {currentUser.gstNumber}
                  </span>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="buyer-gstin"
                    className="mb-1.5 block text-xs font-semibold text-slate-300"
                  >
                    GST Number (GSTIN — Mandatory on first transaction)
                  </label>
                  <Input
                    id="buyer-gstin"
                    required
                    maxLength={15}
                    placeholder="e.g. 27AABCU9603R1ZM"
                    value={buyerGstin}
                    onChange={(e) => {
                      setBuyerGstin(e.target.value.toUpperCase());
                      setBookingError('');
                    }}
                    className="font-mono uppercase"
                  />
                </div>
              )}

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="brief"
                    className="text-xs font-semibold text-slate-300"
                  >
                    {isForSale
                      ? 'Pickup Slot & Inspection Notes'
                      : 'Project Brief & Pickup Notes'}
                  </label>
                </div>
                <Textarea
                  id="brief"
                  rows={3}
                  required
                  placeholder={
                    isForSale
                      ? 'Preferred pickup time at seller bay, technician name for serial check…'
                      : 'Shoot type, call time, pickup window & crew contact…'
                  }
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                />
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
                loadingText={
                  isForSale
                    ? 'Processing platform payment…'
                    : 'Submitting booking & escrow…'
                }
                className="w-full"
              >
                {isForSale
                  ? 'Pay Online & Request Self-Pickup'
                  : 'Pay Online & Request Booking'}
              </Button>

              <p className="text-center text-[11px] text-slate-500 leading-relaxed">
                {isForSale
                  ? 'Payment stays in SetHouse escrow until you pick up at the provider location. Once marked Picked Up, the listing is automatically removed.'
                  : 'Payment stays in SetHouse escrow and releases after shoot completion. Self-pickup at the provider bay.'}
              </p>
            </form>
          </Card>
        </aside>
      </div>
    </div>
  );
}
