import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatINR,
  calculateDaysBetween,
  expandDateRange,
  calculateBookingQuoteBreakdown,
  validateListingInput,
  applyBookingAction,
  filterAndSortListings,
  createListingRecordFromInput,
  isDateAvailableForListing,
  BookingRecord,
  BOOKING_STATUS_LABELS,
} from './rules';
import { interpretSearchQuery } from './taxonomy';

test('formatINR formats paise to Indian Rupee string or fallback', () => {
  assert.equal(formatINR(750000), '₹7,500');
  assert.equal(formatINR(2400000), '₹24,000');
  assert.equal(formatINR(null), 'Quote on request');
});

test('calculateDaysBetween and expandDateRange handle single and multi-day ranges', () => {
  assert.equal(calculateDaysBetween('2026-12-10', '2026-12-10'), 1);
  assert.equal(calculateDaysBetween('2026-12-10', '2026-12-12'), 3);
  assert.deepEqual(expandDateRange('2026-12-10', '2026-12-12'), [
    '2026-12-10',
    '2026-12-11',
    '2026-12-12',
  ]);
});

test('isDateAvailableForListing respects availability_mode, available_until, blocked_dates, and booked_dates', () => {
  const alwaysListing = {
    availability_mode: 'always' as const,
    available_until: null,
    blocked_dates: ['2026-12-15'],
    booked_dates: ['2026-12-20'],
  };
  assert.equal(isDateAvailableForListing('2026-12-14', alwaysListing), true);
  assert.equal(isDateAvailableForListing('2026-12-15', alwaysListing), false);
  assert.equal(isDateAvailableForListing('2026-12-20', alwaysListing), false);
  assert.equal(isDateAvailableForListing('2028-05-01', alwaysListing), true);

  const untilListing = {
    availability_mode: 'until_date' as const,
    available_until: '2026-12-31',
    blocked_dates: ['2026-12-15'],
    booked_dates: [],
  };
  assert.equal(isDateAvailableForListing('2026-12-25', untilListing), true);
  assert.equal(isDateAvailableForListing('2027-01-01', untilListing), false);
});

test('calculateBookingQuoteBreakdown computes 3% platform fee and net earnings', () => {
  const res = calculateBookingQuoteBreakdown(1000000); // ₹10,000
  assert.equal(res.quote_paise, 1000000);
  assert.equal(res.fee_paise, 30000); // ₹300
  assert.equal(res.provider_net_paise, 970000); // ₹9,700
});

test('validateListingInput enforces required fields and availability window rules', () => {
  assert.equal(validateListingInput({}).valid, false);
  assert.equal(
    validateListingInput({
      kind: 'equipment_hire',
      category: 'cinema-camera',
      title: 'Sony FX6 Cinema Package',
      description: 'Includes 3x V-mount batteries and Atomos monitor.',
      city: 'Mumbai',
      price_rupees: 7500,
      price_unit: 'day',
      availability_mode: 'until_date',
      available_until: '',
    }).valid,
    false
  );
  assert.equal(
    validateListingInput({
      kind: 'equipment_hire',
      category: 'cinema-camera',
      title: 'Sony FX6 Cinema Package',
      description: 'Includes 3x V-mount batteries and Atomos monitor.',
      city: 'Mumbai',
      price_rupees: 7500,
      price_unit: 'day',
      availability_mode: 'until_date',
      available_until: '2027-03-31',
    }).valid,
    true
  );
});

test('5-stage booking lifecycle transitions from Request -> Accept & Confirm -> Delivered -> In Progress -> Completion', () => {
  const initial: BookingRecord = {
    id: 'bk-test',
    listing_id: 'lst-1',
    listing_title: 'Sony FX6 Kit',
    listing_kind: 'equipment_hire',
    listing_category_label: 'Cinema cameras',
    listing_city: 'Mumbai',
    owner_slug: 'kinogrip-studios',
    customer_name: 'Aarav Mehta',
    provider_name: 'KinoGrip Studios',
    start_date: '2026-12-10',
    end_date: '2026-12-11',
    days_count: 2,
    brief: '2-day ad shoot',
    status: 'requested',
    quote_paise: 1500000,
    fee_paise: 45000,
    provider_net_paise: 1455000,
    payment_status: 'beta_test',
    checklist: [],
    events: [],
    review: null,
    created_at: '2026-11-27T00:00:00.000Z',
  };

  // 1. Provider accepts & confirms
  const step1 = applyBookingAction(initial, 'accept_confirm', {
    actorRole: 'provider',
    quoteRupees: 15000,
    note: 'Confirmed and locked on calendar',
  });
  assert.equal(step1.status, 'accepted_confirmed');
  assert.equal(step1.quote_paise, 1500000);

  // 2. Provider updates to Delivered
  const step2 = applyBookingAction(step1, 'deliver', {
    actorRole: 'provider',
    note: 'Kit dispatched',
  });
  assert.equal(step2.status, 'delivered');
  assert.equal(BOOKING_STATUS_LABELS[step2.status], 'Delivered');

  // 3. Provider updates to In Progress (date running)
  const step3 = applyBookingAction(step2, 'start_in_progress', {
    actorRole: 'provider',
    note: 'Shoot dates active',
  });
  assert.equal(step3.status, 'in_progress');

  // 4. Completion (after date ended)
  const step4 = applyBookingAction(step3, 'complete', {
    actorRole: 'provider',
    note: 'Shoot wrapped and gear returned',
  });
  assert.equal(step4.status, 'completed');
  assert.equal(step4.events.length, 4);
});

test('filterAndSortListings filters by city, query, and availability window', () => {
  const l1 = createListingRecordFromInput(
    {
      kind: 'equipment_hire',
      category: 'cinema-camera',
      title: 'Sony FX6 Mumbai Kit',
      description: 'Full frame camera kit in Mumbai',
      city: 'Mumbai',
      price_rupees: 8000,
      price_unit: 'day',
      availability_mode: 'until_date',
      available_until: '2026-12-20',
    },
    'l1'
  );
  const l2 = createListingRecordFromInput(
    {
      kind: 'equipment_hire',
      category: 'cinema-camera',
      title: 'ARRI Alexa Mini Delhi',
      description: 'Cinema camera package in Delhi',
      city: 'Delhi NCR',
      price_rupees: 25000,
      price_unit: 'day',
      availability_mode: 'always',
    },
    'l2'
  );

  const mumbaiOnly = filterAndSortListings([l1, l2], { city: 'Mumbai' });
  assert.equal(mumbaiOnly.length, 1);
  assert.equal(mumbaiOnly[0].id, 'l1');

  const availableInJan = filterAndSortListings([l1, l2], {
    available_from: '2027-01-10',
  });
  assert.equal(availableInJan.length, 1);
  assert.equal(availableInJan[0].id, 'l2');
});

test('interpretSearchQuery extracts city and returns disambiguation categories', () => {
  const res = interpretSearchQuery('camera in Mumbai');
  assert.equal(res.detected_city, 'Mumbai');
  assert.equal(res.cleanedQuery, 'camera');
  assert.ok(res.interpretations.length > 1);
});
