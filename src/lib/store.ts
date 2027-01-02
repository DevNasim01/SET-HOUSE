import { getMongoDb } from './mongodb';
import { CURRENT_USER } from './current-user';
import { deleteCloudinaryImages, getPublicCloudName } from './cloudinary';
import type { Db } from 'mongodb';
import {
  ListingRecord,
  ListingMediaItem,
  BookingRecord,
  NewListingInput,
  ListingFilterParams,
  BookingActionType,
  AvailabilityMode,
  PaymentChannel,
  ProviderProfileRecord,
  ProviderVerificationSummary,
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
  validateGSTIN,
  normalizeGSTIN,
  validateProviderProfileInput,
  isProviderProfileVerified,
  slugifyOwner,
  MAX_VERIFICATION_PHOTOS,
  isSafeMediaSource,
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
  const profilesCol =
    db.collection<ProviderProfileRecord>('provider_profiles');

  await Promise.all([
    listingsCol.createIndex({ id: 1 }, { unique: true }),
    listingsCol.createIndex({ owner_id: 1, active: 1 }),
    bookingsCol.createIndex({ id: 1 }, { unique: true }),
    bookingsCol.createIndex({ listing_id: 1, created_at: -1 }),
    shortlistCol.createIndex({ user_id: 1 }, { unique: true }),
    profilesCol.createIndex({ user_id: 1 }, { unique: true }),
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

function toPublicVerificationSummary(
  profile: ProviderProfileRecord | null | undefined
): ProviderVerificationSummary | null {
  if (!profile) return null;
  const verified =
    profile.verification_status === 'verified' ||
    isProviderProfileVerified(profile);
  return {
    about_bio: profile.about_bio || '',
    studio_name: profile.studio_name || profile.full_name || '',
    city: profile.city || 'Mumbai',
    pickup_address: profile.pickup_address || '',
    verification_photos: profile.verification_photos || [],
    verification_video: profile.verification_video || null,
    verified,
  };
}

async function attachPublicVerificationToListings(
  listings: ListingRecord[],
  db: Db
): Promise<ListingRecord[]> {
  if (listings.length === 0) return listings;
  const ownerIds = Array.from(
    new Set(listings.map((l) => l.owner_id).filter(Boolean))
  );
  if (ownerIds.length === 0) return listings;

  const profiles = await db
    .collection<ProviderProfileRecord>('provider_profiles')
    .find({ user_id: { $in: ownerIds } }, { projection: { _id: 0 } })
    .toArray();

  const profileMap = new Map<string, ProviderProfileRecord>();
  for (const p of profiles) {
    profileMap.set(p.user_id, p);
  }

  return listings.map((listing) => {
    const profile = profileMap.get(listing.owner_id);
    if (!profile) return listing;
    const summary = toPublicVerificationSummary(profile);
    return {
      ...listing,
      pickup_address: listing.pickup_address || profile.pickup_address || null,
      verified_until:
        summary?.verified && !listing.verified_until
          ? '2028-12-31'
          : listing.verified_until,
      owner_verification: summary,
    };
  });
}

export async function getProviderProfile(
  userId: string,
  fallback?: {
    slug?: string;
    fullName?: string;
    studioName?: string;
    city?: string;
  }
): Promise<ProviderProfileRecord> {
  const safeId = String(userId);
  const db = await ensureMongoReady();
  const existing = await db
    .collection<ProviderProfileRecord>('provider_profiles')
    .findOne({ user_id: safeId }, { projection: { _id: 0 } });

  if (existing) {
    return existing;
  }

  const fullName = fallback?.fullName || CURRENT_USER.name;
  const studioName = fallback?.studioName || fullName;
  const city = fallback?.city || 'Mumbai';

  if (safeId === CURRENT_USER.id) {
    return {
      user_id: CURRENT_USER.id,
      slug: CURRENT_USER.slug,
      full_name: CURRENT_USER.name,
      studio_name: CURRENT_USER.studioName,
      city: CURRENT_USER.city,
      pickup_address: CURRENT_USER.pickupAddress,
      about_bio: CURRENT_USER.bio,
      gst_number: CURRENT_USER.gstNumber,
      has_transacted: false,
      verification_photos: [
        {
          id: 'demo-ver-photo-1',
          kind: 'photo',
          url: 'cld-sample-5',
          caption: 'KinoGrip Studios Andheri equipment bay',
        },
      ],
      verification_video: {
        id: 'demo-ver-vid-1',
        kind: 'video',
        url: 'cld-sample-5',
        caption: 'Studio walkthrough & gear serial verification',
      },
      verification_status: 'verified',
      updated_at: new Date().toISOString(),
    };
  }

  return {
    user_id: safeId,
    slug: fallback?.slug || slugifyOwner(fullName),
    full_name: fullName,
    studio_name: studioName,
    city,
    pickup_address: '',
    about_bio: '',
    gst_number: null,
    has_transacted: false,
    verification_photos: [],
    verification_video: null,
    verification_status: 'incomplete',
    updated_at: new Date().toISOString(),
  };
}

export async function upsertProviderProfile(
  userId: string,
  input: {
    full_name?: string;
    studio_name: string;
    city: string;
    pickup_address: string;
    about_bio: string;
    gst_number?: string | null;
    verification_photos: ListingMediaItem[];
    verification_video: ListingMediaItem | null;
  }
): Promise<ProviderProfileRecord> {
  const safeId = String(userId);
  const check = validateProviderProfileInput(input);
  if (!check.valid) {
    throw new Error(check.error || 'Invalid verification profile details.');
  }

  const db = await ensureMongoReady();
  const existing = await db
    .collection<ProviderProfileRecord>('provider_profiles')
    .findOne({ user_id: safeId }, { projection: { _id: 0 } });

  const cleanPhotos: ListingMediaItem[] = (input.verification_photos || [])
    .filter((p) => p && typeof p.url === 'string' && isSafeMediaSource(p.url))
    .slice(0, MAX_VERIFICATION_PHOTOS)
    .map((p, idx) => ({
      id: p.id || `ver-photo-${idx + 1}`,
      kind: 'photo',
      url: p.url.trim(),
      public_id: p.public_id || null,
      caption: p.caption?.trim() || `Verification photo ${idx + 1}`,
    }));

  const cleanVideo: ListingMediaItem | null =
    input.verification_video &&
    typeof input.verification_video.url === 'string' &&
    isSafeMediaSource(input.verification_video.url)
      ? {
          id: input.verification_video.id || 'ver-video-1',
          kind: 'video',
          url: input.verification_video.url.trim(),
          public_id: input.verification_video.public_id || null,
          caption:
            input.verification_video.caption?.trim() ||
            'Provider & equipment walkthrough video',
        }
      : null;

  const gstNormalized = normalizeGSTIN(input.gst_number);
  const nextGst = gstNormalized || existing?.gst_number || null;

  const studioName = input.studio_name.trim();
  const fullName = input.full_name?.trim() || existing?.full_name || studioName;
  const slug = existing?.slug || slugifyOwner(studioName);

  const nextProfile: ProviderProfileRecord = {
    user_id: safeId,
    slug,
    full_name: fullName,
    studio_name: studioName,
    city: input.city.trim(),
    pickup_address: input.pickup_address.trim(),
    about_bio: input.about_bio.trim(),
    gst_number: nextGst,
    has_transacted: existing?.has_transacted || false,
    verification_photos: cleanPhotos,
    verification_video: cleanVideo,
    verification_status: 'incomplete',
    updated_at: new Date().toISOString(),
  };

  nextProfile.verification_status = isProviderProfileVerified(nextProfile)
    ? 'verified'
    : 'incomplete';

  await db
    .collection<ProviderProfileRecord>('provider_profiles')
    .updateOne({ user_id: safeId }, { $set: nextProfile }, { upsert: true });

  await db.collection<ListingRecord>('listings').updateMany(
    { owner_id: safeId },
    {
      $set: {
        owner_name: studioName,
        pickup_address: nextProfile.pickup_address,
        verified_until:
          nextProfile.verification_status === 'verified' ? '2028-12-31' : null,
      },
    }
  );

  return nextProfile;
}

async function saveUserGstOnProfile(
  db: Db,
  userId: string,
  gstNumber: string,
  fallbackName?: string
): Promise<void> {
  if (!userId) return;
  const normalized = normalizeGSTIN(gstNumber);
  if (!normalized) return;

  const existing = await db
    .collection<ProviderProfileRecord>('provider_profiles')
    .findOne({ user_id: userId }, { projection: { _id: 0 } });

  if (existing) {
    await db.collection<ProviderProfileRecord>('provider_profiles').updateOne(
      { user_id: userId },
      {
        $set: {
          gst_number: normalized,
          has_transacted: true,
          updated_at: new Date().toISOString(),
        },
      }
    );
  } else {
    const name = fallbackName || 'SetHouse Member';
    await db.collection<ProviderProfileRecord>('provider_profiles').insertOne({
      user_id: userId,
      slug: slugifyOwner(name),
      full_name: name,
      studio_name: name,
      city: 'Mumbai',
      pickup_address: '',
      about_bio: '',
      gst_number: normalized,
      has_transacted: true,
      verification_photos: [],
      verification_video: null,
      verification_status: 'incomplete',
      updated_at: new Date().toISOString(),
    });
  }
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
  const rawAll = await db
    .collection<ListingRecord>('listings')
    .find(query, { projection: { _id: 0 } })
    .toArray();

  const all = await attachPublicVerificationToListings(rawAll, db);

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

  const synced = await syncListingBookedDates(safeId);
  if (!synced) return null;

  const [listing] = await attachPublicVerificationToListings([synced], db);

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
  const ownerId = input.owner_id || CURRENT_USER.id;
  const db = await ensureMongoReady();
  const profile = await getProviderProfile(ownerId, {
    slug: input.owner_slug,
    fullName: input.owner_name,
    studioName: input.owner_name,
    city: input.city,
  });

  const record = createListingRecordFromInput(
    {
      ...input,
      owner_id: ownerId,
      owner_slug: input.owner_slug || profile.slug || CURRENT_USER.slug,
      owner_name:
        input.owner_name || profile.studio_name || CURRENT_USER.studioName,
      pickup_address:
        input.pickup_address || profile.pickup_address || input.city,
    },
    id
  );

  if (profile.verification_status === 'verified') {
    record.verified_until = '2028-12-31';
  }

  await db.collection<ListingRecord>('listings').insertOne({ ...record });

  const [enriched] = await attachPublicVerificationToListings([record], db);
  return enriched;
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
    pickup_address:
      updates.pickup_address !== undefined
        ? updates.pickup_address?.trim() || null
        : current.pickup_address || null,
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
  buyer_id?: string;
  customer_name?: string;
  buyer_gstin?: string | null;
  payment_channel?: PaymentChannel;
}): Promise<BookingRecord> {
  const safeListingId = String(input.listing_id);
  const found = await getListingById(safeListingId, input.buyer_id);
  if (!found) {
    throw new Error('Listing not found.');
  }
  const listing = found.listing;
  const isPurchase = listing.kind === 'equipment_sale';
  const db = await ensureMongoReady();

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
  }

  const buyerId = input.buyer_id || CURRENT_USER.id;
  const buyerProfile = await getProviderProfile(buyerId);
  const gstCheck = validateGSTIN(input.buyer_gstin || buyerProfile.gst_number);
  if (!gstCheck.valid) {
    throw new Error(
      gstCheck.error ||
        'GST number (15-character GSTIN) is mandatory at the time of first transaction.'
    );
  }

  const providerProfile = listing.owner_id
    ? await getProviderProfile(listing.owner_id)
    : null;

  const customerName =
    typeof input.customer_name === 'string' && input.customer_name.trim()
      ? input.customer_name.trim()
      : `${CURRENT_USER.name} (${CURRENT_USER.studioName})`;

  await saveUserGstOnProfile(db, buyerId, gstCheck.value, customerName);

  const id = isPurchase
    ? `po-${Date.now().toString(36)}`
    : `bk-${Date.now().toString(36)}`;
  const now = new Date().toISOString();
  const pickupLocation =
    listing.pickup_address ||
    listing.owner_verification?.pickup_address ||
    listing.city;

  const quoteBreakdown =
    listing.price_paise === null
      ? {
          quote_paise: null,
          hirer_fee_paise: null,
          provider_fee_paise: null,
          fee_paise: null,
          total_payable_paise: null,
          provider_net_paise: null,
        }
      : calculateBookingQuoteBreakdown(
          isPurchase ? listing.price_paise : listing.price_paise * days
        );

  const briefText =
    typeof input.brief === 'string' && input.brief.trim()
      ? input.brief.trim()
      : isPurchase
        ? `Self-pickup purchase request via SetHouse Platform Checkout for ${listing.title}.`
        : `${days}-day self-pickup booking in ${listing.city}.`;

  const channel: PaymentChannel =
    input.payment_channel === 'card' || input.payment_channel === 'netbanking'
      ? input.payment_channel
      : 'upi';

  const paymentRef = `SH-PAY-${Date.now().toString(36).toUpperCase()}`;

  const record: BookingRecord = {
    id,
    order_type: isPurchase ? 'purchase' : 'rental',
    payment_method: 'platform_online',
    payment_channel: channel,
    payment_ref: paymentRef,
    fulfillment_mode: 'pickup',
    pickup_location: pickupLocation,
    shipping_address: null,
    dispatch_note: null,
    listing_id: listing.id,
    listing_title: listing.title,
    listing_kind: listing.kind,
    listing_category_label: listing.category_label,
    listing_city: listing.city,
    owner_id: listing.owner_id,
    owner_slug: listing.owner_slug,
    buyer_id: buyerId,
    customer_name: customerName,
    provider_name: listing.owner_name,
    buyer_gstin: gstCheck.value,
    provider_gstin: providerProfile?.gst_number || null,
    start_date: start,
    end_date: end,
    days_count: days,
    brief: briefText,
    status: 'requested',
    ...quoteBreakdown,
    payment_status: 'paid_escrow',
    checklist: buildDefaultChecklist(listing.kind),
    events: [
      {
        to: 'requested',
        by_role: 'customer',
        by_name: customerName,
        at: now,
        note: isPurchase
          ? `Book Request placed via SetHouse Platform Payment (${paymentRef}) · Self-Pickup at ${pickupLocation}`
          : `Request & platform escrow placed (${paymentRef}) · Self-Pickup at ${pickupLocation}`,
      },
    ],
    review: null,
    created_at: now,
  };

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
    providerGstin?: string | null;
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
  const role = payload.actorRole || 'provider';

  let resolvedProviderGst: string | null = existing.provider_gstin || null;

  if (
    role === 'provider' &&
    (action === 'accept_confirm' || action === 'deliver')
  ) {
    const listingDoc = await db
      .collection<ListingRecord>('listings')
      .findOne({ id: existing.listing_id }, { projection: { _id: 0 } });
    const ownerId = existing.owner_id || listingDoc?.owner_id || '';
    const providerProfile = ownerId
      ? await getProviderProfile(ownerId)
      : null;

    const gstCheck = validateGSTIN(
      payload.providerGstin ||
        existing.provider_gstin ||
        providerProfile?.gst_number
    );
    if (!gstCheck.valid) {
      throw new Error(
        'Provider GST number (15-character GSTIN) is mandatory on your first transaction before confirming or handing over.'
      );
    }
    resolvedProviderGst = gstCheck.value;
    if (ownerId) {
      await saveUserGstOnProfile(
        db,
        ownerId,
        gstCheck.value,
        existing.provider_name
      );
    }
  }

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

  const updated = applyBookingAction(existing, action, {
    ...payload,
    providerGstin: resolvedProviderGst,
  });

  await db
    .collection<BookingRecord>('bookings')
    .updateOne({ id: safeBookingId }, { $set: updated });

  // If this was an equipment purchase and buyer picked it up -> settle payout & auto-remove listing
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
            note: 'Equipment was sold and picked up by another buyer.',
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
  const raw = await db
    .collection<ListingRecord>('listings')
    .find({ id: { $in: ids }, active: true }, { projection: { _id: 0 } })
    .toArray();
  return attachPublicVerificationToListings(raw, db);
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
