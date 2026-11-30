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
} from 'lucide-react';
import {
  BookingRecord,
  BookingActionType,
  BOOKING_STAGES,
  BOOKING_STATUS_LABELS,
  formatINR,
} from '@/lib/rules';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { useApp } from '@/components/app-provider';

function formatDateReadable(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDateTimeReadable(isoStr: string): string {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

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
    fetch(`/api/bookings/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error('Booking not found');
        return r.json();
      })
      .then((data: BookingRecord) => {
        setBooking(data);
      })
      .catch((err) => {
        setError(err.message || 'Could not load booking.');
      })
      .finally(() => {
        setLoading(false);
        stopLoader();
      });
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
        throw new Error(data.detail || 'Could not update booking.');
      }

      setBooking(data);
      toast(
        `Booking status updated to "${BOOKING_STATUS_LABELS[data.status as keyof typeof BOOKING_STATUS_LABELS]}"`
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
      if (res.ok) {
        const updated = await res.json();
        setBooking(updated);
        toast(
          done ? 'Checklist item marked done' : 'Checklist item reopened',
          'info'
        );
      }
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
      if (res.ok) {
        const updated = await res.json();
        setBooking(updated);
        toast('Review submitted! Thank you.');
      }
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
        <h1 className="text-xl font-bold text-white">Booking not found</h1>
        <p className="text-sm text-slate-400">{error}</p>
        <Link href="/bookings">
          <Button>Back to Bookings</Button>
        </Link>
      </Card>
    );
  }

  const stageIdx = BOOKING_STAGES.indexOf(booking.status);
  const ownerListingHref = `/${booking.owner_slug || 'kinogrip-studios'}/listing/${booking.listing_id}`;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/bookings"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Bookings
        </Link>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono text-slate-500">#{booking.id}</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-amber-400">
                {BOOKING_STATUS_LABELS[booking.status]}
              </span>
              <span aria-hidden="true">·</span>
              <span>{booking.listing_city}</span>
            </div>

            <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
              {booking.listing_title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/listing/${booking.listing_id}`}>
              <Button variant="outline" size="sm">
                View Listing
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </div>

        <p className="mt-1 text-sm text-slate-400">
          Provider: <strong className="text-slate-200">{booking.provider_name}</strong>{' '}
          · Hirer: <strong className="text-slate-200">{booking.customer_name}</strong>{' '}
          ·{' '}
          <span className="font-mono text-slate-200 tabular-nums">
            {formatDateReadable(booking.start_date)}
            {booking.end_date !== booking.start_date
              ? ` – ${formatDateReadable(booking.end_date)}`
              : ''}{' '}
            ({booking.days_count}{' '}
            {booking.days_count === 1 ? 'shoot day' : 'shoot days'})
          </span>
        </p>
      </div>

      {/* 5-Stage Simplified Progress Tracker */}
      {booking.status !== 'cancelled' && (
        <Card className="p-5">
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {BOOKING_STAGES.map((st, idx) => {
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
                    {idx + 1}. {BOOKING_STATUS_LABELS[st]}
                  </div>
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        {/* Left Column: Brief, Service Checklist, Timeline, and Review */}
        <div className="space-y-6">
          <Card className="p-6 space-y-2">
            <h2 className="text-sm font-bold text-white">
              Project Brief & Call Sheet Notes
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-300">
              {booking.brief}
            </p>
          </Card>

          {/* Service Checklist */}
          {booking.checklist &&
            booking.checklist.length > 0 &&
            booking.status !== 'cancelled' && (
              <Card className="p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-white">
                    Production & Handover Checklist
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

          {/* Chronological Timeline */}
          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-bold text-white">Booking Timeline</h2>
            <ol className="space-y-4 border-l border-[#242E3D] pl-5">
              {booking.events.map((ev, idx) => (
                <li key={idx} className="relative space-y-1">
                  <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-4 ring-[#11161F]" />
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-white">
                      {BOOKING_STATUS_LABELS[ev.to]}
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

          {/* Post-Completion Rating & Review */}
          {booking.status === 'completed' && (
            <Card className="p-6 space-y-4">
              {booking.review ? (
                <div className="space-y-2">
                  <h2 className="text-sm font-bold text-white">
                    Verified Booking Review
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
                    Rate this Completed Shoot Booking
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
                    placeholder="How was the equipment condition, punctuality, or studio floor support?"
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

        {/* Right Column: Quote Summary & Status Info */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card className="p-6 space-y-4">
            <h2 className="text-sm font-bold text-white">Booking Summary</h2>

            <dl className="space-y-2 text-xs font-mono tabular-nums">
              <div className="flex items-center justify-between">
                <dt className="font-sans text-slate-400">Current Stage</dt>
                <dd className="font-sans text-sm font-bold text-amber-400">
                  {BOOKING_STATUS_LABELS[booking.status]}
                </dd>
              </div>

              <div className="flex items-center justify-between">
                <dt className="font-sans text-slate-400">Estimated Total</dt>
                <dd className="text-sm font-bold text-white">
                  {formatINR(booking.quote_paise)}
                </dd>
              </div>

              <div className="flex items-center justify-between">
                <dt className="font-sans text-slate-400">Shoot Duration</dt>
                <dd className="text-slate-200">
                  {booking.days_count}{' '}
                  {booking.days_count === 1 ? 'day' : 'days'}
                </dd>
              </div>
            </dl>
          </Card>

          <Card className="p-6 space-y-4 border-amber-500/30">
            <h2 className="text-sm font-bold text-white">
              Status & Actions
            </h2>

            {booking.status === 'requested' && (
              <div className="space-y-3 text-xs text-slate-300">
                <p className="leading-relaxed">
                  Your booking request has been sent. The provider confirms
                  requests and updates delivery from their owner listing page.
                </p>
                <Link href={ownerListingHref} className="block">
                  <Button type="button" variant="default" className="w-full">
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
                  ✓ Accepted & Confirmed — Shoot dates are locked on the listing
                  calendar.
                </p>
                <p className="leading-relaxed">
                  Next step: Provider updates status to <strong>Delivered</strong>{' '}
                  on their listing page when equipment or access is handed over.
                </p>
                <Link href={ownerListingHref} className="block">
                  <Button type="button" variant="secondary" className="w-full">
                    <Settings className="h-3.5 w-3.5" />
                    Go to Provider Listing Page
                  </Button>
                </Link>
              </div>
            )}

            {booking.status === 'delivered' && (
              <div className="space-y-3 text-xs text-slate-300">
                <p className="text-sky-400 font-medium">
                  ✓ Delivered — Ready for shoot dates ({booking.start_date}).
                </p>
                <Link href={ownerListingHref} className="block">
                  <Button type="button" variant="secondary" className="w-full">
                    <Settings className="h-3.5 w-3.5" />
                    Go to Provider Listing Page
                  </Button>
                </Link>
              </div>
            )}

            {booking.status === 'in_progress' && (
              <div className="space-y-3 text-xs text-slate-300">
                <p className="text-amber-300 font-medium">
                  Shoot dates currently In Progress.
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
                  Mark Completion (Date Ended)
                </Button>
              </div>
            )}

            {booking.status === 'completed' && (
              <p className="text-xs text-emerald-400 font-medium">
                ✓ Booking Completed.
              </p>
            )}

            {booking.status === 'cancelled' && (
              <p className="text-xs text-slate-500">
                This booking request was cancelled.
              </p>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
