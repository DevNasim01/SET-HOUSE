import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatINR,
  formatDateReadable,
  formatDateTimeReadable,
  calculateDaysBetween,
  expandDateRange,
  calculateBookingQuoteBreakdown,
  validateListingInput,
  applyBookingAction,
  filterAndSortListings,
  createListingRecordFromInput,
  isDateAvailableForListing,
  isBookingLockingDates,
  reconcileBookingLifecycleByDate,
  getStatusLabel,
  getStagesForOrderType,
  MAX_LISTING_PHOTOS,
  isSafeMediaSource,
  normalizeListingMedia,
  extractCloudinaryPublicIdFromUrl,
  collectListingCloudinaryPublicIds,
  BookingRecord,
  BOOKING_STATUS_LABELS,
} from './rules';
import { interpretSearchQuery } from './taxonomy';

test('formatINR formats paise to Indian Rupee string or fallback', () => {
  assert.equal(formatINR(750000), '₹7,500');
  assert.equal(formatINR(2400000), '₹24,000');
  assert.equal(formatINR(null), 'Quote on request');
});

test('formatDateReadable and formatDateTimeReadable format ISO dates cleanly', () => {
  assert.equal(formatDateReadable(''), '');
  assert.ok(formatDateReadable('2026-12-10').includes('2026'));
  assert.equal(formatDateReadable('invalid-date'), 'invalid-date');
  assert.equal(formatDateTimeReadable(''), '');
  assert.ok(formatDateTimeReadable('2026-12-10T10:30:00.000Z').length > 4);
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
  assert.equal(
    validateListingInput({
      kind: 'equipment_sale',
      category: 'lenses',
      title: 'Cooke SP3 5-Lens Kit',
      description: 'Mint condition in hard flight case for Cash on Delivery.',
      city: 'Mumbai',
      price_rupees: 1450000,
      price_unit: 'item',
      condition: 'used',
    }).valid,
    true
  );
  assert.equal(MAX_LISTING_PHOTOS, 4);
  assert.equal(
    validateListingInput({
      kind: 'equipment_hire',
      category: 'cinema-camera',
      title: 'Sony FX6 Cinema Package',
      description: 'Includes 3x V-mount batteries and Atomos monitor.',
      city: 'Mumbai',
      price_rupees: 7500,
      price_unit: 'day',
      media: [
        { id: '1', kind: 'photo', url: 'cld-sample-1' },
        { id: '2', kind: 'photo', url: 'cld-sample-2' },
        { id: '3', kind: 'photo', url: 'cld-sample-3' },
        { id: '4', kind: 'photo', url: 'cld-sample-4' },
        { id: '5', kind: 'photo', url: 'cld-sample-5' },
      ],
    }).valid,
    false
  );
});

test('isSafeMediaSource and normalizeListingMedia enforce max 4 photos and safe Cloudinary sources', () => {
  assert.equal(isSafeMediaSource('cld-sample-5'), true);
  assert.equal(
    isSafeMediaSource('https://res.cloudinary.com/eue7ssql/image/upload/v1/demo.jpg'),
    true
  );
  assert.equal(isSafeMediaSource('javascript:alert(1)'), false);
  assert.equal(isSafeMediaSource('data:text/html,<script>'), false);

  const normalized = normalizeListingMedia(
    [
      { id: '1', kind: 'photo', url: 'cld-sample-1' },
      { id: '2', kind: 'photo', url: 'cld-sample-2' },
      { id: '3', kind: 'photo', url: 'cld-sample-3' },
      { id: '4', kind: 'photo', url: 'cld-sample-4' },
      { id: '5', kind: 'photo', url: 'cld-sample-5' },
    ],
    null,
    'lst-test',
    'Demo Kit'
  );
  assert.equal(normalized.media.length, 4);
  assert.equal(normalized.cover_url, 'cld-sample-1');
});

test('extractCloudinaryPublicIdFromUrl and collectListingCloudinaryPublicIds handle Cloudinary URLs and skip sample IDs', () => {
  assert.equal(
    extractCloudinaryPublicIdFromUrl(
      'https://res.cloudinary.com/eue7ssql/image/upload/v1735700000/sethouse/listings/fx6-kit-1.jpg',
      'eue7ssql'
    ),
    'sethouse/listings/fx6-kit-1'
  );
  assert.equal(
    extractCloudinaryPublicIdFromUrl(
      'https://res.cloudinary.com/eue7ssql/image/upload/c_auto,w_800/v1735700000/sethouse/listings/lens_set.webp',
      'eue7ssql'
    ),
    'sethouse/listings/lens_set'
  );
  assert.equal(
    extractCloudinaryPublicIdFromUrl(
      'https://res.cloudinary.com/othercloud/image/upload/v1/sethouse/listings/fx6.jpg',
      'eue7ssql'
    ),
    null
  );
  assert.equal(
    extractCloudinaryPublicIdFromUrl('https://example.com/photo.jpg', 'eue7ssql'),
    null
  );

  const collected = collectListingCloudinaryPublicIds(
    [
      {
        id: 'm1',
        kind: 'photo',
        url: 'https://res.cloudinary.com/eue7ssql/image/upload/v123/sethouse/listings/cam-1.jpg',
        public_id: 'sethouse/listings/cam-1',
      },
      {
        id: 'm2',
        kind: 'photo',
        url: 'https://res.cloudinary.com/eue7ssql/image/upload/v123/sethouse/listings/cam-2.png',
      },
      {
        id: 'm3',
        kind: 'photo',
        url: 'cld-sample-5',
        public_id: 'cld-sample-5',
      },
    ],
    'https://res.cloudinary.com/eue7ssql/image/upload/v123/sethouse/listings/cam-1.jpg',
    'eue7ssql'
  );
  assert.deepEqual(collected, [
    'sethouse/listings/cam-1',
    'sethouse/listings/cam-2',
  ]);
});

function buildSampleBooking(overrides: Partial<BookingRecord> = {}): BookingRecord {
  return {
    id: 'bk-test',
    order_type: 'rental',
    payment_method: 'cash_on_delivery',
    fulfillment_mode: 'delivery',
    shipping_address: 'Stage 4 Madh Island, Mumbai',
    dispatch_note: null,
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
    payment_status: 'cod_pending',
    checklist: [],
    events: [],
    review: null,
    created_at: '2026-11-27T00:00:00.000Z',
    ...overrides,
  };
}

test('5-stage rental booking lifecycle transitions from Request -> Accept & Confirm -> Delivered -> In Progress -> Completion', () => {
  const initial = buildSampleBooking();
  assert.equal(isBookingLockingDates(initial), false);

  // 1. Provider accepts & confirms
  const step1 = applyBookingAction(initial, 'accept_confirm', {
    actorRole: 'provider',
    quoteRupees: 15000,
    note: 'Confirmed and locked on calendar',
  });
  assert.equal(step1.status, 'accepted_confirmed');
  assert.equal(step1.quote_paise, 1500000);
  assert.equal(isBookingLockingDates(step1), true);

  // 2. Provider updates to Delivered
  const step2 = applyBookingAction(step1, 'deliver', {
    actorRole: 'provider',
    dispatchNote: 'Handed over with 3 batteries',
  });
  assert.equal(step2.status, 'delivered');
  assert.equal(step2.payment_status, 'cod_collected');
  assert.equal(step2.dispatch_note, 'Handed over with 3 batteries');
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

test('2-stage equipment purchase COD lifecycle uses Book Request -> Delivered only and never locks calendar dates', () => {
  assert.deepEqual(getStagesForOrderType('purchase'), ['requested', 'delivered']);
  assert.equal(getStatusLabel('requested', 'purchase'), 'Book Request');
  assert.equal(getStatusLabel('delivered', 'purchase'), 'Delivered');

  const purchaseOrder = buildSampleBooking({
    id: 'po-test',
    order_type: 'purchase',
    listing_kind: 'equipment_sale',
    start_date: '',
    end_date: '',
    days_count: 1,
    shipping_address: 'Studio 12, Andheri West, Mumbai',
  });

  // accept_confirm is invalid for purchases
  assert.throws(() =>
    applyBookingAction(purchaseOrder, 'accept_confirm', {
      actorRole: 'provider',
      quoteRupees: 1450000,
    })
  );

  const delivered = applyBookingAction(purchaseOrder, 'deliver', {
    actorRole: 'provider',
    dispatchNote: 'Delivered & COD settled',
  });
  assert.equal(delivered.status, 'delivered');
  assert.equal(delivered.payment_status, 'cod_collected');
  assert.equal(isBookingLockingDates(delivered), false);
});

test('reconcileBookingLifecycleByDate auto-progresses during shoot dates and auto-completes after end_date', () => {
  const deliveredRental = buildSampleBooking({
    status: 'delivered',
    start_date: '2027-01-10',
    end_date: '2027-01-12',
    days_count: 3,
  });

  // Before shoot dates: stays delivered
  const before = reconcileBookingLifecycleByDate(deliveredRental, '2027-01-09');
  assert.equal(before.changed, false);
  assert.equal(before.updated.status, 'delivered');

  // During shoot dates: auto-transitions to in_progress
  const during = reconcileBookingLifecycleByDate(deliveredRental, '2027-01-10');
  assert.equal(during.changed, true);
  assert.equal(during.updated.status, 'in_progress');

  // After end_date: auto-transitions to completed with COD collected
  const after = reconcileBookingLifecycleByDate(during.updated, '2027-01-13');
  assert.equal(after.changed, true);
  assert.equal(after.updated.status, 'completed');
  assert.equal(after.updated.payment_status, 'cod_collected');

  // Purchases are never altered by schedule reconciliation
  const purchaseOrder = buildSampleBooking({
    order_type: 'purchase',
    listing_kind: 'equipment_sale',
    status: 'delivered',
    start_date: '',
    end_date: '',
  });
  const purchaseCheck = reconcileBookingLifecycleByDate(purchaseOrder, '2027-01-13');
  assert.equal(purchaseCheck.changed, false);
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

  assert.equal(l1.verified_until, null);
  assert.equal(l1.rating, null);
  assert.equal(l1.review_count, 0);
  assert.equal(l1.distance_km, null);
  assert.deepEqual(l1.specs, []);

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
