'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Star,
  Loader2,
  ExternalLink,
  Settings,
  CheckCircle2,
  CreditCard,
  MapPin,
  FileCheck2,
} from 'lucide-react';
import {
  BookingRecord,
  BookingActionType,
  getStagesForOrderType,
  getStatusLabel,
  formatINR,
  formatDateReadable,
  formatDateTimeReadable,
} from '@/lib/rules';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { useApp } from '@/components/app-provider';

export default function BookingDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id || '';
  const { toast, startLoader, stopLoader } = useApp();

  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const [actionBusy, setActionBusy] = useState<BookingActionType | null>(null);
  const [checklistBusyItem, setChecklistBusyItem] = useState<string | null>(
    null
  );

  const [rating, setRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>('');
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();

    fetch(`/api/bookings/${id}`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error('Order not found');
        return r.json();
      })
      .then((data: BookingRecord) => {
        setBooking(data);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Could not load order.'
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

  async function handleAction(
    action: BookingActionType,
    actorRole: 'customer' | 'provider'
  ) {
    if (!booking) return;
    setError('');
    setActionBusy(action);
    startLoader();

    try {
      const res = await fetch(`/api/bookings/${booking.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          actor_role: actorRole,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not update order.');
      }

      const orderType =
        data.order_type ||
        (data.listing_kind === 'equipment_sale' ? 'purchase' : 'rental');

      setBooking(data);
      toast(
        `Status updated to "${getStatusLabel(data.status, orderType)}"`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed.';
      setError(msg);
      toast(msg, 'error');
    } finally {
      setActionBusy(null);
      stopLoader();
    }
  }

  async function handleToggleChecklist(itemText: string, done: boolean) {
    if (!booking) return;
    setChecklistBusyItem(itemText);
    try {
      const res = await fetch(`/api/bookings/${booking.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'checklist',
          item: itemText,
          done,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not update checklist.');
      }
      setBooking(data);
      toast(
        done ? 'Checklist item marked done' : 'Checklist item reopened',
        'info'
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : 'Could not update checklist.',
        'error'
      );
    } finally {
      setChecklistBusyItem(null);
    }
  }

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!booking) return;
    setSubmittingReview(true);
    startLoader();
    try {
      const res = await fetch(`/api/bookings/${booking.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'review',
          rating,
          comment: reviewComment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not submit review.');
      }
      setBooking(data);
      toast('Review submitted! Thank you.');
    } catch (err) {
      toast(
        err instanceof Error ? err.message : 'Could not submit review.',
        'error'
      );
    } finally {
      setSubmittingReview(false);
      stopLoader();
    }
  }

  if (loading) {
    return (
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (!booking) {
    return (
      <Card className="mx-auto max-w-lg p-10 text-center space-y-4">
        <h1 className="text-xl font-bold text-white">Order not found</h1>
        <p className="text-sm text-slate-400">{error}</p>
        <Link href="/bookings">
          <Button>Back to Bookings</Button>
        </Link>
      </Card>
    );
  }

  const orderType =
    booking.order_type ||
    (booking.listing_kind === 'equipment_sale' ? 'purchase' : 'rental');
  const isPurchase = orderType === 'purchase';
  const stages = getStagesForOrderType(orderType);
  const stageIdx = stages.indexOf(booking.status);
  const ownerListingHref = `/${booking.owner_slug || 'kinogrip-studios'}/listing/${booking.listing_id}`;
  const isFinished = isPurchase
    ? booking.status === 'delivered'
    : booking.status === 'completed';

  const pickupLocation =
    booking.pickup_location || booking.shipping_address || booking.listing_city;
  const totalPaidPaise = booking.total_payable_paise ?? booking.quote_paise;
  const paymentChannelLabel = booking.payment_channel
    ? booking.payment_channel.toUpperCase()
    : 'ONLINE';

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/bookings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Bookings &amp; Orders
        </Link>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono text-slate-500">#{booking.id}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-amber-400">
                {getStatusLabel(booking.status, orderType)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-emerald-400">
                {isPurchase
                  ? 'Equipment Purchase · Self-Pickup'
                  : 'Rental Booking · Self-Pickup'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{booking.listing_city}</span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {booking.listing_title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isPurchase && booking.status === 'delivered' ? (
              <span className="rounded-lg border border-emerald-500/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300">
                Picked Up &amp; Closed from Marketplace
              </span>
            ) : (
              <Link href={`/listing/${booking.listing_id}`}>
                <Button variant="outline" size="sm">
                  View Listing
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </Link>
            )}
          </div>
        </div>

        <p className="mt-1 text-sm text-slate-400">
          {isPurchase ? 'Seller' : 'Provider'}:{' '}
          <strong className="text-slate-200">{booking.provider_name}</strong> ·{' '}
          {isPurchase ? 'Buyer' : 'Hirer'}:{' '}
          <strong className="text-slate-200">{booking.customer_name}</strong>
          {!isPurchase && booking.start_date && (
            <>
              {' '}
              ·{' '}
              <span className="font-mono text-slate-200 tabular-nums">
                {formatDateReadable(booking.start_date)}
                {booking.end_date !== booking.start_date
                  ? ` – ${formatDateReadable(booking.end_date)}`
                  : ''}{' '}
                ({booking.days_count}{' '}
                {booking.days_count === 1 ? 'shoot day' : 'shoot days'})
              </span>
            </>
          )}
        </p>
      </div>

      {/* Stage Progress Tracker */}
      {booking.status !== 'cancelled' && (
        <Card className="p-5">
          <ol
            className={`grid gap-3 ${
              isPurchase ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-5'
            }`}
          >
            {stages.map((st, idx) => {
              const reached = idx <= stageIdx;
              const isCurrent = idx === stageIdx;
              return (
                <li key={st} className="space-y-2">
                  <div
                    className={`h-1.5 rounded-full transition-colors ${
                      reached ? 'bg-emerald-400' : 'bg-[#1E2633]'
                    }`}
                  />
                  <div
                    className={`text-xs ${
                      isCurrent
                        ? 'font-bold text-white'
                        : reached
                          ? 'font-medium text-emerald-400'
                          : 'text-slate-500'
                    }`}
                  >
                    {idx + 1}. {getStatusLabel(st, orderType)}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        {/* Left Column: Self-Pickup, Escrow Details, Brief, Checklist, Timeline, and Review */}
        <div className="space-y-6">
          <Card className="p-6 space-y-3">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <MapPin className="h-4 w-4 text-amber-400" />
              Self-Pickup Location &amp; Platform Payment
            </h2>
            <div className="grid gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-[#1E2633] bg-[#0A0D12] p-3.5 space-y-1">
                <div className="text-slate-400">
                  Self-Pickup at Provider Location
                </div>
                <div className="font-medium text-slate-200">
                  {pickupLocation}
                </div>
              </div>
              <div className="rounded-lg border border-[#1E2633] bg-[#0A0D12] p-3.5 space-y-1">
                <div className="text-slate-400">
                  SetHouse Platform Payment ({paymentChannelLabel})
                </div>
                <div className="font-medium text-emerald-400 flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5" />
                  {booking.payment_status === 'released_to_provider'
                    ? 'Released to Provider'
                    : 'Held Safely in Escrow'}
                </div>
                {booking.payment_ref && (
                  <div className="font-mono text-[11px] text-slate-500">
                    Ref: {booking.payment_ref}
                  </div>
                )}
              </div>
            </div>

            {(booking.buyer_gstin || booking.provider_gstin) && (
              <div className="grid gap-3 sm:grid-cols-2 text-xs pt-1">
                {booking.buyer_gstin && (
                  <div className="rounded-lg border border-[#1E2633] bg-[#0A0D12] px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-slate-400 inline-flex items-center gap-1.5">
                      <FileCheck2 className="h-3.5 w-3.5 text-emerald-400" />
                      Buyer GSTIN
                    </span>
                    <span className="font-mono font-bold text-slate-200">
                      {booking.buyer_gstin}
                    </span>
                  </div>
                )}
                {booking.provider_gstin && (
                  <div className="rounded-lg border border-[#1E2633] bg-[#0A0D12] px-3.5 py-2.5 flex items-center justify-between">
                    <span className="text-slate-400 inline-flex items-center gap-1.5">
                      <FileCheck2 className="h-3.5 w-3.5 text-emerald-400" />
                      Provider GSTIN
                    </span>
                    <span className="font-mono font-bold text-slate-200">
                      {booking.provider_gstin}
                    </span>
                  </div>
                )}
              </div>
            )}

            {booking.dispatch_note && (
              <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-sky-200">
                <strong>Provider Pickup Note:</strong> {booking.dispatch_note}
              </div>
            )}
          </Card>

          <Card className="p-6 space-y-2">
            <h2 className="text-sm font-bold text-white">
              {isPurchase
                ? 'Buyer Pickup Slot & Inspection Notes'
                : 'Project Brief & Pickup Notes'}
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {booking.brief}
            </p>
          </Card>

          {booking.checklist &&
            booking.checklist.length > 0 &&
            booking.status !== 'cancelled' && (
              <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">
                    {isPurchase
                      ? 'Self-Pickup & Escrow Handover Checklist'
                      : 'Production & Pickup Checklist'}
                  </h2>
                  <span className="text-xs text-slate-400 tabular-nums">
                    {booking.checklist.filter((c) => c.done).length}/
                    {booking.checklist.length} completed
                  </span>
                </div>

                <ul className="space-y-2.5">
                  {booking.checklist.map((c) => {
                    const isBusy = checklistBusyItem === c.item;
                    return (
                      <li key={c.item}>
                        <label className="flex items-center gap-3 rounded-lg border border-[#1E2633] bg-[#0A0D12] px-3.5 py-2.5 text-sm cursor-pointer hover:border-slate-700 transition-colors">
                          {isBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin text-amber-400 shrink-0" />
                          ) : (
                            <input
                              type="checkbox"
                              checked={c.done}
                              onChange={(e) =>
                                handleToggleChecklist(c.item, e.target.checked)
                              }
                              className="h-4 w-4 rounded accent-emerald-500 shrink-0"
                            />
                          )}
                          <span
                            className={
                              c.done
                                ? 'text-slate-500 line-through'
                                : 'text-slate-200'
                            }
                          >
                            {c.item}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}

          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-bold text-white">
              {isPurchase ? 'Purchase Order Timeline' : 'Booking Timeline'}
            </h2>
            <ol className="space-y-4 border-l border-[#242E3D] pl-5">
              {booking.events.map((ev, idx) => (
                <li key={idx} className="relative space-y-1">
                  <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-4 ring-[#11161F]" />
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-white">
                      {getStatusLabel(ev.to, orderType)}
                    </span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-300">{ev.by_name}</span>
                    <span className="text-slate-500">·</span>
                    <span className="font-mono text-slate-400 tabular-nums">
                      {formatDateTimeReadable(ev.at)}
                    </span>
                  </div>
                  {ev.note && (
                    <p className="text-xs text-slate-400 bg-[#0A0D12] border border-[#1E2633] rounded-lg px-3 py-2 mt-1">
                      {ev.note}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </Card>

          {isFinished && (
            <Card className="p-6 space-y-4">
              {booking.review ? (
                <div className="space-y-2">
                  <h2 className="text-sm font-bold text-white">
                    Verified Order Review
                  </h2>
                  <div className="flex items-center gap-1 text-amber-400">
                    {Array.from({ length: booking.review.rating }).map(
                      (_, i) => (
                        <Star key={i} className="h-4 w-4 fill-amber-400" />
                      )
                    )}
                  </div>
                  {booking.review.comment && (
                    <p className="text-sm text-slate-300">
                      {booking.review.comment}
                    </p>
                  )}
                </div>
              ) : (
                <form onSubmit={handleReviewSubmit} className="space-y-4">
                  <h2 className="text-sm font-bold text-white">
                    {isPurchase
                      ? 'Rate this Equipment Purchase'
                      : 'Rate this Completed Shoot Booking'}
                  </h2>
                  <div
                    className="flex items-center gap-1.5"
                    role="radiogroup"
                    aria-label="Rating"
                  >
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        role="radio"
                        aria-checked={rating === star}
                        aria-label={`${star} stars`}
                        onClick={() => setRating(star)}
                        className="p-1 cursor-pointer transition-transform hover:scale-110"
                      >
                        <Star
                          className={`h-6 w-6 ${
                            star <= rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-600'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <Textarea
                    rows={3}
                    placeholder="How was the equipment condition, studio pickup experience, and verification match?"
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                  />
                  <Button
                    type="submit"
                    loading={submittingReview}
                    loadingText="Submitting review…"
                  >
                    Submit Review
                  </Button>
                </form>
              )}
            </Card>
          )}
        </div>

        {/* Right Column: Marketplace Fee Receipt & Status Actions */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-white">
                {isPurchase ? 'Purchase Receipt' : 'Booking Receipt'}
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                Membership ₹0
              </span>
            </div>

            <dl className="space-y-2 text-xs font-mono tabular-nums">
              <div className="flex items-center justify-between">
                <dt className="font-sans text-slate-400">Current Stage</dt>
                <dd className="font-sans text-sm font-bold text-amber-400">
                  {getStatusLabel(booking.status, orderType)}
                </dd>
              </div>

              <div className="flex items-center justify-between border-t border-[#1E2633] pt-2">
                <dt className="font-sans text-slate-400">Base Quote</dt>
                <dd className="text-slate-200">
                  {formatINR(booking.quote_paise)}
                </dd>
              </div>

              {booking.hirer_fee_paise !== undefined &&
                booking.hirer_fee_paise !== null && (
                  <div className="flex items-center justify-between">
                    <dt className="font-sans text-slate-400">
                      Buyer / Hirer Fee (2%)
                    </dt>
                    <dd className="text-slate-300">
                      +{formatINR(booking.hirer_fee_paise)}
                    </dd>
                  </div>
                )}

              <div className="flex items-center justify-between border-t border-[#1E2633] pt-2">
                <dt className="font-sans text-slate-300 font-semibold">
                  Total Paid Online
                </dt>
                <dd className="text-sm font-bold text-emerald-400">
                  {formatINR(totalPaidPaise)}
                </dd>
              </div>

              {booking.provider_fee_paise !== undefined &&
                booking.provider_fee_paise !== null && (
                  <div className="flex items-center justify-between pt-1 text-slate-400">
                    <dt className="font-sans">Provider Fee (2%)</dt>
                    <dd>-{formatINR(booking.provider_fee_paise)}</dd>
                  </div>
                )}

              {booking.provider_net_paise !== null && (
                <div className="flex items-center justify-between text-slate-300">
                  <dt className="font-sans">Provider Net Payout</dt>
                  <dd className="font-bold text-white">
                    {formatINR(booking.provider_net_paise)}
                  </dd>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[#1E2633] pt-2">
                <dt className="font-sans text-slate-400">
                  {isPurchase ? 'Fulfillment' : 'Shoot Duration'}
                </dt>
                <dd className="text-slate-200">
                  {isPurchase
                    ? 'Self-Pickup (No calendar)'
                    : `${booking.days_count} ${
                        booking.days_count === 1 ? 'day' : 'days'
                      } · Self-Pickup`}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-6 space-y-4 border-amber-500/30">
            <h2 className="text-sm font-bold text-white">Status &amp; Actions</h2>

            {isPurchase ? (
              <>
                {booking.status === 'requested' && (
                  <div className="space-y-3 text-xs text-slate-300">
                    <p className="leading-relaxed">
                      Payment is held safely in SetHouse escrow. Visit the
                      seller&apos;s bay at <strong>{pickupLocation}</strong> to
                      inspect serial numbers and complete self-pickup.
                    </p>
                    <Link href={ownerListingHref} className="block">
                      <Button
                        type="button"
                        variant="default"
                        className="w-full"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        Open Seller Bay Page to Mark Picked Up
                      </Button>
                    </Link>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={actionBusy === 'cancel'}
                      loadingText="Cancelling…"
                      onClick={() => handleAction('cancel', 'customer')}
                      className="w-full"
                    >
                      Cancel Purchase Request
                    </Button>
                  </div>
                )}

                {booking.status === 'delivered' && (
                  <p className="text-xs text-emerald-400 font-medium leading-relaxed">
                    ✓ Picked Up &amp; SetHouse escrow released to seller. The
                    marketplace listing has been automatically removed.
                  </p>
                )}

                {booking.status === 'cancelled' && (
                  <p className="text-xs text-slate-500">
                    This purchase request was cancelled.
                  </p>
                )}
              </>
            ) : (
              <>
                {booking.status === 'requested' && (
                  <div className="space-y-3 text-xs text-slate-300">
                    <p className="leading-relaxed">
                      Your platform-paid booking request has been sent. The
                      provider confirms requests and self-pickup handover from
                      their owner listing page.
                    </p>
                    <Link href={ownerListingHref} className="block">
                      <Button
                        type="button"
                        variant="default"
                        className="w-full"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        Open Provider Listing Page to Confirm
                      </Button>
                    </Link>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      loading={actionBusy === 'cancel'}
                      loadingText="Cancelling…"
                      onClick={() => handleAction('cancel', 'customer')}
                      className="w-full"
                    >
                      Cancel My Request
                    </Button>
                  </div>
                )}

                {booking.status === 'accepted_confirmed' && (
                  <div className="space-y-3 text-xs text-slate-300">
                    <p className="text-emerald-400 font-medium">
                      ✓ Accepted &amp; Confirmed — Shoot dates are locked on the
                      listing calendar.
                    </p>
                    <p className="leading-relaxed">
                      Next step: Pick up at{' '}
                      <strong>{pickupLocation}</strong>. Provider marks{' '}
                      <strong>Picked Up</strong> on their listing page at
                      handover.
                    </p>
                    <Link href={ownerListingHref} className="block">
                      <Button
                        type="button"
                        variant="secondary"
                        className="w-full"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        Go to Provider Listing Page
                      </Button>
                    </Link>
                  </div>
                )}

                {booking.status === 'delivered' && (
                  <div className="space-y-3 text-xs text-slate-300">
                    <p className="text-sky-400 font-medium">
                      ✓ Picked Up — Ready for shoot dates ({booking.start_date}).
                      Automatically moves to In Progress during shoot dates and
                      Completed after {booking.end_date}.
                    </p>
                    <Link href={ownerListingHref} className="block">
                      <Button
                        type="button"
                        variant="secondary"
                        className="w-full"
                      >
                        <Settings className="h-3.5 w-3.5" />
                        Go to Provider Listing Page
                      </Button>
                    </Link>
                  </div>
                )}

                {booking.status === 'in_progress' && (
                  <div className="space-y-3 text-xs text-slate-300">
                    <p className="text-amber-300 font-medium">
                      Shoot dates currently In Progress ({booking.start_date} –{' '}
                      {booking.end_date}). Automatically marks Completion and
                      releases payout after {booking.end_date}.
                    </p>
                    <Button
                      type="button"
                      variant="teal"
                      loading={actionBusy === 'complete'}
                      loadingText="Completing…"
                      onClick={() => handleAction('complete', 'customer')}
                      className="w-full"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Mark Completion (Release Payout)
                    </Button>
                  </div>
                )}

                {booking.status === 'completed' && (
                  <p className="text-xs text-emerald-400 font-medium">
                    ✓ Booking Completed &amp; SetHouse escrow released.
                  </p>
                )}

                {booking.status === 'cancelled' && (
                  <p className="text-xs text-slate-500">
                    This booking request was cancelled.
                  </p>
                )}
              </>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
