import { getMongoDb } from './mongodb';
import { CURRENT_USER } from './current-user';
import { deleteCloudinaryImages, getPublicCloudName } from './cloudinary';
import type { Db } from 'mongodb';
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
  collectListingCloudinaryPublicIds,
} from './rules';
import { getCategoryLabel, getKindLabel } from './taxonomy';

declare global {
  var _sethouseMongoReady: boolean | undefined;
}

const LEGACY_DEMO_LISTING_IDS = [
  'lst-fx6-mumbai',
  'lst-sale-cooke',
  'lst-alexa-mumbai',
  'lst-studio-mumbai',
  'lst-aputure-delhi',
  'lst-dop-bengaluru',
  'lst-gaffer-mumbai',
  'lst-farmhouse-alibaug',
  'lst-audio-hyd',
];

const LEGACY_DEMO_BOOKING_IDS = [
  'bk-1001',
  'bk-1005',
  'bk-1002',
  'bk-1003',
  'bk-1004',
];

async function ensureMongoReady(): Promise<Db> {
  const db = await getMongoDb();
  if (global._sethouseMongoReady) return db;

  const listingsCol = db.collection<ListingRecord>('listings');
  const bookingsCol = db.collection<BookingRecord>('bookings');
  const shortlistCol =
    db.collection<{ user_id: string; listing_ids: string[] }>('shortlists');

  await Promise.all([
    listingsCol.createIndex({ id: 1 }, { unique: true }),
    listingsCol.createIndex({ owner_id: 1, active: 1 }),
    bookingsCol.createIndex({ id: 1 }, { unique: true }),
    bookingsCol.createIndex({ listing_id: 1, created_at: -1 }),
    shortlistCol.createIndex({ user_id: 1 }, { unique: true }),
  ]);

  await Promise.all([
    listingsCol.deleteMany({ id: { $in: LEGACY_DEMO_LISTING_IDS } }),
    bookingsCol.deleteMany({ id: { $in: LEGACY_DEMO_BOOKING_IDS } }),
    shortlistCol.updateMany(
      { listing_ids: { $in: LEGACY_DEMO_LISTING_IDS } },
      { $pull: { listing_ids: { $in: LEGACY_DEMO_LISTING_IDS } } }
    ),
  ]);

  global._sethouseMongoReady = true;
  return db;
}

async function reconcileBookingsInStore(
  bookings: BookingRecord[],
  db: Db
): Promise<BookingRecord[]> {
  const updatedList: BookingRecord[] = [];

  for (const b of bookings) {
    const { updated, changed } = reconcileBookingLifecycleByDate(b);
    updatedList.push(updated);

    if (changed) {
      await db
        .collection<BookingRecord>('bookings')
        .updateOne({ id: updated.id }, { $set: updated });
    }
  }

  return updatedList;
}

async function syncListingBookedDates(
  listingId: string
): Promise<ListingRecord | null> {
  const db = await ensureMongoReady();
  const listing = await db
    .collection<ListingRecord>('listings')
    .findOne({ id: listingId }, { projection: { _id: 0 } });

  if (!listing) return null;
  const allBookingsForListing = await db
    .collection<BookingRecord>('bookings')
    .find({ listing_id: listingId }, { projection: { _id: 0 } })
    .toArray();
  const reconciledBookings = await reconcileBookingsInStore(
    allBookingsForListing,
    db
  );
  const nextBooked = new Set<string>();

  if (listing.kind !== 'equipment_sale') {
    for (const booking of reconciledBookings) {
      if (isBookingLockingDates(booking)) {
        for (const date of expandDateRange(
          booking.start_date,
          booking.end_date
        )) {
          nextBooked.add(date);
        }
      }
    }
  }

  const booked_dates = Array.from(nextBooked).sort();
  listing.booked_dates = booked_dates;
  await db
    .collection<ListingRecord>('listings')
    .updateOne({ id: listingId }, { $set: { booked_dates } });

  return listing;
}

export async function listListings(
  filters: ListingFilterParams = {},
  includeInactive = false,
  ownerId?: string
): Promise<ListingRecord[]> {
  const db = await ensureMongoReady();
  const query = ownerId ? { owner_id: String(ownerId) } : {};
  const all = await db
    .collection<ListingRecord>('listings')
    .find(query, { projection: { _id: 0 } })
    .toArray();

  if (includeInactive) {
    return [...all].sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }
  return filterAndSortListings(all, filters);
}

export async function getListingById(
  id: string,
  userId: string = CURRENT_USER.id
): Promise<{
  listing: ListingRecord;
  shortlisted: boolean;
  bookings: BookingRecord[];
} | null> {
  const safeId = String(id);
  const db = await ensureMongoReady();

  const listing = await syncListingBookedDates(safeId);
  if (!listing) return null;

  const rawBookings = await db
    .collection<BookingRecord>('bookings')
    .find({ listing_id: safeId }, { projection: { _id: 0 } })
    .toArray();
  const shortlist = await db
    .collection<{ user_id: string; listing_ids: string[] }>('shortlists')
    .findOne({ user_id: userId });
  const shortlisted = shortlist?.listing_ids.includes(safeId) ?? false;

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
      owner_id: input.owner_id || CURRENT_USER.id,
      owner_slug: input.owner_slug || CURRENT_USER.slug,
      owner_name: input.owner_name || CURRENT_USER.studioName,
    },
    id
  );

  const db = await ensureMongoReady();
  await db.collection<ListingRecord>('listings').insertOne({ ...record });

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

  const db = await ensureMongoReady();
  const result = await db
    .collection<ListingRecord>('listings')
    .updateOne({ id: safeId }, { $set: updated });
  if (!result.matchedCount) return null;

  const cloudName = getPublicCloudName();
  const oldIds = collectListingCloudinaryPublicIds(
    current.media,
    current.cover_url,
    cloudName
  );
  const nextIds = new Set(
    collectListingCloudinaryPublicIds(updated.media, updated.cover_url, cloudName)
  );
  const removedIds = oldIds.filter((pid) => !nextIds.has(pid));
  if (removedIds.length > 0) {
    const safeToDestroy = await filterUnreferencedCloudinaryIds(
      db,
      removedIds,
      safeId
    );
    if (safeToDestroy.length > 0) {
      await deleteCloudinaryImages(safeToDestroy);
    }
  }

  return updated;
}

async function filterUnreferencedCloudinaryIds(
  db: Db,
  candidateIds: string[],
  excludeListingId: string
): Promise<string[]> {
  if (candidateIds.length === 0) return [];

  const cloudName = getPublicCloudName();
  const otherListings = await db
    .collection<ListingRecord>('listings')
    .find(
      { id: { $ne: excludeListingId } },
      { projection: { media: 1, cover_url: 1, _id: 0 } }
    )
    .toArray();

  const referencedElsewhere = new Set<string>();
  for (const other of otherListings) {
    for (const pid of collectListingCloudinaryPublicIds(
      other.media,
      other.cover_url,
      cloudName
    )) {
      referencedElsewhere.add(pid);
    }
  }

  return candidateIds.filter((pid) => !referencedElsewhere.has(pid));
}

export async function deleteListing(
  id: string,
  options?: { preserveBookings?: boolean }
): Promise<{
  deleted: boolean;
  deletedBookingsCount: number;
  cloudinaryDeleted: string[];
  cloudinaryFailed: string[];
}> {
  const safeId = String(id);
  const db = await ensureMongoReady();
  const listingsCol = db.collection<ListingRecord>('listings');
  const existing = await listingsCol.findOne(
    { id: safeId },
    { projection: { _id: 0 } }
  );

  let cloudinaryDeleted: string[] = [];
  let cloudinaryFailed: string[] = [];

  if (existing) {
    const candidateIds = collectListingCloudinaryPublicIds(
      existing.media,
      existing.cover_url,
      getPublicCloudName()
    );
    const idsToDestroy = await filterUnreferencedCloudinaryIds(
      db,
      candidateIds,
      safeId
    );
    if (idsToDestroy.length > 0) {
      const cloudRes = await deleteCloudinaryImages(idsToDestroy);
      cloudinaryDeleted = cloudRes.deleted;
      cloudinaryFailed = cloudRes.failed;
    }
  }

  const res = await listingsCol.deleteOne({ id: safeId });
  await db
    .collection<{ user_id: string; listing_ids: string[] }>('shortlists')
    .updateMany(
      { listing_ids: safeId },
      { $pull: { listing_ids: safeId } }
    );

  let deletedBookingsCount = 0;
  if (!options?.preserveBookings) {
    const bookingsRes = await db
      .collection<BookingRecord>('bookings')
      .deleteMany({ listing_id: safeId });
    deletedBookingsCount = bookingsRes.deletedCount;
  }

  return {
    deleted: res.deletedCount > 0,
    deletedBookingsCount,
    cloudinaryDeleted,
    cloudinaryFailed,
  };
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

  const db = await ensureMongoReady();
  await db
    .collection<ListingRecord>('listings')
    .updateOne({ id: safeId }, { $set: { blocked_dates } });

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

  const db = await ensureMongoReady();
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

  return updated;
}

export async function listBookings(
  listingId?: string
): Promise<BookingRecord[]> {
  const db = await ensureMongoReady();
  const query = listingId ? { listing_id: String(listingId) } : {};
  const all = await db
    .collection<BookingRecord>('bookings')
    .find(query, { projection: { _id: 0 } })
    .toArray();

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
  const db = await ensureMongoReady();
  const booking = await db
    .collection<BookingRecord>('bookings')
    .findOne({ id: safeId }, { projection: { _id: 0 } });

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
      : `${CURRENT_USER.name} (${CURRENT_USER.studioName})`;
  const now = new Date().toISOString();
  const fulfillmentMode: FulfillmentMode = isPurchase
    ? 'delivery'
    : input.fulfillment_mode === 'pickup'
      ? 'pickup'
      : 'delivery';

  const quoteBreakdown =
    listing.price_paise === null
      ? {
          quote_paise: null,
          fee_paise: null,
          provider_net_paise: null,
        }
      : calculateBookingQuoteBreakdown(
          isPurchase ? listing.price_paise : listing.price_paise * days
        );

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

  const db = await ensureMongoReady();
  await db.collection<BookingRecord>('bookings').insertOne({ ...record });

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

  const db = await ensureMongoReady();

  if (action === 'accept_confirm' && existing.order_type === 'rental') {
    const requestedDates = expandDateRange(
      existing.start_date,
      existing.end_date
    );
    await db
      .collection<ListingRecord>('listings')
      .updateOne(
        { id: existing.listing_id },
        { $pull: { blocked_dates: { $in: requestedDates } } }
      );
  }

  const updated = applyBookingAction(existing, action, payload);

  await db
    .collection<BookingRecord>('bookings')
    .updateOne({ id: safeBookingId }, { $set: updated });

  // If this was an equipment purchase and it just got Delivered -> auto-remove listing & cancel competing open requests
  let listingAutoRemoved = false;
  let updatedListing: ListingRecord | null = null;

  if (
    updated.order_type === 'purchase' &&
    updated.status === 'delivered'
  ) {
    const deleteRes = await deleteListing(updated.listing_id, {
      preserveBookings: true,
    });
    listingAutoRemoved = deleteRes.deleted;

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
      await db
        .collection<BookingRecord>('bookings')
        .updateOne({ id: comp.id }, { $set: cancelledComp });
    }
  } else {
    updatedListing = await syncListingBookedDates(updated.listing_id);
  }

  // Also run automatic schedule check right away in case shoot dates are today/past
  const { updated: reconciled, changed } =
    reconcileBookingLifecycleByDate(updated);
  if (changed) {
    await db
      .collection<BookingRecord>('bookings')
      .updateOne({ id: safeBookingId }, { $set: reconciled });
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

  const db = await ensureMongoReady();
  await db
    .collection<BookingRecord>('bookings')
    .updateOne({ id: safeId }, { $set: { checklist } });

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

  const db = await ensureMongoReady();
  await db
    .collection<BookingRecord>('bookings')
    .updateOne({ id: safeId }, { $set: { review } });

  return updated;
}

export async function getShortlistedListings(
  userId: string = CURRENT_USER.id
): Promise<ListingRecord[]> {
  const db = await ensureMongoReady();
  const slDoc = await db
    .collection<{ user_id: string; listing_ids: string[] }>('shortlists')
    .findOne({ user_id: userId });
  const ids = slDoc?.listing_ids || [];
  if (ids.length === 0) return [];
  return db
    .collection<ListingRecord>('listings')
    .find({ id: { $in: ids }, active: true }, { projection: { _id: 0 } })
    .toArray();
}

export async function toggleShortlistItem(
  listingId: string,
  userId: string = CURRENT_USER.id
): Promise<boolean> {
  const safeId = String(listingId);
  const db = await ensureMongoReady();
  const shortlists = db.collection<{
    user_id: string;
    listing_ids: string[];
  }>('shortlists');
  const current = await shortlists.findOne({ user_id: userId });
  const wasShortlisted = current?.listing_ids.includes(safeId) ?? false;
  const update = wasShortlisted
    ? { $pull: { listing_ids: safeId } }
    : { $addToSet: { listing_ids: safeId } };

  await shortlists.updateOne({ user_id: userId }, update, { upsert: true });

  return !wasShortlisted;
}
