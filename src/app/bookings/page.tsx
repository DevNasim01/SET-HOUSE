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
} from 'lucide-react';
import {
  BookingRecord,
  BookingStatus,
  BOOKING_STATUS_LABELS,
  formatINR,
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

function formatDateShort(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00Z');
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export default function BookingsPage() {
  const { stopLoader } = useApp();
  const [bookings, setBookings] = useState<BookingRecord[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');

  useEffect(() => {
    fetch('/api/bookings')
      .then((r) => r.json())
      .then((data) => {
        setBookings(data.results || []);
      })
      .finally(() => {
        stopLoader();
      });
  }, [stopLoader]);

  const filtered = (bookings || []).filter((b) => {
    if (statusFilter === 'all') return true;
    return b.status === statusFilter;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
            My Bookings & Status
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Track your shoot booking requests through Request → Accept & Confirm
            → Delivered → In Progress → Completion.
          </p>
        </div>

        <Link href="/">
          <Button variant="secondary" size="sm">
            <Search className="h-3.5 w-3.5" />
            Explore More Listings
          </Button>
        </Link>
      </div>

      {/* 5-Stage Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-[#1E2633] pb-3">
        {[
          { key: 'all', label: 'All Bookings' },
          { key: 'requested', label: 'Request' },
          { key: 'accepted_confirmed', label: 'Accept & Confirm' },
          { key: 'delivered', label: 'Delivered' },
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

      {bookings === null ? (
        <BookingListSkeleton rows={3} />
      ) : filtered.length === 0 ? (
        <Card className="p-10 text-center space-y-4">
          <CalendarCheck2 className="mx-auto h-10 w-10 text-slate-500" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white">
              No bookings in this status yet
            </h2>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              Open any gear, crew, or studio listing on Explore and select
              available dates on the calendar to send a booking request.
            </p>
          </div>
          <Link href="/">
            <Button>
              <Search className="h-4 w-4" />
              Browse Listings to Book
            </Button>
          </Link>
        </Card>
      ) : (
        <ul className="space-y-3">
          {filtered.map((b) => {
            const statusTone = STATUS_TONES[b.status] || 'text-slate-300';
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
                      <span className="text-amber-400 font-medium">
                        {b.listing_category_label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{b.listing_city}</span>
                    </div>

                    <h2 className="truncate text-base font-bold text-white group-hover:text-amber-400 transition-colors">
                      {b.listing_title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span>Provider: {b.provider_name}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-300 tabular-nums">
                        {formatDateShort(b.start_date)}
                        {b.end_date !== b.start_date
                          ? ` – ${formatDateShort(b.end_date)}`
                          : ''}{' '}
                        ({b.days_count} {b.days_count === 1 ? 'day' : 'days'})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 border-t border-[#1E2633] pt-3 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      {b.status === 'completed' ||
                      b.status === 'accepted_confirmed' ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                      ) : b.status === 'cancelled' ? (
                        <XCircle className="h-3.5 w-3.5 text-slate-500" />
                      ) : (
                        <Clock className="h-3.5 w-3.5 text-amber-400" />
                      )}
                      <span className={statusTone}>
                        {BOOKING_STATUS_LABELS[b.status]}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-white tabular-nums">
                        {formatINR(b.quote_paise)}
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
