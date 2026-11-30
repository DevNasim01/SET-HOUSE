import {
  DEMO_USER,
  DEMO_LISTINGS,
  DEMO_BOOKINGS,
  DEMO_SHORTLIST,
} from './demo-data';
import {
  ListingRecord,
  BookingRecord,
  NewListingInput,
  ListingFilterParams,
  BookingActionType,
  AvailabilityMode,
  filterAndSortListings,
  createListingRecordFromInput,
  calculateDaysBetween,
  expandDateRange,
  buildDefaultChecklist,
  applyBookingAction,
  calculateBookingQuoteBreakdown,
  isBookingLockingDates,
  isDateAvailableForListing,
} from './rules';
import { getCategoryLabel, getKindLabel } from './taxonomy';

interface DemoStoreState {
  listings: ListingRecord[];
  bookings: BookingRecord[];
  shortlist: string[];
  baseBookedDatesByListing: Record<string, string[]>;
}

declare global {
  var _sethouseDemoStore: DemoStoreState | undefined;
}

function getStore(): DemoStoreState {
  if (!global._sethouseDemoStore) {
    const baseBookedDatesByListing: Record<string, string[]> = {};
    for (const l of DEMO_LISTINGS) {
      // Preserve static demo booked dates on community listings that don't have explicit BookingRecords
      const confirmedFromBookings = new Set<string>();
      for (const b of DEMO_BOOKINGS) {
        if (b.listing_id === l.id && isBookingLockingDates(b.status)) {
          for (const d of expandDateRange(b.start_date, b.end_date)) {
            confirmedFromBookings.add(d);
          }
        }
      }
      baseBookedDatesByListing[l.id] = l.booked_dates.filter(
        (d) => !confirmedFromBookings.has(d)
      );
    }

    global._sethouseDemoStore = {
      listings: structuredClone(DEMO_LISTINGS),
      bookings: structuredClone(DEMO_BOOKINGS),
      shortlist: structuredClone(DEMO_SHORTLIST),
      baseBookedDatesByListing,
    };
  }
  return global._sethouseDemoStore;
}

/**
 * Automatically synchronizes a listing's `booked_dates` array whenever a booking
 * is confirmed (`accepted_confirmed`, `delivered`, `in_progress`, `completed`)
 * or cancelled.
 */
function syncListingBookedDates(listingId: string): ListingRecord | null {
  const store = getStore();
  const listing = store.listings.find((l) => l.id === listingId);
  if (!listing) return null;

  const baseDates = store.baseBookedDatesByListing[listingId] || [];
  const nextBooked = new Set<string>(baseDates);

  for (const b of store.bookings) {
    if (b.listing_id === listingId && isBookingLockingDates(b.status)) {
      for (const d of expandDateRange(b.start_date, b.end_date)) {
        nextBooked.add(d);
      }
    }
  }

  listing.booked_dates = Array.from(nextBooked).sort();
  return listing;
}

export async function listListings(
  filters: ListingFilterParams = {},
  includeInactive = false,
  ownerId?: string
): Promise<ListingRecord[]> {
  const store = getStore();
  let all = store.listings;

  if (ownerId) {
    all = all.filter((l) => l.owner_id === ownerId);
  }

  if (includeInactive) {
    return [...all].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }
  return filterAndSortListings(all, filters);
}

export async function getListingById(id: string): Promise<{
  listing: ListingRecord;
  shortlisted: boolean;
  bookings: BookingRecord[];
} | null> {
  const store = getStore();
  syncListingBookedDates(id);
  const listing = store.listings.find((l) => l.id === id) || null;
  if (!listing) return null;

  const bookings = store.bookings
    .filter((b) => b.listing_id === id)
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

  return {
    listing,
    shortlisted: store.shortlist.includes(id),
    bookings,
  };
}

export async function createListing(
  input: NewListingInput
): Promise<ListingRecord> {
  const id = `lst-${Date.now().toString(36)}`;
  const record = createListingRecordFromInput(
    {
      ...input,
      owner_id: input.owner_id || DEMO_USER.id,
      owner_slug: input.owner_slug || DEMO_USER.slug,
      owner_name: input.owner_name || DEMO_USER.studioName,
    },
    id
  );

  const store = getStore();
  store.baseBookedDatesByListing[id] = [];
  store.listings.unshift(record);
  return record;
}

export async function updateListing(
  id: string,
  updates: Partial<NewListingInput>
): Promise<ListingRecord | null> {
  const store = getStore();
  const idx = store.listings.findIndex((l) => l.id === id);
  if (idx === -1) return null;

  const current = store.listings[idx];
  const kind = updates.kind || current.kind;
  const category = updates.category || current.category;
  const price_paise =
    updates.price_rupees !== undefined
      ? updates.price_rupees === null || String(updates.price_rupees) === ''
        ? null
        : Math.round(Number(updates.price_rupees) * 100)
      : current.price_paise;

  const availability_mode: AvailabilityMode =
    updates.availability_mode !== undefined
      ? updates.availability_mode
      : current.availability_mode;
  const available_until =
    availability_mode === 'until_date'
      ? updates.available_until !== undefined
        ? updates.available_until
        : current.available_until
      : null;

  const updated: ListingRecord = {
    ...current,
    kind,
    kind_label: getKindLabel(kind),
    category,
    category_label: getCategoryLabel(category),
    title: updates.title !== undefined ? updates.title.trim() : current.title,
    description:
      updates.description !== undefined
        ? updates.description.trim()
        : current.description,
    city: updates.city !== undefined ? updates.city.trim() : current.city,
    price_paise,
    price_unit:
      kind === 'equipment_sale'
        ? 'item'
        : updates.price_unit || current.price_unit,
    condition:
      kind === 'equipment_sale'
        ? updates.condition || current.condition || 'used'
        : null,
    active: updates.active !== undefined ? updates.active : current.active,
    specs: updates.specs !== undefined ? updates.specs : current.specs,
    cover_url:
      updates.cover_url !== undefined ? updates.cover_url : current.cover_url,
    availability_mode,
    available_until,
    blocked_dates:
      updates.blocked_dates !== undefined
        ? [...updates.blocked_dates].sort()
        : current.blocked_dates,
  };

  store.listings[idx] = updated;
  return updated;
}

export async function deleteListing(id: string): Promise<boolean> {
  const store = getStore();
  const idx = store.listings.findIndex((l) => l.id === id);
  if (idx === -1) return false;

  store.listings.splice(idx, 1);
  store.shortlist = store.shortlist.filter((itemId) => itemId !== id);
  return true;
}

export async function toggleBlockedDate(
  listingId: string,
  dateStr: string,
  blocked: boolean
): Promise<{
  blocked_dates: string[];
  booked_dates: string[];
  availability_mode: AvailabilityMode;
  available_until: string | null;
} | null> {
  const store = getStore();
  const listing = store.listings.find((l) => l.id === listingId);
  if (!listing) return null;

  const blockedSet = new Set(listing.blocked_dates);
  if (blocked) {
    blockedSet.add(dateStr);
  } else {
    blockedSet.delete(dateStr);
  }
  listing.blocked_dates = Array.from(blockedSet).sort();

  return {
    blocked_dates: listing.blocked_dates,
    booked_dates: listing.booked_dates,
    availability_mode: listing.availability_mode,
    available_until: listing.available_until,
  };
}

export async function updateListingAvailabilityWindow(
  listingId: string,
  availabilityMode: AvailabilityMode,
  availableUntil: string | null
): Promise<ListingRecord | null> {
  const store = getStore();
  const listing = store.listings.find((l) => l.id === listingId);
  if (!listing) return null;

  listing.availability_mode = availabilityMode;
  listing.available_until =
    availabilityMode === 'until_date' && availableUntil
      ? availableUntil
      : null;

  return listing;
}

export async function listBookings(
  listingId?: string
): Promise<BookingRecord[]> {
  const store = getStore();
  let all = store.bookings;
  if (listingId) {
    all = all.filter((b) => b.listing_id === listingId);
  }
  return [...all].sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function getBookingById(
  id: string
): Promise<BookingRecord | null> {
  const store = getStore();
  return store.bookings.find((b) => b.id === id) || null;
}

export async function createBooking(input: {
  listing_id: string;
  start_date: string;
  end_date: string;
  brief: string;
  customer_name?: string;
}): Promise<BookingRecord> {
  const found = await getListingById(input.listing_id);
  if (!found) {
    throw new Error('Listing not found.');
  }
  const listing = found.listing;
  const start = input.start_date;
  const end = input.end_date || input.start_date;
  const days = calculateDaysBetween(start, end);
  const datesInRange = expandDateRange(start, end);

  const unavailableDate = datesInRange.find(
    (d) => !isDateAvailableForListing(d, listing)
  );
  if (unavailableDate) {
    throw new Error(
      `Date ${unavailableDate} is not available on this listing's calendar. Please choose open dates.`
    );
  }

  const id = `bk-${Date.now().toString(36)}`;
  const customerName =
    input.customer_name?.trim() ||
    `${DEMO_USER.name} (${DEMO_USER.studioName})`;
  const now = new Date().toISOString();

  const estimatedQuotePaise =
    listing.price_paise !== null
      ? listing.kind === 'equipment_sale'
        ? listing.price_paise
        : listing.price_paise * days
      : 1500000;
  const quoteBreakdown = calculateBookingQuoteBreakdown(estimatedQuotePaise);

  const record: BookingRecord = {
    id,
    listing_id: listing.id,
    listing_title: listing.title,
    listing_kind: listing.kind,
    listing_category_label: listing.category_label,
    listing_city: listing.city,
    owner_slug: listing.owner_slug,
    customer_name: customerName,
    provider_name: listing.owner_name,
    start_date: start,
    end_date: end,
    days_count: days,
    brief: input.brief.trim() || `${days}-day shoot inquiry in ${listing.city}.`,
    status: 'requested',
    ...quoteBreakdown,
    payment_status: 'beta_test',
    checklist: buildDefaultChecklist(listing.kind),
    events: [
      {
        to: 'requested',
        by_role: 'customer',
        by_name: customerName,
        at: now,
        note: input.brief.trim() || null,
      },
    ],
    review: null,
    created_at: now,
  };

  const store = getStore();
  store.bookings.unshift(record);

  return record;
}

export async function performBookingAction(
  bookingId: string,
  action: BookingActionType,
  payload: {
    quoteRupees?: number | null;
    note?: string | null;
    actorRole?: 'customer' | 'provider';
  }
): Promise<{ booking: BookingRecord; listing: ListingRecord | null }> {
  const store = getStore();
  const idx = store.bookings.findIndex((b) => b.id === bookingId);
  if (idx === -1) {
    throw new Error('Booking not found.');
  }

  const existing = store.bookings[idx];

  // If confirming a booking, verify none of its dates conflict with another already-confirmed booking
  if (action === 'accept_confirm') {
    const listing = store.listings.find((l) => l.id === existing.listing_id);
    if (listing) {
      const requestedDates = expandDateRange(
        existing.start_date,
        existing.end_date
      );
      // Remove any blocked_dates that overlap if owner explicitly accepts & confirms a booking for those dates
      listing.blocked_dates = listing.blocked_dates.filter(
        (d) => !requestedDates.includes(d)
      );
    }
  }

  const updated = applyBookingAction(existing, action, payload);
  store.bookings[idx] = updated;

  // Automatically refresh the listing's calendar booked_dates whenever booking status changes!
  const updatedListing = syncListingBookedDates(updated.listing_id);

  return {
    booking: updated,
    listing: updatedListing,
  };
}

export async function updateBookingChecklist(
  bookingId: string,
  itemText: string,
  done: boolean
): Promise<BookingRecord> {
  const store = getStore();
  const idx = store.bookings.findIndex((b) => b.id === bookingId);
  if (idx === -1) {
    throw new Error('Booking not found.');
  }

  const existing = store.bookings[idx];
  const checklist = existing.checklist.map((c) =>
    c.item === itemText ? { ...c, done } : c
  );
  const updated: BookingRecord = {
    ...existing,
    checklist,
  };

  store.bookings[idx] = updated;
  return updated;
}

export async function addBookingReview(
  bookingId: string,
  rating: number,
  comment: string
): Promise<BookingRecord> {
  const store = getStore();
  const idx = store.bookings.findIndex((b) => b.id === bookingId);
  if (idx === -1) {
    throw new Error('Booking not found.');
  }

  const existing = store.bookings[idx];
  const safeRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
  const review = {
    rating: safeRating,
    comment: comment.trim(),
    created_at: new Date().toISOString(),
  };

  const updated: BookingRecord = {
    ...existing,
    review,
  };

  store.bookings[idx] = updated;
  return updated;
}

export function getShortlistedListings(): ListingRecord[] {
  const store = getStore();
  return store.listings.filter((l) => store.shortlist.includes(l.id));
}

export function toggleShortlistItem(listingId: string): boolean {
  const store = getStore();
  const idx = store.shortlist.indexOf(listingId);
  if (idx !== -1) {
    store.shortlist.splice(idx, 1);
    return false;
  } else {
    store.shortlist.push(listingId);
    return true;
  }
}
