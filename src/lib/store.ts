import { getMongoDb } from './mongodb';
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
  FulfillmentMode,
  filterAndSortListings,
  createListingRecordFromInput,
  calculateDaysBetween,
  expandDateRange,
  buildDefaultChecklist,
  applyBookingAction,
  calculateBookingQuoteBreakdown,
  isBookingLockingDates,
  isDateAvailableForListing,
  reconcileBookingLifecycleByDate,
  normalizeListingMedia,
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
  var _sethouseMongoSeeded: boolean | undefined;
}

function getLocalStore(): DemoStoreState {
  if (!global._sethouseDemoStore) {
    const baseBookedDatesByListing: Record<string, string[]> = {};
    for (const l of DEMO_LISTINGS) {
      const confirmedFromBookings = new Set<string>();
      for (const b of DEMO_BOOKINGS) {
        if (b.listing_id === l.id && isBookingLockingDates(b)) {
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

async function ensureMongoSeeded() {
  const db = await getMongoDb();
  if (!db) return null;

  if (global._sethouseMongoSeeded) return db;

  try {
    const listingsCol = db.collection<ListingRecord>('listings');
    const bookingsCol = db.collection<BookingRecord>('bookings');
    const shortlistCol = db.collection<{ user_id: string; listing_ids: string[] }>('shortlists');

    await Promise.all([
      listingsCol.createIndex({ id: 1 }, { unique: true }),
      listingsCol.createIndex({ owner_id: 1, active: 1 }),
      bookingsCol.createIndex({ id: 1 }, { unique: true }),
      bookingsCol.createIndex({ listing_id: 1, created_at: -1 }),
      shortlistCol.createIndex({ user_id: 1 }, { unique: true }),
    ]);

    const listingCount = await listingsCol.countDocuments();
    if (listingCount === 0) {
      await listingsCol.insertMany(structuredClone(DEMO_LISTINGS));
    }

    const bookingCount = await bookingsCol.countDocuments();
    if (bookingCount === 0) {
      await bookingsCol.insertMany(structuredClone(DEMO_BOOKINGS));
    }

    const shortlistDoc = await shortlistCol.findOne({ user_id: DEMO_USER.id });
    if (!shortlistDoc) {
      await shortlistCol.insertOne({
        user_id: DEMO_USER.id,
        listing_ids: structuredClone(DEMO_SHORTLIST),
      });
    }

    global._sethouseMongoSeeded = true;
    return db;
  } catch {
    return null;
  }
}

async function reconcileBookingsInStore(
  bookings: BookingRecord[],
  db: Awaited<ReturnType<typeof ensureMongoSeeded>>
): Promise<BookingRecord[]> {
  const local = getLocalStore();
  const updatedList: BookingRecord[] = [];

  for (const b of bookings) {
    const { updated, changed } = reconcileBookingLifecycleByDate(b);
    updatedList.push(updated);

    if (changed) {
      const localIdx = local.bookings.findIndex((item) => item.id === updated.id);
      if (localIdx !== -1) {
        local.bookings[localIdx] = updated;
      }
      if (db) {
        await db
          .collection<BookingRecord>('bookings')
          .updateOne({ id: updated.id }, { $set: updated });
      }
    }
  }

  return updatedList;
}

async function syncListingBookedDates(
  listingId: string
): Promise<ListingRecord | null> {
  const db = await ensureMongoSeeded();
  const local = getLocalStore();

  let listing: ListingRecord | null = null;
  let allBookingsForListing: BookingRecord[] = [];

  if (db) {
    listing = await db
      .collection<ListingRecord>('listings')
      .findOne({ id: listingId }, { projection: { _id: 0 } });
    allBookingsForListing = await db
      .collection<BookingRecord>('bookings')
      .find({ listing_id: listingId }, { projection: { _id: 0 } })
      .toArray();
  } else {
    listing = local.listings.find((l) => l.id === listingId) || null;
    allBookingsForListing = local.bookings.filter(
      (b) => b.listing_id === listingId
    );
  }

  if (!listing) return null;
  if (listing.kind === 'equipment_sale') {
    listing.booked_dates = [];
    return listing;
  }

  const baseDates = local.baseBookedDatesByListing[listingId] || [];
  const nextBooked = new Set<string>(baseDates);

  for (const b of allBookingsForListing) {
    if (isBookingLockingDates(b)) {
      for (const d of expandDateRange(b.start_date, b.end_date)) {
        nextBooked.add(d);
      }
    }
  }

  const booked_dates = Array.from(nextBooked).sort();
  listing.booked_dates = booked_dates;

  const localListing = local.listings.find((l) => l.id === listingId);
  if (localListing) {
    localListing.booked_dates = booked_dates;
  }

  if (db) {
    await db
      .collection<ListingRecord>('listings')
      .updateOne({ id: listingId }, { $set: { booked_dates } });
  }

  return listing;
}

export async function listListings(
  filters: ListingFilterParams = {},
  includeInactive = false,
  ownerId?: string
): Promise<ListingRecord[]> {
  const db = await ensureMongoSeeded();
  let all: ListingRecord[];

  if (db) {
    const query = ownerId ? { owner_id: String(ownerId) } : {};
    all = await db
      .collection<ListingRecord>('listings')
      .find(query, { projection: { _id: 0 } })
      .toArray();
  } else {
    all = getLocalStore().listings;
    if (ownerId) {
      all = all.filter((l) => l.owner_id === ownerId);
    }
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
  const safeId = String(id);
  const db = await ensureMongoSeeded();
  const local = getLocalStore();

  const listing = await syncListingBookedDates(safeId);
  if (!listing) return null;

  let rawBookings: BookingRecord[];
  let shortlisted = local.shortlist.includes(safeId);

  if (db) {
    rawBookings = await db
      .collection<BookingRecord>('bookings')
      .find({ listing_id: safeId }, { projection: { _id: 0 } })
      .toArray();
    const slDoc = await db
      .collection<{ user_id: string; listing_ids: string[] }>('shortlists')
      .findOne({ user_id: DEMO_USER.id });
    if (slDoc) {
      shortlisted = slDoc.listing_ids.includes(safeId);
    }
  } else {
    rawBookings = local.bookings.filter((b) => b.listing_id === safeId);
  }

  const reconciled = await reconcileBookingsInStore(rawBookings, db);
  const bookings = reconciled.sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  return {
    listing,
    shortlisted,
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

  const local = getLocalStore();
  local.baseBookedDatesByListing[id] = [];
  local.listings.unshift(record);

  const db = await ensureMongoSeeded();
  if (db) {
    await db.collection<ListingRecord>('listings').insertOne({ ...record });
  }

  return record;
}

export async function updateListing(
  id: string,
  updates: Partial<NewListingInput>
): Promise<ListingRecord | null> {
  const safeId = String(id);
  const found = await getListingById(safeId);
  if (!found) return null;

  const current = found.listing;
  const kind = updates.kind || current.kind;
  const isSale = kind === 'equipment_sale';
  const category = updates.category || current.category;
  const price_paise =
    updates.price_rupees !== undefined
      ? updates.price_rupees === null || String(updates.price_rupees) === ''
        ? null
        : Math.round(Number(updates.price_rupees) * 100)
      : current.price_paise;

  const availability_mode: AvailabilityMode = isSale
    ? 'always'
    : updates.availability_mode !== undefined
      ? updates.availability_mode
      : current.availability_mode;
  const available_until =
    !isSale && availability_mode === 'until_date'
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
    title:
      typeof updates.title === 'string'
        ? updates.title.trim()
        : current.title,
    description:
      typeof updates.description === 'string'
        ? updates.description.trim()
        : current.description,
    city:
      typeof updates.city === 'string' ? updates.city.trim() : current.city,
    price_paise,
    price_unit: isSale ? 'item' : updates.price_unit || current.price_unit,
    condition: isSale ? updates.condition || current.condition || 'used' : null,
    active: updates.active !== undefined ? updates.active : current.active,
    specs: updates.specs !== undefined ? updates.specs : current.specs,
    ...normalizeListingMedia(
      updates.media !== undefined ? updates.media : current.media,
      updates.cover_url !== undefined ? updates.cover_url : current.cover_url,
      safeId,
      typeof updates.title === 'string' ? updates.title.trim() : current.title
    ),
    availability_mode,
    available_until,
    blocked_dates: isSale
      ? []
      : updates.blocked_dates !== undefined
        ? [...updates.blocked_dates].sort()
        : current.blocked_dates,
    booked_dates: isSale ? [] : current.booked_dates,
  };

  const local = getLocalStore();
  const idx = local.listings.findIndex((l) => l.id === safeId);
  if (idx !== -1) {
    local.listings[idx] = updated;
  }

  const db = await ensureMongoSeeded();
  if (db) {
    await db
      .collection<ListingRecord>('listings')
      .updateOne({ id: safeId }, { $set: updated });
  }

  return updated;
}

export async function deleteListing(id: string): Promise<boolean> {
  const safeId = String(id);
  const local = getLocalStore();
  const idx = local.listings.findIndex((l) => l.id === safeId);
  const existedLocally = idx !== -1;

  if (existedLocally) {
    local.listings.splice(idx, 1);
  }
  local.shortlist = local.shortlist.filter((itemId) => itemId !== safeId);

  const db = await ensureMongoSeeded();
  if (db) {
    const res = await db
      .collection<ListingRecord>('listings')
      .deleteOne({ id: safeId });
    await db
      .collection<{ user_id: string; listing_ids: string[] }>('shortlists')
      .updateOne(
        { user_id: DEMO_USER.id },
        { $pull: { listing_ids: safeId } }
      );
    return existedLocally || res.deletedCount > 0;
  }

  return existedLocally;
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
  const safeId = String(listingId);
  const safeDate = String(dateStr);
  const found = await getListingById(safeId);
  if (!found) return null;

  const blockedSet = new Set(found.listing.blocked_dates);
  if (blocked) {
    blockedSet.add(safeDate);
  } else {
    blockedSet.delete(safeDate);
  }
  const blocked_dates = Array.from(blockedSet).sort();

  const local = getLocalStore();
  const listing = local.listings.find((l) => l.id === safeId);
  if (listing) {
    listing.blocked_dates = blocked_dates;
  }

  const db = await ensureMongoSeeded();
  if (db) {
    await db
      .collection<ListingRecord>('listings')
      .updateOne({ id: safeId }, { $set: { blocked_dates } });
  }

  return {
    blocked_dates,
    booked_dates: found.listing.booked_dates,
    availability_mode: found.listing.availability_mode,
    available_until: found.listing.available_until,
  };
}

export async function updateListingAvailabilityWindow(
  listingId: string,
  availabilityMode: AvailabilityMode,
  availableUntil: string | null
): Promise<ListingRecord | null> {
  const safeId = String(listingId);
  const found = await getListingById(safeId);
  if (!found) return null;

  const nextUntil =
    availabilityMode === 'until_date' && availableUntil
      ? String(availableUntil)
      : null;

  const updated: ListingRecord = {
    ...found.listing,
    availability_mode: availabilityMode,
    available_until: nextUntil,
  };

  const local = getLocalStore();
  const idx = local.listings.findIndex((l) => l.id === safeId);
  if (idx !== -1) {
    local.listings[idx] = updated;
  }

  const db = await ensureMongoSeeded();
  if (db) {
    await db
      .collection<ListingRecord>('listings')
      .updateOne(
        { id: safeId },
        {
          $set: {
            availability_mode: availabilityMode,
            available_until: nextUntil,
          },
        }
      );
  }

  return updated;
}

export async function listBookings(
  listingId?: string
): Promise<BookingRecord[]> {
  const db = await ensureMongoSeeded();
  let all: BookingRecord[];

  if (db) {
    const query = listingId ? { listing_id: String(listingId) } : {};
    all = await db
      .collection<BookingRecord>('bookings')
      .find(query, { projection: { _id: 0 } })
      .toArray();
  } else {
    all = getLocalStore().bookings;
    if (listingId) {
      all = all.filter((b) => b.listing_id === listingId);
    }
  }

  const reconciled = await reconcileBookingsInStore(all, db);
  return reconciled.sort(
    (a, b) =>
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function getBookingById(
  id: string
): Promise<BookingRecord | null> {
  const safeId = String(id);
  const db = await ensureMongoSeeded();
  let booking: BookingRecord | null = null;

  if (db) {
    booking = await db
      .collection<BookingRecord>('bookings')
      .findOne({ id: safeId }, { projection: { _id: 0 } });
  } else {
    booking = getLocalStore().bookings.find((b) => b.id === safeId) || null;
  }

  if (!booking) return null;
  const [reconciled] = await reconcileBookingsInStore([booking], db);
  return reconciled;
}

export async function createBooking(input: {
  listing_id: string;
  start_date?: string;
  end_date?: string;
  brief: string;
  customer_name?: string;
  fulfillment_mode?: FulfillmentMode;
  shipping_address?: string | null;
}): Promise<BookingRecord> {
  const safeListingId = String(input.listing_id);
  const found = await getListingById(safeListingId);
  if (!found) {
    throw new Error('Listing not found.');
  }
  const listing = found.listing;
  const isPurchase = listing.kind === 'equipment_sale';

  let start = '';
  let end = '';
  let days = 1;

  if (!isPurchase) {
    if (!input.start_date) {
      throw new Error('Please pick available shoot dates on the calendar.');
    }
    start = String(input.start_date);
    end = String(input.end_date || input.start_date);
    days = calculateDaysBetween(start, end);
    const datesInRange = expandDateRange(start, end);

    const unavailableDate = datesInRange.find(
      (d) => !isDateAvailableForListing(d, listing)
    );
    if (unavailableDate) {
      throw new Error(
        `Date ${unavailableDate} is not available on this listing's calendar. Please choose open dates.`
      );
    }
  } else {
    if (!input.shipping_address || !input.shipping_address.trim()) {
      throw new Error(
        'Please enter a delivery address for Cash on Delivery shipping.'
      );
    }
  }

  const id = isPurchase
    ? `po-${Date.now().toString(36)}`
    : `bk-${Date.now().toString(36)}`;
  const customerName =
    typeof input.customer_name === 'string' && input.customer_name.trim()
      ? input.customer_name.trim()
      : `${DEMO_USER.name} (${DEMO_USER.studioName})`;
  const now = new Date().toISOString();
  const fulfillmentMode: FulfillmentMode = isPurchase
    ? 'delivery'
    : input.fulfillment_mode === 'pickup'
      ? 'pickup'
      : 'delivery';

  const estimatedQuotePaise =
    listing.price_paise !== null
      ? isPurchase
        ? listing.price_paise
        : listing.price_paise * days
      : 1500000;
  const quoteBreakdown = calculateBookingQuoteBreakdown(estimatedQuotePaise);

  const briefText =
    typeof input.brief === 'string' && input.brief.trim()
      ? input.brief.trim()
      : isPurchase
        ? `Purchase order (Cash on Delivery) for ${listing.title}.`
        : `${days}-day shoot inquiry in ${listing.city}.`;

  const record: BookingRecord = {
    id,
    order_type: isPurchase ? 'purchase' : 'rental',
    payment_method: 'cash_on_delivery',
    fulfillment_mode: fulfillmentMode,
    shipping_address: input.shipping_address?.trim() || null,
    dispatch_note: null,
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
    brief: briefText,
    status: 'requested',
    ...quoteBreakdown,
    payment_status: 'cod_pending',
    checklist: buildDefaultChecklist(listing.kind),
    events: [
      {
        to: 'requested',
        by_role: 'customer',
        by_name: customerName,
        at: now,
        note: isPurchase
          ? `Book Request placed (Cash on Delivery) · Ship to: ${input.shipping_address?.trim()}`
          : briefText,
      },
    ],
    review: null,
    created_at: now,
  };

  const local = getLocalStore();
  local.bookings.unshift(record);

  const db = await ensureMongoSeeded();
  if (db) {
    await db.collection<BookingRecord>('bookings').insertOne({ ...record });
  }

  return record;
}

export async function performBookingAction(
  bookingId: string,
  action: BookingActionType,
  payload: {
    quoteRupees?: number | null;
    note?: string | null;
    dispatchNote?: string | null;
    actorRole?: 'customer' | 'provider';
  }
): Promise<{
  booking: BookingRecord;
  listing: ListingRecord | null;
  listingAutoRemoved: boolean;
}> {
  const safeBookingId = String(bookingId);
  const existing = await getBookingById(safeBookingId);
  if (!existing) {
    throw new Error('Booking not found.');
  }

  const local = getLocalStore();
  const db = await ensureMongoSeeded();

  if (action === 'accept_confirm' && existing.order_type === 'rental') {
    const requestedDates = expandDateRange(
      existing.start_date,
      existing.end_date
    );
    const localListing = local.listings.find(
      (l) => l.id === existing.listing_id
    );
    if (localListing) {
      localListing.blocked_dates = localListing.blocked_dates.filter(
        (d) => !requestedDates.includes(d)
      );
    }
    if (db) {
      await db
        .collection<ListingRecord>('listings')
        .updateOne(
          { id: existing.listing_id },
          { $pull: { blocked_dates: { $in: requestedDates } } }
        );
    }
  }

  const updated = applyBookingAction(existing, action, payload);

  const localIdx = local.bookings.findIndex((b) => b.id === safeBookingId);
  if (localIdx !== -1) {
    local.bookings[localIdx] = updated;
  }
  if (db) {
    await db
      .collection<BookingRecord>('bookings')
      .updateOne({ id: safeBookingId }, { $set: updated });
  }

  // If this was an equipment purchase and it just got Delivered -> auto-remove listing & cancel competing open requests
  let listingAutoRemoved = false;
  let updatedListing: ListingRecord | null = null;

  if (
    updated.order_type === 'purchase' &&
    updated.status === 'delivered'
  ) {
    listingAutoRemoved = await deleteListing(updated.listing_id);

    // Gracefully cancel any other competing pending purchase requests on the sold item
    const competing = (await listBookings(updated.listing_id)).filter(
      (b) => b.id !== updated.id && b.status === 'requested'
    );
    for (const comp of competing) {
      const cancelledComp: BookingRecord = {
        ...comp,
        status: 'cancelled',
        events: [
          ...comp.events,
          {
            to: 'cancelled',
            by_role: 'system',
            by_name: 'SetHouse Order Sync',
            at: new Date().toISOString(),
            note: 'Equipment was sold and delivered to another buyer.',
          },
        ],
      };
      const cIdx = local.bookings.findIndex((b) => b.id === comp.id);
      if (cIdx !== -1) local.bookings[cIdx] = cancelledComp;
      if (db) {
        await db
          .collection<BookingRecord>('bookings')
          .updateOne({ id: comp.id }, { $set: cancelledComp });
      }
    }
  } else {
    updatedListing = await syncListingBookedDates(updated.listing_id);
  }

  // Also run automatic schedule check right away in case shoot dates are today/past
  const { updated: reconciled, changed } =
    reconcileBookingLifecycleByDate(updated);
  if (changed) {
    if (localIdx !== -1) local.bookings[localIdx] = reconciled;
    if (db) {
      await db
        .collection<BookingRecord>('bookings')
        .updateOne({ id: safeBookingId }, { $set: reconciled });
    }
  }

  return {
    booking: reconciled,
    listing: updatedListing,
    listingAutoRemoved,
  };
}

export async function updateBookingChecklist(
  bookingId: string,
  itemText: string,
  done: boolean
): Promise<BookingRecord> {
  const safeId = String(bookingId);
  const existing = await getBookingById(safeId);
  if (!existing) {
    throw new Error('Booking not found.');
  }

  const checklist = existing.checklist.map((c) =>
    c.item === itemText ? { ...c, done } : c
  );
  const updated: BookingRecord = {
    ...existing,
    checklist,
  };

  const local = getLocalStore();
  const idx = local.bookings.findIndex((b) => b.id === safeId);
  if (idx !== -1) {
    local.bookings[idx] = updated;
  }

  const db = await ensureMongoSeeded();
  if (db) {
    await db
      .collection<BookingRecord>('bookings')
      .updateOne({ id: safeId }, { $set: { checklist } });
  }

  return updated;
}

export async function addBookingReview(
  bookingId: string,
  rating: number,
  comment: string
): Promise<BookingRecord> {
  const safeId = String(bookingId);
  const existing = await getBookingById(safeId);
  if (!existing) {
    throw new Error('Booking not found.');
  }

  const safeRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
  const review = {
    rating: safeRating,
    comment: String(comment || '').trim(),
    created_at: new Date().toISOString(),
  };

  const updated: BookingRecord = {
    ...existing,
    review,
  };

  const local = getLocalStore();
  const idx = local.bookings.findIndex((b) => b.id === safeId);
  if (idx !== -1) {
    local.bookings[idx] = updated;
  }

  const db = await ensureMongoSeeded();
  if (db) {
    await db
      .collection<BookingRecord>('bookings')
      .updateOne({ id: safeId }, { $set: { review } });
  }

  return updated;
}

export async function getShortlistedListings(): Promise<ListingRecord[]> {
  const db = await ensureMongoSeeded();
  const local = getLocalStore();

  if (db) {
    const slDoc = await db
      .collection<{ user_id: string; listing_ids: string[] }>('shortlists')
      .findOne({ user_id: DEMO_USER.id });
    const ids = slDoc?.listing_ids || [];
    if (ids.length === 0) return [];
    return await db
      .collection<ListingRecord>('listings')
      .find({ id: { $in: ids } }, { projection: { _id: 0 } })
      .toArray();
  }

  return local.listings.filter((l) => local.shortlist.includes(l.id));
}

export async function toggleShortlistItem(listingId: string): Promise<boolean> {
  const safeId = String(listingId);
  const local = getLocalStore();
  const idx = local.shortlist.indexOf(safeId);
  let nextShortlisted: boolean;

  if (idx !== -1) {
    local.shortlist.splice(idx, 1);
    nextShortlisted = false;
  } else {
    local.shortlist.push(safeId);
    nextShortlisted = true;
  }

  const db = await ensureMongoSeeded();
  if (db) {
    if (nextShortlisted) {
      await db
        .collection<{ user_id: string; listing_ids: string[] }>('shortlists')
        .updateOne(
          { user_id: DEMO_USER.id },
          { $addToSet: { listing_ids: safeId } },
          { upsert: true }
        );
    } else {
      await db
        .collection<{ user_id: string; listing_ids: string[] }>('shortlists')
        .updateOne(
          { user_id: DEMO_USER.id },
          { $pull: { listing_ids: safeId } }
        );
    }
  }

  return nextShortlisted;
}
