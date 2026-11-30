import {
  ListingKind,
  PriceUnit,
  getCategoryLabel,
  getKindLabel,
} from './taxonomy';

export type BookingStatus =
  | 'requested'
  | 'accepted_confirmed'
  | 'delivered'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type BookingActionType =
  | 'accept_confirm'
  | 'deliver'
  | 'start_in_progress'
  | 'complete'
  | 'cancel';

export const BOOKING_STAGES: BookingStatus[] = [
  'requested',
  'accepted_confirmed',
  'delivered',
  'in_progress',
  'completed',
];

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  requested: 'Request',
  accepted_confirmed: 'Accept & Confirm',
  delivered: 'Delivered',
  in_progress: 'In Progress',
  completed: 'Completion',
  cancelled: 'Cancelled',
};

export type AvailabilityMode = 'always' | 'until_date';

export interface ListingMediaItem {
  id: string;
  kind: 'photo' | 'video';
  url: string;
  caption?: string;
}

export interface ListingRecord {
  id: string;
  kind: ListingKind;
  kind_label: string;
  category: string;
  category_label: string;
  title: string;
  description: string;
  city: string;
  price_paise: number | null;
  price_unit: PriceUnit;
  condition: 'new' | 'used' | null;
  active: boolean;
  verified_until: string | null;
  owner_id: string;
  owner_slug: string;
  owner_name: string;
  owner_role: string;
  rating: number | null;
  review_count: number;
  cover_url: string | null;
  media: ListingMediaItem[];
  specs: string[];
  availability_mode: AvailabilityMode;
  available_until: string | null;
  blocked_dates: string[];
  booked_dates: string[];
  distance_km: number | null;
  created_at: string;
}

export interface BookingChecklistItem {
  item: string;
  stage: BookingStatus;
  done: boolean;
}

export interface BookingTimelineEvent {
  to: BookingStatus;
  by_role: 'customer' | 'provider';
  by_name: string;
  at: string;
  note?: string | null;
}

export interface BookingReview {
  rating: number;
  comment: string;
  created_at: string;
}

export interface BookingRecord {
  id: string;
  listing_id: string;
  listing_title: string;
  listing_kind: ListingKind;
  listing_category_label: string;
  listing_city: string;
  owner_slug: string;
  customer_name: string;
  provider_name: string;
  start_date: string;
  end_date: string;
  days_count: number;
  brief: string;
  status: BookingStatus;
  quote_paise: number | null;
  fee_paise: number | null;
  provider_net_paise: number | null;
  payment_status: 'beta_test' | 'paid';
  checklist: BookingChecklistItem[];
  events: BookingTimelineEvent[];
  review: BookingReview | null;
  created_at: string;
}

export interface NewListingInput {
  kind: ListingKind;
  category: string;
  title: string;
  description: string;
  city: string;
  price_rupees: number | null;
  price_unit: PriceUnit;
  condition?: 'new' | 'used' | null;
  active?: boolean;
  specs?: string[];
  cover_url?: string | null;
  owner_id?: string;
  owner_slug?: string;
  owner_name?: string;
  verified?: boolean;
  availability_mode?: AvailabilityMode;
  available_until?: string | null;
  blocked_dates?: string[];
}

export interface ListingFilterParams {
  q?: string;
  kind?: string;
  category?: string;
  city?: string;
  sort?: 'relevant' | 'cheapest' | 'best_rated' | 'closest';
  max_price?: number | null;
  min_rating?: number | null;
  verified_only?: boolean;
  condition?: string;
  available_from?: string;
}

export function slugifyOwner(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'owner'
  );
}

export function formatINR(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) {
    return 'Quote on request';
  }
  const rupees = paise / 100;
  return (
    '₹' +
    rupees.toLocaleString('en-IN', {
      maximumFractionDigits: 2,
    })
  );
}

export function calculateDaysBetween(
  startDate: string,
  endDate: string
): number {
  if (!startDate) return 1;
  const end = endDate || startDate;
  const s = new Date(startDate + 'T00:00:00Z');
  const e = new Date(end + 'T00:00:00Z');
  if (isNaN(s.getTime()) || isNaN(e.getTime())) return 1;
  const diffDays =
    Math.round((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
  return Math.max(1, diffDays);
}

export function expandDateRange(startDate: string, endDate: string): string[] {
  const days = calculateDaysBetween(startDate, endDate);
  const start = new Date(startDate + 'T00:00:00Z');
  if (isNaN(start.getTime())) return [];
  const dates: string[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(start.getTime() + i * 86400000);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

export function isDateAvailableForListing(
  dateStr: string,
  listing: Pick<
    ListingRecord,
    'availability_mode' | 'available_until' | 'blocked_dates' | 'booked_dates'
  >
): boolean {
  if (
    listing.availability_mode === 'until_date' &&
    listing.available_until &&
    dateStr > listing.available_until
  ) {
    return false;
  }
  if (listing.blocked_dates.includes(dateStr)) return false;
  if (listing.booked_dates.includes(dateStr)) return false;
  return true;
}

export function calculateBookingQuoteBreakdown(quotePaise: number): {
  quote_paise: number;
  fee_paise: number;
  provider_net_paise: number;
} {
  const safeQuote = Math.max(0, Math.round(quotePaise));
  const fee_paise = Math.round(safeQuote * 0.03);
  const provider_net_paise = safeQuote - fee_paise;
  return {
    quote_paise: safeQuote,
    fee_paise,
    provider_net_paise,
  };
}

export function validateListingInput(input: Partial<NewListingInput>): {
  valid: boolean;
  error?: string;
} {
  if (!input.kind) {
    return { valid: false, error: 'Please select a listing type.' };
  }
  if (!input.category) {
    return { valid: false, error: 'Please choose a category.' };
  }
  const title = (input.title || '').trim();
  if (title.length < 4) {
    return { valid: false, error: 'Title must be at least 4 characters.' };
  }
  if (title.length > 160) {
    return { valid: false, error: 'Title cannot exceed 160 characters.' };
  }
  const description = (input.description || '').trim();
  if (description.length < 10) {
    return {
      valid: false,
      error:
        'Description must be at least 10 characters with kit or service details.',
    };
  }
  const city = (input.city || '').trim();
  if (!city) {
    return { valid: false, error: 'Please enter a city.' };
  }
  if (
    input.price_rupees !== null &&
    input.price_rupees !== undefined &&
    (isNaN(Number(input.price_rupees)) || Number(input.price_rupees) < 0)
  ) {
    return { valid: false, error: 'Price must be a valid positive amount.' };
  }
  if (input.kind === 'equipment_sale' && !input.condition) {
    return {
      valid: false,
      error: 'Please select item condition (New or Used) for equipment sales.',
    };
  }
  if (
    input.availability_mode === 'until_date' &&
    (!input.available_until || !input.available_until.trim())
  ) {
    return {
      valid: false,
      error: 'Please pick an Available Till date or choose All the Time.',
    };
  }
  return { valid: true };
}

/**
 * Returns available actions for a booking.
 * - On the Provider's listing page (role === 'provider'):
 *   requested -> accept_confirm ("Accept & Confirm"), cancel ("Decline")
 *   accepted_confirmed -> deliver ("Mark as Delivered"), cancel ("Cancel")
 *   delivered -> start_in_progress ("Mark In Progress (Date Running)")
 *   in_progress -> complete ("Mark Completion (Date Ended)")
 * - On the Hirer's booking page (role === 'customer'):
 *   requested -> cancel ("Cancel Request")
 *   in_progress -> complete ("Mark Completion")
 */
export function getAvailableBookingActions(
  status: BookingStatus,
  role: 'customer' | 'provider'
): Array<{ action: BookingActionType; label: string; destructive?: boolean }> {
  const map: Record<
    BookingStatus,
    Record<
      'customer' | 'provider',
      Array<{ action: BookingActionType; label: string; destructive?: boolean }>
    >
  > = {
    requested: {
      provider: [
        { action: 'accept_confirm', label: 'Accept & Confirm' },
        { action: 'cancel', label: 'Decline Request', destructive: true },
      ],
      customer: [
        { action: 'cancel', label: 'Cancel Request', destructive: true },
      ],
    },
    accepted_confirmed: {
      provider: [
        { action: 'deliver', label: 'Update to Delivered' },
        { action: 'cancel', label: 'Cancel Booking', destructive: true },
      ],
      customer: [
        { action: 'cancel', label: 'Cancel Booking', destructive: true },
      ],
    },
    delivered: {
      provider: [
        { action: 'start_in_progress', label: 'Mark In Progress (Date Running)' },
      ],
      customer: [],
    },
    in_progress: {
      provider: [
        { action: 'complete', label: 'Mark Completion (Date Ended)' },
      ],
      customer: [
        { action: 'complete', label: 'Mark Completion' },
      ],
    },
    completed: {
      provider: [],
      customer: [],
    },
    cancelled: {
      provider: [],
      customer: [],
    },
  };

  return map[status]?.[role] || [];
}

export function applyBookingAction(
  booking: BookingRecord,
  action: BookingActionType,
  payload: {
    quoteRupees?: number | null;
    note?: string | null;
    actorRole?: 'customer' | 'provider';
  }
): BookingRecord {
  const role = payload.actorRole || 'provider';
  const allowed = getAvailableBookingActions(booking.status, role);
  if (!allowed.some((a) => a.action === action)) {
    throw new Error(
      `Action "${action}" is not allowed when booking status is "${BOOKING_STATUS_LABELS[booking.status]}".`
    );
  }

  let nextStatus: BookingStatus = booking.status;
  let quote_paise = booking.quote_paise;
  let fee_paise = booking.fee_paise;
  let provider_net_paise = booking.provider_net_paise;

  if (action === 'accept_confirm') {
    const rupees =
      payload.quoteRupees !== undefined && payload.quoteRupees !== null
        ? Number(payload.quoteRupees)
        : quote_paise
          ? Math.round(quote_paise / 100)
          : 15000;
    if (!rupees || rupees <= 0) {
      throw new Error('Please enter a valid quote amount in ₹ to confirm.');
    }
    const breakdown = calculateBookingQuoteBreakdown(Math.round(rupees * 100));
    quote_paise = breakdown.quote_paise;
    fee_paise = breakdown.fee_paise;
    provider_net_paise = breakdown.provider_net_paise;
    nextStatus = 'accepted_confirmed';
  } else if (action === 'deliver') {
    nextStatus = 'delivered';
  } else if (action === 'start_in_progress') {
    nextStatus = 'in_progress';
  } else if (action === 'complete') {
    nextStatus = 'completed';
  } else if (action === 'cancel') {
    nextStatus = 'cancelled';
  }

  const actorName =
    role === 'provider' ? booking.provider_name : booking.customer_name;

  const newEvent: BookingTimelineEvent = {
    to: nextStatus,
    by_role: role,
    by_name: actorName,
    at: new Date().toISOString(),
    note: payload.note || null,
  };

  return {
    ...booking,
    status: nextStatus,
    quote_paise,
    fee_paise,
    provider_net_paise,
    events: [...booking.events, newEvent],
  };
}

export function isBookingLockingDates(status: BookingStatus): boolean {
  return (
    status === 'accepted_confirmed' ||
    status === 'delivered' ||
    status === 'in_progress' ||
    status === 'completed'
  );
}

export function filterAndSortListings(
  listings: ListingRecord[],
  filters: ListingFilterParams
): ListingRecord[] {
  let result = listings.filter((item) => item.active);

  if (filters.kind) {
    result = result.filter((item) => item.kind === filters.kind);
  }

  if (filters.category) {
    result = result.filter((item) => item.category === filters.category);
  }

  if (filters.city && filters.city.trim()) {
    const cityLower = filters.city.trim().toLowerCase();
    result = result.filter((item) =>
      item.city.toLowerCase().includes(cityLower)
    );
  }

  if (filters.q && filters.q.trim()) {
    const qLower = filters.q.trim().toLowerCase();
    result = result.filter(
      (item) =>
        item.title.toLowerCase().includes(qLower) ||
        item.description.toLowerCase().includes(qLower) ||
        item.category_label.toLowerCase().includes(qLower) ||
        item.kind_label.toLowerCase().includes(qLower) ||
        item.owner_name.toLowerCase().includes(qLower) ||
        item.specs.some((s) => s.toLowerCase().includes(qLower))
    );
  }

  if (
    filters.max_price !== null &&
    filters.max_price !== undefined &&
    !isNaN(Number(filters.max_price)) &&
    Number(filters.max_price) > 0
  ) {
    const maxPaise = Number(filters.max_price) * 100;
    result = result.filter(
      (item) => item.price_paise !== null && item.price_paise <= maxPaise
    );
  }

  if (
    filters.min_rating !== null &&
    filters.min_rating !== undefined &&
    !isNaN(Number(filters.min_rating)) &&
    Number(filters.min_rating) > 0
  ) {
    const minR = Number(filters.min_rating);
    result = result.filter((item) => (item.rating || 0) >= minR);
  }

  if (filters.verified_only) {
    result = result.filter((item) => Boolean(item.verified_until));
  }

  if (filters.condition) {
    result = result.filter((item) => item.condition === filters.condition);
  }

  if (filters.available_from) {
    const targetDate = filters.available_from;
    result = result.filter((item) =>
      isDateAvailableForListing(targetDate, item)
    );
  }

  const sort = filters.sort || 'relevant';
  result = [...result].sort((a, b) => {
    if (sort === 'cheapest') {
      const pa = a.price_paise ?? Number.MAX_SAFE_INTEGER;
      const pb = b.price_paise ?? Number.MAX_SAFE_INTEGER;
      return pa - pb;
    }
    if (sort === 'best_rated') {
      const ra = a.rating ?? 0;
      const rb = b.rating ?? 0;
      if (rb !== ra) return rb - ra;
      return b.review_count - a.review_count;
    }
    if (sort === 'closest') {
      const da = a.distance_km ?? 9999;
      const db = b.distance_km ?? 9999;
      return da - db;
    }
    return (
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  });

  return result;
}

export function buildDefaultChecklist(
  kind: ListingKind
): BookingChecklistItem[] {
  if (kind === 'equipment_hire' || kind === 'equipment_sale') {
    return [
      {
        item: 'Pre-dispatch sensor, optics & battery check completed',
        stage: 'accepted_confirmed',
        done: false,
      },
      {
        item: 'Serial numbers & kit inventory sheet signed at delivery',
        stage: 'delivered',
        done: false,
      },
      {
        item: 'All cases, media cards & accessories returned & verified',
        stage: 'completed',
        done: false,
      },
    ];
  }
  if (kind === 'facility' || kind === 'location') {
    return [
      {
        item: 'Recce & floor power load requirement confirmed',
        stage: 'accepted_confirmed',
        done: false,
      },
      {
        item: 'Call sheet & crew entry permissions handed over',
        stage: 'delivered',
        done: false,
      },
      {
        item: 'Strike, wrap & property handover inspection signed',
        stage: 'completed',
        done: false,
      },
    ];
  }
  return [
    {
      item: 'Call sheet, shoot schedule & lookbook confirmed',
      stage: 'accepted_confirmed',
      done: false,
    },
    {
      item: 'On-set arrival & equipment check completed',
      stage: 'delivered',
      done: false,
    },
    {
      item: 'Final handover & wrap sign-off completed',
      stage: 'completed',
      done: false,
    },
  ];
}

export function createListingRecordFromInput(
  input: NewListingInput,
  id: string
): ListingRecord {
  const kind = input.kind;
  const price_paise =
    input.price_rupees !== null &&
    input.price_rupees !== undefined &&
    String(input.price_rupees) !== ''
      ? Math.round(Number(input.price_rupees) * 100)
      : null;

  const ownerName = input.owner_name || 'KinoGrip Studios Andheri';
  const ownerSlug = input.owner_slug || slugifyOwner(ownerName);
  const availabilityMode: AvailabilityMode =
    input.availability_mode === 'until_date' ? 'until_date' : 'always';

  return {
    id,
    kind,
    kind_label: getKindLabel(kind),
    category: input.category,
    category_label: getCategoryLabel(input.category),
    title: input.title.trim(),
    description: input.description.trim(),
    city: input.city.trim(),
    price_paise,
    price_unit: kind === 'equipment_sale' ? 'item' : input.price_unit || 'day',
    condition: kind === 'equipment_sale' ? input.condition || 'used' : null,
    active: input.active ?? true,
    verified_until: input.verified !== false ? '2027-06-30' : null,
    owner_id: input.owner_id || 'demo-vendor-1',
    owner_slug: ownerSlug,
    owner_name: ownerName,
    owner_role: getKindLabel(kind),
    rating: 4.9,
    review_count: 14,
    cover_url: input.cover_url || null,
    media: input.cover_url
      ? [
          {
            id: `${id}-m1`,
            kind: 'photo',
            url: input.cover_url,
            caption: input.title.trim(),
          },
        ]
      : [],
    specs:
      input.specs && input.specs.length > 0
        ? input.specs
        : [
            'Same-day pickup & dispatch',
            'SetHouse Verified partner',
            'GST invoice available',
          ],
    availability_mode: availabilityMode,
    available_until:
      availabilityMode === 'until_date' && input.available_until
        ? input.available_until
        : null,
    blocked_dates: input.blocked_dates ? [...input.blocked_dates].sort() : [],
    booked_dates: [],
    distance_km: 3.4,
    created_at: new Date().toISOString(),
  };
}
