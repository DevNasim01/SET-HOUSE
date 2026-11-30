'use client';

import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { AvailabilityMode, expandDateRange } from '@/lib/rules';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export interface DateRangeSelection {
  start: string;
  end: string;
}

export function AvailabilityCalendar({
  mode = 'view',
  availabilityMode = 'always',
  availableUntil = null,
  blockedDates = [],
  bookedDates = [],
  range,
  onRangeChange,
  onToggleBlockDate,
  onUnavailableSpanAttempt,
}: {
  mode?: 'view' | 'edit';
  availabilityMode?: AvailabilityMode;
  availableUntil?: string | null;
  blockedDates: string[];
  bookedDates: string[];
  range?: DateRangeSelection;
  onRangeChange?: (nextRange: DateRangeSelection) => void;
  onToggleBlockDate?: (dateStr: string, blocked: boolean) => Promise<void> | void;
  onUnavailableSpanAttempt?: (conflictDate: string) => void;
}) {
  const todayStr = useMemo(() => toISODate(new Date()), []);
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return { y: now.getFullYear(), m: now.getMonth() };
  });
  const [busyDate, setBusyDate] = useState<string | null>(null);

  const blockedSet = useMemo(() => new Set(blockedDates), [blockedDates]);
  const bookedSet = useMemo(() => new Set(bookedDates), [bookedDates]);

  const isCurrentMonth =
    cursor.y === new Date().getFullYear() &&
    cursor.m === new Date().getMonth();

  function isBeyondCutoff(dateStr: string): boolean {
    return (
      availabilityMode === 'until_date' &&
      Boolean(availableUntil) &&
      dateStr > (availableUntil as string)
    );
  }

  async function handleDayClick(dateStr: string) {
    if (dateStr < todayStr) return;

    if (mode === 'edit') {
      if (bookedSet.has(dateStr) || isBeyondCutoff(dateStr) || !onToggleBlockDate) {
        return;
      }
      setBusyDate(dateStr);
      try {
        const nextBlocked = !blockedSet.has(dateStr);
        await onToggleBlockDate(dateStr, nextBlocked);
      } finally {
        setBusyDate(null);
      }
      return;
    }

    // View / booking date selection mode (no day limit — any available date or range can be picked)
    if (
      blockedSet.has(dateStr) ||
      bookedSet.has(dateStr) ||
      isBeyondCutoff(dateStr)
    ) {
      return;
    }
    if (!onRangeChange) return;

    if (
      !range?.start ||
      (range.start && range.end && range.start !== range.end) ||
      dateStr < range.start
    ) {
      onRangeChange({ start: dateStr, end: dateStr });
    } else {
      // Check if all dates between range.start and dateStr are available
      const span = expandDateRange(range.start, dateStr);
      const conflict = span.find(
        (d) =>
          blockedSet.has(d) || bookedSet.has(d) || isBeyondCutoff(d)
      );
      if (conflict) {
        if (onUnavailableSpanAttempt) {
          onUnavailableSpanAttempt(conflict);
        }
        onRangeChange({ start: dateStr, end: dateStr });
        return;
      }
      onRangeChange({ start: range.start, end: dateStr });
    }
  }

  function renderMonth(y: number, m: number) {
    const monthLabel = new Date(y, m, 1).toLocaleDateString('en-IN', {
      month: 'long',
      year: 'numeric',
    });

    const firstWeekdayOffset = (new Date(y, m, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const cells: Array<Date | null> = [
      ...Array(firstWeekdayOffset).fill(null),
      ...Array.from({ length: daysInMonth }, (_, i) => new Date(y, m, i + 1)),
    ];

    return (
      <div className="min-w-0 flex-1">
        <p className="mb-2.5 text-center text-sm font-semibold text-slate-200">
          {monthLabel}
        </p>
        <div className="grid grid-cols-7 gap-1 text-center text-xs">
          {WEEKDAYS.map((wd) => (
            <span key={wd} className="py-1 font-medium text-slate-500">
              {wd}
            </span>
          ))}

          {cells.map((day, idx) => {
            if (!day) {
              return <span key={`empty-${idx}`} />;
            }
            const iso = toISODate(day);
            const isPast = iso < todayStr;
            const afterCutoff = isBeyondCutoff(iso);
            const isBooked = bookedSet.has(iso);
            const isBlocked = blockedSet.has(iso) || afterCutoff;
            const isSelected =
              Boolean(range?.start) &&
              iso >= range!.start &&
              iso <= (range!.end || range!.start);
            const isBusy = busyDate === iso;

            let cellStyle =
              'text-slate-200 hover:bg-emerald-500/20 hover:text-emerald-300 cursor-pointer';
            if (isPast) {
              cellStyle = 'text-slate-600 cursor-default';
            } else if (isBooked) {
              cellStyle =
                'bg-sky-500/25 text-sky-300 font-semibold ring-1 ring-sky-500/40 cursor-not-allowed';
            } else if (afterCutoff) {
              cellStyle =
                'bg-[#151B26] text-slate-600 line-through cursor-not-allowed';
            } else if (isBlocked) {
              cellStyle =
                'bg-rose-500/15 text-rose-300 line-through ring-1 ring-rose-500/30 ' +
                (mode === 'edit'
                  ? 'cursor-pointer hover:bg-rose-500/25'
                  : 'cursor-not-allowed');
            } else if (isSelected) {
              cellStyle =
                'bg-amber-500 text-[#0A0D12] font-bold shadow-sm cursor-pointer';
            }

            return (
              <button
                key={iso}
                type="button"
                disabled={isPast || isBusy || afterCutoff}
                onClick={() => handleDayClick(iso)}
                aria-label={`${day.toDateString()}${
                  isBooked
                    ? ', booked'
                    : afterCutoff
                      ? ', after available till date'
                      : isBlocked
                        ? ', unavailable'
                        : isSelected
                          ? ', selected'
                          : ', available'
                }`}
                aria-pressed={mode === 'edit' ? isBlocked : isSelected}
                className={`relative flex aspect-square items-center justify-center rounded-lg text-xs font-mono tabular-nums transition-all duration-150 ${cellStyle} ${
                  iso === todayStr && !isSelected
                    ? 'ring-1 ring-emerald-500/60'
                    : ''
                }`}
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                ) : (
                  day.getDate()
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const nextMonthDate = new Date(cursor.y, cursor.m + 1, 1);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={isCurrentMonth}
          onClick={() =>
            setCursor((prev) => ({
              y: prev.m === 0 ? prev.y - 1 : prev.y,
              m: (prev.m + 11) % 12,
            }))
          }
          aria-label="Previous month"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#242E3D] bg-[#0D1118] text-slate-300 hover:bg-[#18202C] disabled:opacity-40 cursor-pointer shrink-0"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <span className="text-center text-xs text-slate-400">
          {mode === 'edit'
            ? 'Click any open date to toggle in-between unavailability on or off'
            : 'Pick any available date or click start & end date to book'}
        </span>

        <button
          type="button"
          onClick={() =>
            setCursor((prev) => ({
              y: prev.m === 11 ? prev.y + 1 : prev.y,
              m: (prev.m + 1) % 12,
            }))
          }
          aria-label="Next month"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#242E3D] bg-[#0D1118] text-slate-300 hover:bg-[#18202C] cursor-pointer shrink-0"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-col gap-6 sm:flex-row">
        {renderMonth(cursor.y, cursor.m)}
        <div className="hidden flex-1 sm:block">
          {renderMonth(nextMonthDate.getFullYear(), nextMonthDate.getMonth())}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1E2633] pt-3 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500/40 ring-1 ring-emerald-500/60" />
            Available
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500/30 ring-1 ring-rose-500/50" />
            Unavailable (Off)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-sky-500/40 ring-1 ring-sky-500/60" />
            Booked
          </span>
          {mode === 'view' && (
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />
              Selected dates
            </span>
          )}
        </div>

        <span className="font-mono text-[11px] text-slate-400">
          {availabilityMode === 'until_date' && availableUntil
            ? `Available till ${availableUntil}`
            : 'Available all the time'}
        </span>
      </div>
    </div>
  );
}
