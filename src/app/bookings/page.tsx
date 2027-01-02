'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  CalendarCheck2,
  ArrowRight,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  PackageCheck,
} from 'lucide-react';
import {
  BookingRecord,
  BookingStatus,
  getStatusLabel,
  formatINR,
  formatDateReadable,
} from '@/lib/rules';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { BookingListSkeleton } from '@/components/ui/skeleton';
import { useApp } from '@/components/app-provider';

const STATUS_TONES: Record<BookingStatus, string> = {
  requested: 'text-amber-400',
  accepted_confirmed: 'text-emerald-400',
  delivered: 'text-sky-400',
  in_progress: 'text-amber-300',
  completed: 'text-emerald-400',
  cancelled: 'text-slate-500',
};

export default function BookingsPage() {
  const { stopLoader } = useApp();
  const [bookings, setBookings] = useState<BookingRecord[] | null>(null);
  const [error, setError] = useState<string>('');
  const [retryToken, setRetryToken] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | 'rental' | 'purchase'>(
    'all'
  );

  useEffect(() => {
    const controller = new AbortController();

    fetch('/api/bookings', { signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) {
          throw new Error(data.detail || 'Could not load bookings.');
        }
        return data;
      })
      .then((data) => {
        setBookings(data.results || []);
        setError('');
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setBookings([]);
        setError(
          err instanceof Error ? err.message : 'Could not load bookings.'
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          stopLoader();
        }
      });

    return () => controller.abort();
  }, [retryToken, stopLoader]);

  const filtered = (bookings || []).filter((b) => {
    const orderType =
      b.order_type ||
      (b.listing_kind === 'equipment_sale' ? 'purchase' : 'rental');
    if (typeFilter !== 'all' && orderType !== typeFilter) return false;
    if (statusFilter === 'all') return true;
    return b.status === statusFilter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            My Bookings & Purchase Orders
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Track self-pickup rentals (Request → Accept &amp; Confirm → Picked Up
            → In Progress → Completion) and equipment purchases (Book Request →
            Picked Up &amp; Settled).
          </p>
        </div>

        <Link href="/">
          <Button variant="secondary" size="sm">
            <Search className="h-3.5 w-3.5" />
            Explore More Listings
          </Button>
        </Link>
      </div>

      {/* Order Type + Stage Filter Bars */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2633] pb-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { key: 'all', label: 'All' },
            { key: 'requested', label: 'Request / Book Request' },
            { key: 'accepted_confirmed', label: 'Accept & Confirm' },
            { key: 'delivered', label: 'Picked Up' },
            { key: 'in_progress', label: 'In Progress' },
            { key: 'completed', label: 'Completion' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                statusFilter === tab.key
                  ? 'bg-[#1C2534] text-white font-semibold border border-amber-500/40'
                  : 'text-slate-400 hover:bg-[#141A24] hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-lg border border-[#242E3D] bg-[#0A0D12] p-0.5">
          {[
            { key: 'all', label: 'All Orders' },
            { key: 'rental', label: 'Hire & Crew' },
            { key: 'purchase', label: 'Purchases' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() =>
                setTypeFilter(t.key as 'all' | 'rental' | 'purchase')
              }
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                typeFilter === t.key
                  ? 'bg-amber-500 text-[#0A0D12]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {bookings === null ? (
        <BookingListSkeleton rows={3} />
      ) : error ? (
        <Card className="p-10 text-center space-y-4">
          <p className="text-sm text-rose-300">{error}</p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setBookings(null);
              setError('');
              setRetryToken((t) => t + 1);
            }}
          >
            Retry
          </Button>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center space-y-4">
          <CalendarCheck2 className="mx-auto h-10 w-10 text-slate-500" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white">
              No orders match this filter yet
            </h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Open any rental listing to pick shoot dates or open equipment for
              sale to place an online self-pickup Book Request.
            </p>
          </div>
          <Link href="/">
            <Button>
              <Search className="h-4 w-4" />
              Browse Listings
            </Button>
          </Link>
        </Card>
      ) : (
        <ul className="space-y-3">
          {filtered.map((b) => {
            const orderType =
              b.order_type ||
              (b.listing_kind === 'equipment_sale' ? 'purchase' : 'rental');
            const isPurchase = orderType === 'purchase';
            const statusTone = STATUS_TONES[b.status] || 'text-slate-300';
            const displayAmount = b.total_payable_paise ?? b.quote_paise;

            return (
              <motion.li
                key={b.id}
                whileHover={{ y: -2 }}
                transition={{ duration: 0.15 }}
              >
                <Link
                  href={`/bookings/${b.id}`}
                  className="group flex flex-col justify-between gap-4 rounded-xl border border-[#1E2633] bg-[#11161F] p-5 transition-colors hover:border-amber-500/50 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono text-slate-500">#{b.id}</span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          isPurchase ? 'text-orange-400' : 'text-amber-400'
                        }`}
                      >
                        {isPurchase
                          ? 'Purchase · Self-Pickup'
                          : 'Rental · Self-Pickup'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{b.listing_category_label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{b.listing_city}</span>
                    </div>

                    <h2 className="truncate text-base font-bold text-white group-hover:text-amber-400 transition-colors">
                      {b.listing_title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>
                        {isPurchase ? 'Seller' : 'Provider'}: {b.provider_name}
                      </span>
                      <span aria-hidden="true">·</span>
                      {isPurchase ? (
                        <span className="text-slate-300 truncate max-w-md">
                          Pickup bay:{' '}
                          {b.pickup_location ||
                            b.shipping_address ||
                            b.listing_city}
                        </span>
                      ) : (
                        <span className="font-mono text-slate-300 tabular-nums">
                          {formatDateReadable(b.start_date)}
                          {b.end_date !== b.start_date
                            ? ` – ${formatDateReadable(b.end_date)}`
                            : ''}{' '}
                          ({b.days_count}{' '}
                          {b.days_count === 1 ? 'day' : 'days'})
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-[#1E2633] pt-3 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      {b.status === 'completed' ||
                      b.status === 'accepted_confirmed' ||
                      (isPurchase && b.status === 'delivered') ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : b.status === 'cancelled' ? (
                        <XCircle className="h-3.5 w-3.5 text-slate-500" />
                      ) : isPurchase ? (
                        <PackageCheck className="h-3.5 w-3.5 text-amber-400" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-amber-400" />
                      )}
                      <span className={statusTone}>
                        {getStatusLabel(b.status, orderType)}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-white tabular-nums">
                        {formatINR(displayAmount)}
                      </span>
                      <ArrowRight className="h-4 w-4 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-400" />
                    </div>
                  </div>
                </Link>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
