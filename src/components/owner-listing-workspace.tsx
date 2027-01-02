'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  ShieldCheck,
  Trash2,
  PlayCircle,
  CreditCard,
  PackageCheck,
  Pencil,
  X,
  Info,
  AlertTriangle,
  FileCheck2,
} from 'lucide-react';
import {
  ListingRecord,
  BookingRecord,
  BookingActionType,
  AvailabilityMode,
  getStagesForOrderType,
  getStatusLabel,
  formatINR,
  formatDateReadable,
  toLocalISODate,
  validateGSTIN,
} from '@/lib/rules';
import { PRICE_UNIT_LABELS } from '@/lib/taxonomy';
import { ListingCoverVisual } from '@/components/listing-card';
import { AvailabilityCalendar } from '@/components/availability-calendar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import { useApp } from '@/components/app-provider';

export function OwnerListingWorkspace({ listingId }: { listingId: string }) {
  const router = useRouter();
  const { toast, startLoader, stopLoader, currentUser, refreshProfile } =
    useApp();

  const [listing, setListing] = useState<ListingRecord | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [dispatchNotes, setDispatchNotes] = useState<Record<string, string>>(
    {}
  );
  const [soldOrderInfo, setSoldOrderInfo] = useState<{
    orderId: string;
    buyerName: string;
    title: string;
    netPaise: number | null;
  } | null>(null);

  const [pendingGstAction, setPendingGstAction] = useState<{
    booking: BookingRecord;
    action: BookingActionType;
  } | null>(null);
  const [providerGstinInput, setProviderGstinInput] = useState<string>(
    currentUser.gstNumber || ''
  );
  const [gstDialogError, setGstDialogError] = useState<string>('');

  const [savingWindow, setSavingWindow] = useState<boolean>(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);

  useEffect(() => {
    if (!listingId) return;
    const controller = new AbortController();

    fetch(`/api/listings/${listingId}`, { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw new Error('Listing not found');
        return r.json();
      })
      .then((data) => {
        setListing(data.listing);
        setBookings(data.bookings || []);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error ? err.message : 'Could not load listing'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
          stopLoader();
        }
      });

    return () => controller.abort();
  }, [listingId, stopLoader]);

  async function handleToggleBlockDate(dateStr: string, blocked: boolean) {
    if (!listing) return;
    try {
      const res = await fetch(`/api/listings/${listing.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'toggle_availability',
          date: dateStr,
          blocked,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not update calendar date.');
      }
      setListing({
        ...listing,
        blocked_dates: data.blocked_dates,
        booked_dates: data.booked_dates,
      });
      toast(
        blocked
          ? `Marked ${dateStr} as unavailable`
          : `Marked ${dateStr} as available again`,
        'info'
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : 'Calendar update failed',
        'error'
      );
    }
  }

  async function handleAvailabilityWindowChange(
    nextMode: AvailabilityMode,
    nextUntil: string | null
  ) {
    if (!listing) return;
    const fallbackUntil =
      nextUntil ||
      listing.available_until ||
      (() => {
        const d = new Date();
        d.setDate(d.getDate() + 90);
        return toLocalISODate(d);
      })();

    setSavingWindow(true);
    try {
      const res = await fetch(`/api/listings/${listing.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'update_availability_window',
          availability_mode: nextMode,
          available_until: nextMode === 'until_date' ? fallbackUntil : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not update schedule.');
      }
      setListing(data.listing);
      toast(
        nextMode === 'always'
          ? 'Listing set to Available All the Time'
          : `Listing available till ${data.listing.available_until}`,
        'info'
      );
    } catch (err) {
      toast(
        err instanceof Error ? err.message : 'Could not update schedule.',
        'error'
      );
    } finally {
      setSavingWindow(false);
    }
  }

  async function executeBookingAction(
    booking: BookingRecord,
    action: BookingActionType,
    explicitProviderGst?: string
  ) {
    setBusyBookingId(`${booking.id}-${action}`);
    startLoader();
    try {
      const quoteRupees =
        booking.quote_paise !== null
          ? Math.round(booking.quote_paise / 100)
          : listing?.price_paise
            ? booking.order_type === 'purchase'
              ? Math.round(listing.price_paise / 100)
              : Math.round((listing.price_paise * booking.days_count) / 100)
            : 15000;

      const dispatchNote = dispatchNotes[booking.id]?.trim() || undefined;

      const res = await fetch(`/api/bookings/${booking.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          quote_rupees: quoteRupees,
          dispatch_note: dispatchNote,
          provider_gstin: explicitProviderGst,
          actor_role: 'provider',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to update order');
      }

      if (explicitProviderGst) {
        refreshProfile();
      }
      setPendingGstAction(null);
      setGstDialogError('');

      if (data.listingAutoRemoved) {
        setSoldOrderInfo({
          orderId: data.id,
          buyerName: data.customer_name,
          title: listing?.title || data.listing_title,
          netPaise: data.provider_net_paise ?? null,
        });
        toast(
          `Order #${booking.id} Picked Up & settled! Listing has been automatically removed.`
        );
        return;
      }

      setBookings((prev) =>
        prev.map((b) => (b.id === booking.id ? data : b))
      );
      if (data.listing) {
        setListing(data.listing);
      }

      const orderType =
        data.order_type ||
        (listing?.kind === 'equipment_sale' ? 'purchase' : 'rental');

      if (action === 'accept_confirm') {
        toast(
          `Confirmed booking #${booking.id}! Calendar updated with booked dates (${booking.start_date} to ${booking.end_date}).`
        );
      } else {
        toast(
          `Order #${booking.id} updated to "${getStatusLabel(data.status, orderType)}"`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Action failed';
      toast(msg, 'error');
    } finally {
      setBusyBookingId(null);
      stopLoader();
    }
  }

  function handleBookingAction(
    booking: BookingRecord,
    action: BookingActionType
  ) {
    const needsGst =
      (action === 'accept_confirm' || action === 'deliver') &&
      !currentUser.gstNumber &&
      !booking.provider_gstin;

    if (needsGst) {
      setGstDialogError('');
      setProviderGstinInput(currentUser.gstNumber || '');
      setPendingGstAction({ booking, action });
      return;
    }

    void executeBookingAction(
      booking,
      action,
      currentUser.gstNumber || booking.provider_gstin || undefined
    );
  }

  async function handleConfirmGstAndExecute(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingGstAction) return;
    const gstCheck = validateGSTIN(providerGstinInput);
    if (!gstCheck.valid) {
      setGstDialogError(
        gstCheck.error || 'Enter a valid 15-character GSTIN to continue.'
      );
      return;
    }
    await executeBookingAction(
      pendingGstAction.booking,
      pendingGstAction.action,
      gstCheck.value
    );
  }

  async function handleRemoveListing() {
    if (!listing) return;
    setDeleting(true);
    startLoader();
    try {
      const res = await fetch(`/api/listings/${listing.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || 'Could not remove listing');
      }
      setDeleteDialogOpen(false);
      toast('Listing and associated photos removed.');
      router.push('/account');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed';
      toast(msg, 'error');
      setDeleting(false);
      stopLoader();
    }
  }

  if (soldOrderInfo) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center space-y-5 border-emerald-500/40">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400">
          <PackageCheck className="h-6 w-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-extrabold text-white">
            Equipment Picked Up & Sold — Listing Automatically Removed
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            <strong>{soldOrderInfo.title}</strong> was marked{' '}
            <strong className="text-emerald-400">Picked Up &amp; Settled</strong>{' '}
            with <strong>{soldOrderInfo.buyerName}</strong>. SetHouse platform
            escrow payout
            {soldOrderInfo.netPaise !== null
              ? ` (${formatINR(soldOrderInfo.netPaise)} net after 2% provider fee)`
              : ''}{' '}
            is released and the listing has been automatically removed.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link href={`/bookings/${soldOrderInfo.orderId}`}>
            <Button variant="teal">
              View Completed Order #{soldOrderInfo.orderId}
            </Button>
          </Link>
          <Link href="/account">
            <Button variant="outline">Back to My Account</Button>
          </Link>
        </div>
      </Card>
    );
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-36 w-full rounded-xl" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-96 w-full rounded-xl" />
          <Skeleton className="h-96 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (error || !listing) {
    return (
      <Card className="mx-auto max-w-lg p-10 text-center space-y-4">
        <h1 className="text-xl font-bold text-white">Listing not found</h1>
        <p className="text-sm text-slate-400">
          {error || 'This listing may have already been sold or removed.'}
        </p>
        <Link href="/account">
          <Button>Back to My Account</Button>
        </Link>
      </Card>
    );
  }

  const isPurchaseListing = listing.kind === 'equipment_sale';
  const pendingRequestsCount = bookings.filter(
    (b) => b.status === 'requested'
  ).length;

  return (
    <div className="space-y-8">
      {/* Provider Mandatory First-Transaction GSTIN Dialog */}
      <Dialog
        open={Boolean(pendingGstAction)}
        onOpenChange={(open) => {
          if (!open) {
            setPendingGstAction(null);
            setGstDialogError('');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileCheck2 className="h-5 w-5 text-amber-400" />
              GST Number Required (First Transaction)
            </DialogTitle>
            <DialogDescription className="pt-1">
              Enter your 15-character GSTIN to confirm or hand over your first
              SetHouse marketplace transaction. It is saved on your provider
              profile for all future orders.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmGstAndExecute} className="space-y-4">
            <div>
              <label
                htmlFor="provider-gstin-modal"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Provider GSTIN
              </label>
              <Input
                id="provider-gstin-modal"
                required
                maxLength={15}
                value={providerGstinInput}
                onChange={(e) => {
                  setProviderGstinInput(e.target.value.toUpperCase());
                  setGstDialogError('');
                }}
                placeholder="e.g. 27AABCU9603R1ZM"
                className="font-mono uppercase"
              />
              {gstDialogError && (
                <p role="alert" className="mt-1.5 text-xs text-rose-300">
                  {gstDialogError}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPendingGstAction(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                loading={busyBookingId !== null}
                loadingText="Confirming…"
              >
                Save GSTIN & Proceed
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Top Breadcrumb & Owner Actions Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/account"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to My Account & Listings
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/listings/${listing.id}/edit`}>
            <Button variant="secondary" size="sm">
              <Pencil className="h-3.5 w-3.5" />
              Edit Photos & Details
            </Button>
          </Link>

          <Link href={`/listing/${listing.id}`}>
            <Button variant="outline" size="sm">
              Public Explore View
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>

          <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
            <DialogTrigger asChild>
              <Button type="button" variant="destructive" size="sm">
                <Trash2 className="h-3.5 w-3.5" />
                Remove My Listing
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <div className="flex items-center gap-2.5 text-rose-400">
                  <AlertTriangle className="h-5 w-5 shrink-0" />
                  <DialogTitle>Remove Listing Permanently?</DialogTitle>
                </div>
                <DialogDescription className="pt-1">
                  This permanently deletes{' '}
                  <strong className="text-slate-200">{listing.title}</strong>,
                  its uploaded Cloudinary photos, and any associated pending
                  requests. This action cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter className="pt-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={deleting}
                  onClick={() => setDeleteDialogOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  loading={deleting}
                  loadingText="Removing…"
                  onClick={handleRemoveListing}
                >
                  <Trash2 className="h-4 w-4" />
                  Confirm Remove
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Owner Listing Header Card */}
      <Card className="p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="h-28 w-full sm:w-44 shrink-0 overflow-hidden rounded-xl border border-[#242E3D]">
            <ListingCoverVisual listing={listing} className="h-full w-full" />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <Badge variant="default">
                Owner Workspace · /{listing.owner_slug}/listing
              </Badge>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-slate-200">
                {listing.category_label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                Self-Pickup: {listing.pickup_address || listing.city}
              </span>
              {listing.verified_until && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                </>
              )}
            </div>

            <h1 className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              {listing.title}
            </h1>

            <p className="line-clamp-2 text-sm text-slate-400">
              {listing.description}
            </p>
          </div>

          <div className="flex flex-row items-center justify-between border-t border-[#1E2633] pt-3 sm:flex-col sm:items-end sm:border-0 sm:pt-0 shrink-0">
            <div className="font-mono text-xl font-extrabold text-white tabular-nums">
              {formatINR(listing.price_paise)}
            </div>
            {listing.price_paise !== null && (
              <div className="text-xs text-slate-400">
                {isPurchaseListing
                  ? 'Self-Pickup · Platform Pay'
                  : PRICE_UNIT_LABELS[listing.price_unit]}
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* Main Workspace: Purchase Self-Pickup (No Calendar) OR Rental Bookings + Calendar */}
      <div className="grid gap-8 lg:grid-cols-12">
        <section
          className={`space-y-4 ${
            isPurchaseListing ? 'lg:col-span-8' : 'lg:col-span-6'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                {isPurchaseListing
                  ? 'Equipment Pickup Requests'
                  : 'Booking Requests for This Listing'}
                {pendingRequestsCount > 0 && (
                  <Badge variant="default">
                    {pendingRequestsCount} Pending
                  </Badge>
                )}
              </h2>
              <p className="text-xs text-slate-400">
                {isPurchaseListing
                  ? 'Buyers pay online to SetHouse escrow and inspect/pick up at your bay. Mark Picked Up after handover to release payout (minus 2% provider fee) and auto-remove this listing.'
                  : 'Accept & confirm requests to lock dates on the calendar, log self-pickup handover notes, and track auto-completion after shoot dates end.'}
              </p>
            </div>
          </div>

          {bookings.length === 0 ? (
            <Card className="p-8 text-center space-y-2">
              <Clock className="mx-auto h-8 w-8 text-slate-500" />
              <h3 className="text-sm font-bold text-white">
                {isPurchaseListing
                  ? 'No pickup purchase requests yet'
                  : 'No booking requests for this listing yet'}
              </h3>
              <p className="text-xs text-slate-400">
                {isPurchaseListing
                  ? 'When buyers pay online for self-pickup on Explore, their order and GST details will appear here.'
                  : 'When hirers request shoot dates on Explore, their platform-paid requests will appear right here.'}
              </p>
            </Card>
          ) : (
            <div className="space-y-4">
              {bookings.map((b) => {
                const orderType =
                  b.order_type || (isPurchaseListing ? 'purchase' : 'rental');
                const stages = getStagesForOrderType(orderType);
                const stageIdx = stages.indexOf(b.status);

                return (
                  <motion.div
                    key={b.id}
                    layout
                    className="rounded-xl border border-[#242E3D] bg-[#11161F] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-slate-400">
                            #{b.id}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-bold ${
                              b.status === 'requested'
                                ? 'text-amber-400'
                                : b.status === 'cancelled'
                                  ? 'text-rose-400'
                                  : 'text-emerald-400'
                            }`}
                          >
                            {getStatusLabel(b.status, orderType)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-emerald-400 font-medium">
                            <CreditCard className="h-3 w-3" />
                            {b.payment_status === 'released_to_provider'
                              ? 'Payout Released'
                              : 'Paid in SetHouse Escrow'}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-white">
                          {orderType === 'purchase' ? 'Buyer' : 'Hirer'}:{' '}
                          {b.customer_name}
                        </h3>
                        <p className="text-xs text-amber-300">
                          Self-Pickup Bay:{' '}
                          <span className="text-slate-200">
                            {b.pickup_location ||
                              listing.pickup_address ||
                              b.listing_city}
                          </span>
                        </p>
                        {orderType !== 'purchase' && (
                          <p className="font-mono text-xs text-slate-300 tabular-nums">
                            Shoot Dates: {formatDateReadable(b.start_date)}
                            {b.end_date !== b.start_date
                              ? ` → ${formatDateReadable(b.end_date)}`
                              : ''}{' '}
                            ({b.days_count}{' '}
                            {b.days_count === 1 ? 'day' : 'days'})
                          </p>
                        )}
                        {b.buyer_gstin && (
                          <p className="font-mono text-[11px] text-slate-400">
                            Buyer GSTIN: {b.buyer_gstin}
                          </p>
                        )}
                      </div>

                      <div className="text-right space-y-0.5">
                        <div className="font-mono text-sm font-bold text-white tabular-nums">
                          {formatINR(b.quote_paise)}
                        </div>
                        {b.provider_net_paise !== null && (
                          <div className="font-mono text-[11px] text-emerald-400 tabular-nums">
                            Your Net (after 2% fee):{' '}
                            {formatINR(b.provider_net_paise)}
                          </div>
                        )}
                        <Link
                          href={`/bookings/${b.id}`}
                          className="block text-xs text-slate-400 hover:text-amber-400 underline"
                        >
                          {orderType === 'purchase'
                            ? 'Order receipt'
                            : 'Booking receipt'}
                        </Link>
                      </div>
                    </div>

                    <p className="rounded-lg border border-[#1E2633] bg-[#0A0D12] p-3 text-xs text-slate-300 leading-relaxed">
                      {b.brief}
                    </p>

                    {b.dispatch_note && (
                      <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                        <strong>Pickup Handover Note:</strong> {b.dispatch_note}
                      </div>
                    )}

                    {/* Stage Progress Bar */}
                    {b.status !== 'cancelled' && (
                      <ol
                        className={`grid gap-1.5 pt-1 ${
                          orderType === 'purchase'
                            ? 'grid-cols-2'
                            : 'grid-cols-5'
                        }`}
                      >
                        {stages.map((st, idx) => {
                          const reached = idx <= stageIdx;
                          const isCurrent = idx === stageIdx;
                          return (
                            <li key={st} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full ${
                                  reached ? 'bg-emerald-400' : 'bg-[#1E2633]'
                                }`}
                              />
                              <div
                                className={`text-[10px] leading-tight ${
                                  isCurrent
                                    ? 'font-bold text-white'
                                    : reached
                                      ? 'font-medium text-emerald-400'
                                      : 'text-slate-500'
                                }`}
                              >
                                {getStatusLabel(st, orderType)}
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    )}

                    {/* Optional Handover / Serial Verification Note before Pickup */}
                    {((orderType === 'purchase' && b.status === 'requested') ||
                      (orderType === 'rental' &&
                        b.status === 'accepted_confirmed')) && (
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`dispatch-${b.id}`}
                          className="block text-[11px] font-semibold text-slate-400"
                        >
                          Pickup Bay Readiness & Serial Verification Note (Optional)
                        </label>
                        <Input
                          id={`dispatch-${b.id}`}
                          placeholder={
                            orderType === 'purchase'
                              ? 'e.g. Inspected by buyer at studio bay · GST invoice & serial verified'
                              : 'e.g. Pelican cases packed · Ready at front bay from 6:30 AM'
                          }
                          value={dispatchNotes[b.id] || ''}
                          onChange={(e) =>
                            setDispatchNotes((prev) => ({
                              ...prev,
                              [b.id]: e.target.value,
                            }))
                          }
                        />
                      </div>
                    )}

                    {/* Provider Action Buttons for Each Stage */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#1E2633] pt-3">
                      {orderType === 'purchase' ? (
                        <>
                          {b.status === 'requested' && (
                            <>
                              <Button
                                type="button"
                                variant="teal"
                                size="sm"
                                loading={busyBookingId === `${b.id}-deliver`}
                                loadingText="Releasing payout & closing listing…"
                                onClick={() =>
                                  handleBookingAction(b, 'deliver')
                                }
                              >
                                <PackageCheck className="h-3.5 w-3.5" />
                                Mark Picked Up (Release Payout & Sold)
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                loading={busyBookingId === `${b.id}-cancel`}
                                loadingText="Declining…"
                                onClick={() => handleBookingAction(b, 'cancel')}
                              >
                                Decline
                              </Button>
                            </>
                          )}
                          {b.status === 'delivered' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" />
                              Picked Up & Payout Settled
                            </span>
                          )}
                          {b.status === 'cancelled' && (
                            <span className="text-xs text-slate-500">
                              Purchase request declined / cancelled
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          {b.status === 'requested' && (
                            <>
                              <Button
                                type="button"
                                variant="default"
                                size="sm"
                                loading={
                                  busyBookingId === `${b.id}-accept_confirm`
                                }
                                loadingText="Confirming & locking calendar…"
                                onClick={() =>
                                  handleBookingAction(b, 'accept_confirm')
                                }
                              >
                                <Check className="h-3.5 w-3.5" />
                                Accept & Confirm
                              </Button>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                loading={busyBookingId === `${b.id}-cancel`}
                                loadingText="Declining…"
                                onClick={() => handleBookingAction(b, 'cancel')}
                              >
                                Decline
                              </Button>
                            </>
                          )}

                          {b.status === 'accepted_confirmed' && (
                            <>
                              <Button
                                type="button"
                                variant="teal"
                                size="sm"
                                loading={busyBookingId === `${b.id}-deliver`}
                                loadingText="Updating to Picked Up…"
                                onClick={() =>
                                  handleBookingAction(b, 'deliver')
                                }
                              >
                                <MapPin className="h-3.5 w-3.5" />
                                Update to Picked Up (Handed Over)
                              </Button>
                              <span className="text-xs text-emerald-400">
                                ✓ Dates locked on calendar
                              </span>
                            </>
                          )}

                          {b.status === 'delivered' && (
                            <div className="flex flex-wrap items-center gap-3">
                              <Button
                                type="button"
                                variant="default"
                                size="sm"
                                loading={
                                  busyBookingId === `${b.id}-start_in_progress`
                                }
                                loadingText="Starting In Progress…"
                                onClick={() =>
                                  handleBookingAction(b, 'start_in_progress')
                                }
                              >
                                <PlayCircle className="h-3.5 w-3.5" />
                                Mark In Progress (Date Running)
                              </Button>
                              <span className="text-[11px] text-slate-400">
                                Auto-switches to In Progress on {b.start_date}
                              </span>
                            </div>
                          )}

                          {b.status === 'in_progress' && (
                            <div className="flex flex-wrap items-center gap-3">
                              <Button
                                type="button"
                                variant="teal"
                                size="sm"
                                loading={busyBookingId === `${b.id}-complete`}
                                loadingText="Completing…"
                                onClick={() =>
                                  handleBookingAction(b, 'complete')
                                }
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Mark Completion (Release Payout)
                              </Button>
                              <span className="text-[11px] text-slate-400">
                                Auto-completes after {b.end_date}
                              </span>
                            </div>
                          )}

                          {b.status === 'completed' && (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                              <CheckCircle2 className="h-4 w-4" />
                              Completed & Payout Released
                            </span>
                          )}

                          {b.status === 'cancelled' && (
                            <span className="text-xs text-slate-500">
                              Request declined / cancelled
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {isPurchaseListing ? (
          <section className="space-y-4 lg:col-span-4">
            <Card className="p-6 space-y-4 border-emerald-500/25">
              <div className="flex items-center gap-2 text-base font-bold text-white">
                <PackageCheck className="h-5 w-5 text-emerald-400" />
                <h2>Direct Sale Self-Pickup Rules</h2>
              </div>
              <ul className="space-y-3 text-xs text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    <strong>Self-Pickup Only (No Delivery):</strong> Buyers come
                    to your verified location to inspect serial numbers and pick
                    up the equipment.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    <strong>Platform Escrow & 2% Split Fee:</strong> Buyers pay
                    online through SetHouse (2% buyer fee + 2% provider fee = 4%
                    total, ₹0 membership). Your GSTIN is mandatory on your first
                    transaction.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    <strong>Automatic Listing Removal:</strong> Once you click{' '}
                    <strong>Mark Picked Up</strong>, payout releases and this
                    listing is removed from Explore.
                  </span>
                </li>
              </ul>
            </Card>
          </section>
        ) : (
          <section className="space-y-4 lg:col-span-6">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Calendar className="h-5 w-5 text-amber-400" />
                Listing Availability & Calendar
              </h2>
              <p className="text-xs text-slate-400">
                Set whether your listing is available all the time or until a
                date, and click any in-between dates to turn them off for
                unavailability. Confirmed bookings appear automatically in blue.
              </p>
            </div>

            <Card className="p-6 space-y-5">
              <div className="space-y-3 border-b border-[#1E2633] pb-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-200">
                      Availability Schedule
                    </span>
                    <Popover>
                      <PopoverTrigger asChild>
                        <button
                          type="button"
                          aria-label="How calendar availability works"
                          className="rounded-full p-0.5 text-slate-400 hover:bg-[#1B2432] hover:text-amber-400 cursor-pointer"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>
                      </PopoverTrigger>
                      <PopoverContent
                        align="start"
                        className="w-72 text-xs text-slate-300 space-y-2"
                      >
                        <p className="font-semibold text-white">
                          Calendar Sync Rules
                        </p>
                        <p className="leading-relaxed">
                          Blue dates are locked automatically whenever you{' '}
                          <strong>Accept &amp; Confirm</strong> a booking
                          request. Red dates are manually blocked by you and can
                          be toggled anytime.
                        </p>
                      </PopoverContent>
                    </Popover>
                  </div>

                  <div className="inline-flex rounded-lg border border-[#242E3D] bg-[#0A0D12] p-0.5">
                    <button
                      type="button"
                      disabled={savingWindow}
                      onClick={() =>
                        handleAvailabilityWindowChange('always', null)
                      }
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        listing.availability_mode === 'always'
                          ? 'bg-emerald-500 text-[#0A0D12]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Available All the Time
                    </button>
                    <button
                      type="button"
                      disabled={savingWindow}
                      onClick={() =>
                        handleAvailabilityWindowChange(
                          'until_date',
                          listing.available_until
                        )
                      }
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        listing.availability_mode === 'until_date'
                          ? 'bg-amber-500 text-[#0A0D12]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Available Till Date
                    </button>
                  </div>
                </div>

                {listing.availability_mode === 'until_date' && (
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <label
                      htmlFor="owner-available-until"
                      className="text-xs text-slate-300"
                    >
                      Available until:
                    </label>
                    <Input
                      id="owner-available-until"
                      type="date"
                      className="max-w-[200px]"
                      min={toLocalISODate()}
                      value={listing.available_until || ''}
                      onChange={(e) =>
                        handleAvailabilityWindowChange(
                          'until_date',
                          e.target.value
                        )
                      }
                    />
                  </div>
                )}
              </div>

              <AvailabilityCalendar
                mode="edit"
                availabilityMode={listing.availability_mode}
                availableUntil={listing.available_until}
                blockedDates={listing.blocked_dates}
                bookedDates={listing.booked_dates}
                onToggleBlockDate={handleToggleBlockDate}
              />

              <div className="grid gap-4 border-t border-[#1E2633] pt-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Unavailable / Off Dates ({listing.blocked_dates.length})
                  </h3>
                  {listing.blocked_dates.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No in-between off dates marked. Click any date above to
                      mark it unavailable.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {listing.blocked_dates.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => handleToggleBlockDate(d, false)}
                          title="Click to make available again"
                          className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/15 px-2 py-0.5 font-mono text-[11px] text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                        >
                          {d}
                          <X className="h-3 w-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-slate-300">
                    Confirmed Booked Dates ({listing.booked_dates.length})
                  </h3>
                  {listing.booked_dates.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      No confirmed booking dates yet. Accept a request on the
                      left to auto-lock dates.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {listing.booked_dates.map((d) => (
                        <span
                          key={d}
                          className="inline-flex items-center rounded-md border border-sky-500/30 bg-sky-500/20 px-2 py-0.5 font-mono text-[11px] text-sky-200"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </Card>
          </section>
        )}
      </div>
    </div>
  );
}
