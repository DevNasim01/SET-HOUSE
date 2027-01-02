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
  validateGSTIN,
  normalizeGSTIN,
  isProviderProfileVerified,
  validateProviderProfileInput,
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

test('calculateBookingQuoteBreakdown computes 4% total fee (2% hirer/buyer + 2% provider) with free membership', () => {
  const res = calculateBookingQuoteBreakdown(1000000); // ₹10,000
  assert.equal(res.quote_paise, 1000000);
  assert.equal(res.hirer_fee_paise, 20000); // ₹200 (2% buyer/hirer)
  assert.equal(res.provider_fee_paise, 20000); // ₹200 (2% provider)
  assert.equal(res.fee_paise, 40000); // ₹400 total (4%)
  assert.equal(res.total_payable_paise, 1020000); // ₹10,200
  assert.equal(res.provider_net_paise, 980000); // ₹9,800
});

test('validateGSTIN validates mandatory 15-character Indian GSTIN format', () => {
  assert.equal(validateGSTIN('').valid, false);
  assert.equal(validateGSTIN('INVALID123').valid, false);
  assert.equal(normalizeGSTIN(' 27aapfu0939f1zv '), '27AAPFU0939F1ZV');
  const ok = validateGSTIN('27aapfu0939f1zv');
  assert.equal(ok.valid, true);
  assert.equal(ok.value, '27AAPFU0939F1ZV');
});

test('provider registration verification requires bio, pickup address, photos, and walkthrough video', () => {
  const incomplete = validateProviderProfileInput({
    studio_name: 'KinoGrip',
    city: 'Mumbai',
    pickup_address: 'Andheri West, Mumbai',
    about_bio: 'Too short',
    verification_photos: [{ id: 'p1', kind: 'photo', url: 'cld-sample-5' }],
    verification_video: null,
  });
  assert.equal(incomplete.valid, false);

  const completeInput = {
    studio_name: 'KinoGrip Studios',
    city: 'Mumbai',
    pickup_address: 'Plot 18, Andheri West, Mumbai 400053',
    about_bio:
      'Cinema camera & lighting rental house operating since 2018 with verified ARRI and Sony inventory.',
    verification_photos: [{ id: 'p1', kind: 'photo' as const, url: 'cld-sample-5' }],
    verification_video: {
      id: 'v1',
      kind: 'video' as const,
      url: 'https://res.cloudinary.com/eue7ssql/video/upload/v1/sethouse/verification-videos/studio-tour.mp4',
    },
  };
  assert.equal(validateProviderProfileInput(completeInput).valid, true);
  assert.equal(isProviderProfileVerified(completeInput), true);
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
      description: 'Mint condition in hard flight case for Self-Pickup.',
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
    payment_method: 'platform_online',
    payment_channel: 'upi',
    payment_ref: 'SH-PAY-TEST01',
    fulfillment_mode: 'pickup',
    pickup_location: 'Plot 18, Andheri West, Mumbai',
    shipping_address: null,
    dispatch_note: null,
    listing_id: 'lst-1',
    listing_title: 'Sony FX6 Kit',
    listing_kind: 'equipment_hire',
    listing_category_label: 'Cinema cameras',
    listing_city: 'Mumbai',
    owner_slug: 'kinogrip-studios',
    customer_name: 'Aarav Mehta',
    provider_name: 'KinoGrip Studios',
    buyer_gstin: '27AAPFU0939F1ZV',
    provider_gstin: '27AABCU9603R1ZM',
    start_date: '2026-12-10',
    end_date: '2026-12-11',
    days_count: 2,
    brief: '2-day ad shoot',
    status: 'requested',
    quote_paise: 1500000,
    hirer_fee_paise: 30000,
    provider_fee_paise: 30000,
    fee_paise: 60000,
    total_payable_paise: 1530000,
    provider_net_paise: 1470000,
    payment_status: 'paid_escrow',
    checklist: [],
    events: [],
    review: null,
    created_at: '2026-11-27T00:00:00.000Z',
    ...overrides,
  };
}

test('5-stage rental booking lifecycle transitions from Request -> Accept & Confirm -> Picked Up -> In Progress -> Completion', () => {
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
  assert.equal(step1.fee_paise, 60000);
  assert.equal(step1.provider_net_paise, 1470000);
  assert.equal(isBookingLockingDates(step1), true);

  // 2. Provider updates to Picked Up (Handed Over)
  const step2 = applyBookingAction(step1, 'deliver', {
    actorRole: 'provider',
    dispatchNote: 'Picked up at Andheri studio with 3 batteries',
  });
  assert.equal(step2.status, 'delivered');
  assert.equal(step2.payment_status, 'paid_escrow');
  assert.equal(step2.dispatch_note, 'Picked up at Andheri studio with 3 batteries');
  assert.equal(BOOKING_STATUS_LABELS[step2.status], 'Picked Up');

  // 3. Provider updates to In Progress (date running)
  const step3 = applyBookingAction(step2, 'start_in_progress', {
    actorRole: 'provider',
    note: 'Shoot dates active',
  });
  assert.equal(step3.status, 'in_progress');

  // 4. Completion (after date ended) releases escrow payout
  const step4 = applyBookingAction(step3, 'complete', {
    actorRole: 'provider',
    note: 'Shoot wrapped and gear returned at hub',
  });
  assert.equal(step4.status, 'completed');
  assert.equal(step4.payment_status, 'released_to_provider');
  assert.equal(step4.events.length, 4);
});

test('2-stage equipment purchase self-pickup lifecycle uses Book Request -> Picked Up & Settled only and never locks calendar dates', () => {
  assert.deepEqual(getStagesForOrderType('purchase'), ['requested', 'delivered']);
  assert.equal(getStatusLabel('requested', 'purchase'), 'Book Request');
  assert.equal(getStatusLabel('delivered', 'purchase'), 'Picked Up & Settled');

  const purchaseOrder = buildSampleBooking({
    id: 'po-test',
    order_type: 'purchase',
    listing_kind: 'equipment_sale',
    start_date: '',
    end_date: '',
    days_count: 1,
    pickup_location: 'Studio 12, Andheri West, Mumbai',
  });

  // accept_confirm is invalid for purchases
  assert.throws(() =>
    applyBookingAction(purchaseOrder, 'accept_confirm', {
      actorRole: 'provider',
      quoteRupees: 1450000,
    })
  );

  const pickedUp = applyBookingAction(purchaseOrder, 'deliver', {
    actorRole: 'provider',
    dispatchNote: 'Buyer inspected lenses & picked up at hub',
  });
  assert.equal(pickedUp.status, 'delivered');
  assert.equal(pickedUp.payment_status, 'released_to_provider');
  assert.equal(isBookingLockingDates(pickedUp), false);
});

test('reconcileBookingLifecycleByDate auto-progresses during shoot dates and auto-completes after end_date', () => {
  const pickedUpRental = buildSampleBooking({
    status: 'delivered',
    start_date: '2027-01-10',
    end_date: '2027-01-12',
    days_count: 3,
  });

  // Before shoot dates: stays delivered (Picked Up)
  const before = reconcileBookingLifecycleByDate(pickedUpRental, '2027-01-09');
  assert.equal(before.changed, false);
  assert.equal(before.updated.status, 'delivered');

  // During shoot dates: auto-transitions to in_progress
  const during = reconcileBookingLifecycleByDate(pickedUpRental, '2027-01-10');
  assert.equal(during.changed, true);
  assert.equal(during.updated.status, 'in_progress');

  // After end_date: auto-transitions to completed with payout released
  const after = reconcileBookingLifecycleByDate(during.updated, '2027-01-13');
  assert.equal(after.changed, true);
  assert.equal(after.updated.status, 'completed');
  assert.equal(after.updated.payment_status, 'released_to_provider');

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
