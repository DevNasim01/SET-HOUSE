import {
  ListingKind,
  PriceUnit,
  getCategoryLabel,
  getKindLabel,
} from './taxonomy';

export type OrderType = 'rental' | 'purchase';
export type PaymentMethod = 'platform_online' | 'cash_on_delivery';
export type PaymentChannel = 'upi' | 'card' | 'netbanking';
export type FulfillmentMode = 'pickup' | 'delivery';

export const HIRER_FEE_RATE = 0.02;
export const PROVIDER_FEE_RATE = 0.02;
export const TOTAL_PLATFORM_FEE_RATE = 0.04;
export const MEMBERSHIP_FEE_PAISE = 0;

export const GSTIN_REGEX =
  /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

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

export const PURCHASE_STAGES: BookingStatus[] = ['requested', 'delivered'];

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  requested: 'Request',
  accepted_confirmed: 'Accept & Confirm',
  delivered: 'Picked Up',
  in_progress: 'In Progress',
  completed: 'Completion',
  cancelled: 'Cancelled',
};

export const PURCHASE_STATUS_LABELS: Record<BookingStatus, string> = {
  requested: 'Book Request',
  accepted_confirmed: 'Book Request',
  delivered: 'Picked Up & Settled',
  in_progress: 'Picked Up & Settled',
  completed: 'Picked Up & Settled',
  cancelled: 'Cancelled',
};

export function getStatusLabel(
  status: BookingStatus,
  orderType: OrderType = 'rental'
): string {
  if (orderType === 'purchase') {
    return PURCHASE_STATUS_LABELS[status] || status;
  }
  return BOOKING_STATUS_LABELS[status] || status;
}

export function getStagesForOrderType(
  orderType: OrderType = 'rental'
): BookingStatus[] {
  return orderType === 'purchase' ? PURCHASE_STAGES : BOOKING_STAGES;
}

export type AvailabilityMode = 'always' | 'until_date';

export const MAX_LISTING_PHOTOS = 4;
export const MAX_VERIFICATION_PHOTOS = 4;

export interface ListingMediaItem {
  id: string;
  kind: 'photo' | 'video';
  url: string;
  public_id?: string | null;
  caption?: string;
}

export interface ProviderVerificationSummary {
  about_bio: string;
  studio_name: string;
  city: string;
  pickup_address: string;
  verification_photos: ListingMediaItem[];
  verification_video: ListingMediaItem | null;
  verified: boolean;
}

export interface ProviderProfileRecord {
  user_id: string;
  slug: string;
  full_name: string;
  studio_name: string;
  city: string;
  pickup_address: string;
  about_bio: string;
  gst_number: string | null;
  has_transacted: boolean;
  verification_photos: ListingMediaItem[];
  verification_video: ListingMediaItem | null;
  verification_status: 'verified' | 'incomplete';
  updated_at: string;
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
  pickup_address?: string | null;
  owner_verification?: ProviderVerificationSummary | null;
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
  by_role: 'customer' | 'provider' | 'system';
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
  order_type: OrderType;
  payment_method: PaymentMethod;
  payment_channel?: PaymentChannel;
  payment_ref?: string | null;
  fulfillment_mode: FulfillmentMode;
  pickup_location?: string | null;
  shipping_address: string | null;
  dispatch_note: string | null;
  listing_id: string;
  listing_title: string;
  listing_kind: ListingKind;
  listing_category_label: string;
  listing_city: string;
  owner_id?: string;
  owner_slug: string;
  buyer_id?: string;
  customer_name: string;
  provider_name: string;
  buyer_gstin?: string | null;
  provider_gstin?: string | null;
  start_date: string;
  end_date: string;
  days_count: number;
  brief: string;
  status: BookingStatus;
  quote_paise: number | null;
  hirer_fee_paise?: number | null;
  provider_fee_paise?: number | null;
  fee_paise: number | null;
  total_payable_paise?: number | null;
  provider_net_paise: number | null;
  payment_status:
    | 'paid_escrow'
    | 'released_to_provider'
    | 'cod_pending'
    | 'cod_collected';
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
  pickup_address?: string | null;
  price_rupees: number | null;
  price_unit: PriceUnit;
  condition?: 'new' | 'used' | null;
  active?: boolean;
  specs?: string[];
  cover_url?: string | null;
  media?: ListingMediaItem[];
  owner_id?: string;
  owner_slug?: string;
  owner_name?: string;
  availability_mode?: AvailabilityMode;
  available_until?: string | null;
  blocked_dates?: string[];
}

export function isSafeMediaSource(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed || trimmed.length > 500) return false;
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:') ||
    trimmed.includes('..') ||
    /\s/.test(trimmed)
  ) {
    return false;
  }
  if (lower.startsWith('https://')) {
    return true;
  }
  // Allow valid Cloudinary public_id (e.g. "cld-sample-5" or "sethouse/listings/abc_1")
  return /^[a-zA-Z0-9][a-zA-Z0-9_./-]*$/.test(trimmed);
}

export function isCloudinarySampleId(publicId: string): boolean {
  const trimmed = publicId.trim();
  return /^cld-sample(-\d+)?$/i.test(trimmed) || /^sample$/i.test(trimmed);
}

export function extractCloudinaryPublicIdFromUrl(
  rawUrl: string,
  expectedCloudName?: string | null
): string | null {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed || !isSafeMediaSource(trimmed)) return null;

  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname !== 'res.cloudinary.com') {
      return null;
    }

    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length < 4) return null;

    const cloudName = decodeURIComponent(segments[0]);
    if (expectedCloudName && cloudName !== expectedCloudName) {
      return null;
    }

    const uploadIdx = segments.indexOf('upload');
    if (uploadIdx === -1 || uploadIdx + 1 >= segments.length) {
      return null;
    }

    const afterUpload = segments.slice(uploadIdx + 1);
    const versionIdx = afterUpload.findIndex((seg) => /^v\d+$/.test(seg));

    let idSegments: string[];
    if (versionIdx !== -1) {
      idSegments = afterUpload.slice(versionIdx + 1);
    } else {
      let startIdx = 0;
      while (
        startIdx < afterUpload.length - 1 &&
        (afterUpload[startIdx].includes(',') ||
          /^[a-z]{1,3}_[^/]+$/.test(afterUpload[startIdx]))
      ) {
        startIdx++;
      }
      idSegments = afterUpload.slice(startIdx);
    }

    if (idSegments.length === 0) return null;
    const joined = idSegments.map((s) => decodeURIComponent(s)).join('/');
    const withoutExt = joined.replace(/\.[^/.]+$/, '');
    if (!withoutExt || withoutExt.includes('..')) return null;

    return withoutExt;
  } catch {
    return null;
  }
}

export function collectListingCloudinaryPublicIds(
  media: ListingMediaItem[] | undefined | null,
  coverUrl: string | undefined | null,
  expectedCloudName?: string | null
): string[] {
  const ids = new Set<string>();

  if (Array.isArray(media)) {
    for (const item of media) {
      if (!item) continue;
      const fromPublicId =
        typeof item.public_id === 'string' && item.public_id.trim()
          ? extractCloudinaryPublicIdFromUrl(
              item.public_id.trim(),
              expectedCloudName
            )
          : null;
      const fromUrl =
        typeof item.url === 'string'
          ? extractCloudinaryPublicIdFromUrl(item.url, expectedCloudName)
          : null;

      const candidate = fromPublicId || fromUrl;
      if (candidate && !isCloudinarySampleId(candidate)) {
        ids.add(candidate);
      }
    }
  }

  if (typeof coverUrl === 'string' && coverUrl.trim()) {
    const fromCover = extractCloudinaryPublicIdFromUrl(
      coverUrl,
      expectedCloudName
    );
    if (fromCover && !isCloudinarySampleId(fromCover)) {
      ids.add(fromCover);
    }
  }

  return Array.from(ids);
}

export function normalizeListingMedia(
  media: ListingMediaItem[] | undefined,
  coverUrl: string | null | undefined,
  listingId: string,
  title: string
): { media: ListingMediaItem[]; cover_url: string | null } {
  const safeItems: ListingMediaItem[] = [];
  const seen = new Set<string>();

  if (Array.isArray(media)) {
    for (let i = 0; i < media.length; i++) {
      const item = media[i];
      if (!item || typeof item.url !== 'string') continue;
      const trimmedUrl = item.url.trim();
      if (!isSafeMediaSource(trimmedUrl) || seen.has(trimmedUrl)) continue;
      seen.add(trimmedUrl);
      const inferredPublicId =
        typeof item.public_id === 'string' && item.public_id.trim()
          ? item.public_id.trim()
          : extractCloudinaryPublicIdFromUrl(trimmedUrl);
      safeItems.push({
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim()
            : `${listingId}-m${safeItems.length + 1}`,
        kind: item.kind === 'video' ? 'video' : 'photo',
        url: trimmedUrl,
        public_id: inferredPublicId || null,
        caption:
          typeof item.caption === 'string' && item.caption.trim()
            ? item.caption.trim()
            : title.trim(),
      });
      if (safeItems.length >= MAX_LISTING_PHOTOS) break;
    }
  }

  if (
    safeItems.length === 0 &&
    typeof coverUrl === 'string' &&
    coverUrl.trim() &&
    isSafeMediaSource(coverUrl.trim())
  ) {
    const trimmed = coverUrl.trim();
    safeItems.push({
      id: `${listingId}-m1`,
      kind: 'photo',
      url: trimmed,
      public_id: extractCloudinaryPublicIdFromUrl(trimmed),
      caption: title.trim(),
    });
  }

  return {
    media: safeItems.slice(0, MAX_LISTING_PHOTOS),
    cover_url: safeItems[0]?.url || null,
  };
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

export function toLocalISODate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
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

export function formatDateReadable(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00Z');
  if (isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTimeReadable(isoStr: string): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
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
  if (!startDate) return [];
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

export function normalizeGSTIN(raw: string | null | undefined): string {
  return typeof raw === 'string' ? raw.trim().toUpperCase() : '';
}

export function validateGSTIN(raw: string | null | undefined): {
  valid: boolean;
  value: string;
  error?: string;
} {
  const value = normalizeGSTIN(raw);
  if (!value) {
    return {
      valid: false,
      value,
      error: 'GST number (15-character GSTIN) is mandatory for your first transaction.',
    };
  }
  if (!GSTIN_REGEX.test(value)) {
    return {
      valid: false,
      value,
      error:
        'Enter a valid 15-character Indian GSTIN (e.g. 27AAPFU0939F1ZV).',
    };
  }
  return { valid: true, value };
}

export function isProviderProfileVerified(
  profile: Partial<ProviderProfileRecord> | null | undefined
): boolean {
  if (!profile) return false;
  const bioOk =
    typeof profile.about_bio === 'string' &&
    profile.about_bio.trim().length >= 20;
  const studioOk =
    typeof profile.studio_name === 'string' &&
    profile.studio_name.trim().length >= 2;
  const cityOk =
    typeof profile.city === 'string' && profile.city.trim().length > 0;
  const pickupOk =
    typeof profile.pickup_address === 'string' &&
    profile.pickup_address.trim().length >= 8;
  const photosOk =
    Array.isArray(profile.verification_photos) &&
    profile.verification_photos.length >= 1 &&
    profile.verification_photos.every((p) => p && isSafeMediaSource(p.url));
  const videoOk =
    Boolean(profile.verification_video) &&
    typeof profile.verification_video?.url === 'string' &&
    isSafeMediaSource(profile.verification_video.url);
  return bioOk && studioOk && cityOk && pickupOk && photosOk && videoOk;
}

export function validateProviderProfileInput(input: {
  studio_name?: string;
  city?: string;
  pickup_address?: string;
  about_bio?: string;
  gst_number?: string | null;
  verification_photos?: ListingMediaItem[];
  verification_video?: ListingMediaItem | null;
}): { valid: boolean; error?: string } {
  if (!input.studio_name || input.studio_name.trim().length < 2) {
    return { valid: false, error: 'Please enter your name or studio name.' };
  }
  if (!input.city || !input.city.trim()) {
    return { valid: false, error: 'Please choose your city / hub.' };
  }
  if (!input.pickup_address || input.pickup_address.trim().length < 8) {
    return {
      valid: false,
      error:
        'Please enter your studio or self-pickup address (minimum 8 characters).',
    };
  }
  if (!input.about_bio || input.about_bio.trim().length < 20) {
    return {
      valid: false,
      error:
        'Please write at least 20 characters about yourself, your gear, and your experience.',
    };
  }
  if (
    !Array.isArray(input.verification_photos) ||
    input.verification_photos.length === 0
  ) {
    return {
      valid: false,
      error:
        'Please upload at least 1 verification photo (studio, inventory, or serial tag).',
    };
  }
  if (input.verification_photos.length > MAX_VERIFICATION_PHOTOS) {
    return {
      valid: false,
      error: `At most ${MAX_VERIFICATION_PHOTOS} verification photos are allowed.`,
    };
  }
  if (
    input.verification_photos.some(
      (p) => !p || typeof p.url !== 'string' || !isSafeMediaSource(p.url)
    )
  ) {
    return {
      valid: false,
      error: 'One or more verification photo URLs are invalid.',
    };
  }
  if (
    !input.verification_video ||
    typeof input.verification_video.url !== 'string' ||
    !isSafeMediaSource(input.verification_video.url)
  ) {
    return {
      valid: false,
      error:
        'Please upload a short verification video showing yourself and your equipment or studio.',
    };
  }
  if (input.gst_number && normalizeGSTIN(input.gst_number)) {
    const gstCheck = validateGSTIN(input.gst_number);
    if (!gstCheck.valid) {
      return { valid: false, error: gstCheck.error };
    }
  }
  return { valid: true };
}

export function calculateBookingQuoteBreakdown(quotePaise: number): {
  quote_paise: number;
  hirer_fee_paise: number;
  provider_fee_paise: number;
  fee_paise: number;
  total_payable_paise: number;
  provider_net_paise: number;
} {
  const safeQuote = Math.max(0, Math.round(quotePaise));
  const hirer_fee_paise = Math.round(safeQuote * HIRER_FEE_RATE);
  const provider_fee_paise = Math.round(safeQuote * PROVIDER_FEE_RATE);
  const fee_paise = hirer_fee_paise + provider_fee_paise;
  const total_payable_paise = safeQuote + hirer_fee_paise;
  const provider_net_paise = safeQuote - provider_fee_paise;
  return {
    quote_paise: safeQuote,
    hirer_fee_paise,
    provider_fee_paise,
    fee_paise,
    total_payable_paise,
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
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (title.length < 4) {
    return { valid: false, error: 'Title must be at least 4 characters.' };
  }
  if (title.length > 160) {
    return { valid: false, error: 'Title cannot exceed 160 characters.' };
  }
  const description =
    typeof input.description === 'string' ? input.description.trim() : '';
  if (description.length < 10) {
    return {
      valid: false,
      error:
        'Description must be at least 10 characters with kit or service details.',
    };
  }
  const city = typeof input.city === 'string' ? input.city.trim() : '';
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
    input.kind !== 'equipment_sale' &&
    input.availability_mode === 'until_date' &&
    (!input.available_until || !input.available_until.trim())
  ) {
    return {
      valid: false,
      error: 'Please pick an Available Till date or choose All the Time.',
    };
  }
  if (Array.isArray(input.media)) {
    const photoCount = input.media.filter((m) => m && m.kind !== 'video').length;
    if (photoCount > MAX_LISTING_PHOTOS) {
      return {
        valid: false,
        error: `At most ${MAX_LISTING_PHOTOS} photos are allowed per listing.`,
      };
    }
    const invalidPhoto = input.media.find(
      (m) => !m || typeof m.url !== 'string' || !isSafeMediaSource(m.url)
    );
    if (invalidPhoto) {
      return {
        valid: false,
        error: 'Each photo must be a valid Cloudinary Public ID or HTTPS URL.',
      };
    }
  }
  if (
    typeof input.cover_url === 'string' &&
    input.cover_url.trim() &&
    !isSafeMediaSource(input.cover_url)
  ) {
    return {
      valid: false,
      error: 'Cover image must be a valid Cloudinary Public ID or HTTPS URL.',
    };
  }
  return { valid: true };
}

/**
 * Returns available actions for a booking or purchase order.
 * Self-Pickup only (no delivery) & Platform Checkout (4% total fee: 2% + 2%).
 * - For Equipment Purchases (`orderType === 'purchase'`):
 *   requested (Book Request) -> deliver ("Mark Picked Up (Payment Released & Sold)") or cancel
 * - For Rentals / Crew / Studios (`orderType === 'rental'`):
 *   requested -> accept_confirm ("Accept & Confirm"), cancel ("Decline Request")
 *   accepted_confirmed -> deliver ("Mark Picked Up (Handed Over)"), cancel ("Cancel Booking")
 *   delivered -> start_in_progress ("Mark In Progress (Date Running)")
 *   in_progress -> complete ("Mark Completion (Date Ended)")
 */
export function getAvailableBookingActions(
  status: BookingStatus,
  role: 'customer' | 'provider',
  orderType: OrderType = 'rental'
): Array<{ action: BookingActionType; label: string; destructive?: boolean }> {
  if (orderType === 'purchase') {
    if (status === 'requested') {
      if (role === 'provider') {
        return [
          {
            action: 'deliver',
            label: 'Mark Picked Up (Payment Released & Sold)',
          },
          { action: 'cancel', label: 'Decline Request', destructive: true },
        ];
      }
      return [{ action: 'cancel', label: 'Cancel Request', destructive: true }];
    }
    return [];
  }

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
        { action: 'deliver', label: 'Mark Picked Up (Handed Over)' },
        { action: 'cancel', label: 'Cancel Booking', destructive: true },
      ],
      customer: [
        { action: 'cancel', label: 'Cancel Booking', destructive: true },
      ],
    },
    delivered: {
      provider: [
        {
          action: 'start_in_progress',
          label: 'Mark In Progress (Date Running)',
        },
      ],
      customer: [],
    },
    in_progress: {
      provider: [
        { action: 'complete', label: 'Mark Completion (Date Ended)' },
      ],
      customer: [{ action: 'complete', label: 'Mark Completion' }],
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
    dispatchNote?: string | null;
    providerGstin?: string | null;
    actorRole?: 'customer' | 'provider';
  }
): BookingRecord {
  const role = payload.actorRole || 'provider';
  const orderType: OrderType =
    booking.order_type ||
    (booking.listing_kind === 'equipment_sale' ? 'purchase' : 'rental');

  const allowed = getAvailableBookingActions(booking.status, role, orderType);
  if (!allowed.some((a) => a.action === action)) {
    throw new Error(
      `Action "${action}" is not allowed when status is "${getStatusLabel(booking.status, orderType)}".`
    );
  }

  let nextStatus: BookingStatus = booking.status;
  let quote_paise = booking.quote_paise;
  let hirer_fee_paise = booking.hirer_fee_paise ?? null;
  let provider_fee_paise = booking.provider_fee_paise ?? null;
  let fee_paise = booking.fee_paise;
  let total_payable_paise = booking.total_payable_paise ?? null;
  let provider_net_paise = booking.provider_net_paise;
  let payment_status = booking.payment_status;
  let dispatch_note = booking.dispatch_note;
  let provider_gstin = booking.provider_gstin || null;

  if (payload.dispatchNote && payload.dispatchNote.trim()) {
    dispatch_note = payload.dispatchNote.trim();
  }
  if (payload.providerGstin && normalizeGSTIN(payload.providerGstin)) {
    provider_gstin = normalizeGSTIN(payload.providerGstin);
  }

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
    hirer_fee_paise = breakdown.hirer_fee_paise;
    provider_fee_paise = breakdown.provider_fee_paise;
    fee_paise = breakdown.fee_paise;
    total_payable_paise = breakdown.total_payable_paise;
    provider_net_paise = breakdown.provider_net_paise;
    nextStatus = 'accepted_confirmed';
  } else if (action === 'deliver') {
    nextStatus = 'delivered';
    if (orderType === 'purchase') {
      payment_status = 'released_to_provider';
    }
  } else if (action === 'start_in_progress') {
    nextStatus = 'in_progress';
  } else if (action === 'complete') {
    nextStatus = 'completed';
    payment_status = 'released_to_provider';
  } else if (action === 'cancel') {
    nextStatus = 'cancelled';
  }

  const actorName =
    role === 'provider' ? booking.provider_name : booking.customer_name;

  const defaultNote =
    action === 'deliver' && orderType === 'purchase'
      ? 'Picked up at provider location. SetHouse platform payout released (minus 2% fee) and listing removed.'
      : action === 'deliver'
        ? 'Self-pickup handover completed at provider location.'
        : null;

  const newEvent: BookingTimelineEvent = {
    to: nextStatus,
    by_role: role,
    by_name: actorName,
    at: new Date().toISOString(),
    note: payload.note?.trim() || payload.dispatchNote?.trim() || defaultNote,
  };

  return {
    ...booking,
    status: nextStatus,
    quote_paise,
    hirer_fee_paise,
    provider_fee_paise,
    fee_paise,
    total_payable_paise,
    provider_net_paise,
    payment_status,
    dispatch_note,
    provider_gstin,
    events: [...booking.events, newEvent],
  };
}

/**
 * Automatically transitions rental bookings based on the shoot schedule dates:
 * - If a rental is `delivered` and `today >= start_date && today <= end_date` -> `in_progress`
 * - If a rental is `delivered` or `in_progress` and `today > end_date` -> `completed`
 */
export function reconcileBookingLifecycleByDate(
  booking: BookingRecord,
  todayStr: string = toLocalISODate()
): { updated: BookingRecord; changed: boolean } {
  const orderType: OrderType =
    booking.order_type ||
    (booking.listing_kind === 'equipment_sale' ? 'purchase' : 'rental');

  if (orderType !== 'rental' || !booking.start_date) {
    return { updated: booking, changed: false };
  }

  const endDate = booking.end_date || booking.start_date;

  if (
    (booking.status === 'delivered' || booking.status === 'in_progress') &&
    todayStr > endDate
  ) {
    const events = [...booking.events];
    if (booking.status === 'delivered') {
      events.push({
        to: 'in_progress',
        by_role: 'system',
        by_name: 'SetHouse Schedule Sync',
        at: new Date().toISOString(),
        note: `Shoot dates active (${booking.start_date} – ${endDate}).`,
      });
    }
    events.push({
      to: 'completed',
      by_role: 'system',
      by_name: 'SetHouse Schedule Sync',
      at: new Date().toISOString(),
      note: `Shoot period ended after ${endDate}. Automatically marked Completed.`,
    });
    return {
      updated: {
        ...booking,
        status: 'completed',
        payment_status: 'released_to_provider',
        events,
      },
      changed: true,
    };
  }

  if (
    booking.status === 'delivered' &&
    todayStr >= booking.start_date &&
    todayStr <= endDate
  ) {
    return {
      updated: {
        ...booking,
        status: 'in_progress',
        events: [
          ...booking.events,
          {
            to: 'in_progress',
            by_role: 'system',
            by_name: 'SetHouse Schedule Sync',
            at: new Date().toISOString(),
            note: `Shoot date running (${booking.start_date} – ${endDate}). Automatically moved to In Progress.`,
          },
        ],
      },
      changed: true,
    };
  }

  return { updated: booking, changed: false };
}

export function isBookingLockingDates(booking: BookingRecord): boolean {
  if (
    booking.order_type === 'purchase' ||
    booking.listing_kind === 'equipment_sale'
  ) {
    return false;
  }
  return (
    booking.status === 'accepted_confirmed' ||
    booking.status === 'delivered' ||
    booking.status === 'in_progress' ||
    booking.status === 'completed'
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
      item.kind === 'equipment_sale'
        ? true
        : isDateAvailableForListing(targetDate, item)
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
  if (kind === 'equipment_sale') {
    return [
      {
        item: 'Optics, sensor & serial number inspected in person at provider pickup',
        stage: 'requested',
        done: false,
      },
      {
        item: 'Original flight case, invoice & accessories verified at pickup',
        stage: 'requested',
        done: false,
      },
      {
        item: 'Self-pickup handover signed & SetHouse platform payout released',
        stage: 'delivered',
        done: false,
      },
    ];
  }
  if (kind === 'equipment_hire') {
    return [
      {
        item: 'Pre-pickup sensor, optics & battery check completed at provider hub',
        stage: 'accepted_confirmed',
        done: false,
      },
      {
        item: 'Serial numbers & kit inventory sheet signed at self-pickup',
        stage: 'delivered',
        done: false,
      },
      {
        item: 'All cases, media cards & accessories returned & platform payout settled',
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
        item: 'Call sheet & crew entry access handed over on site',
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
      item: 'On-set arrival & gear check completed',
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

  const ownerName = input.owner_name || '';
  const ownerSlug = input.owner_slug || (ownerName ? slugifyOwner(ownerName) : '');
  const isSale = kind === 'equipment_sale';
  const availabilityMode: AvailabilityMode =
    !isSale && input.availability_mode === 'until_date'
      ? 'until_date'
      : 'always';

  return {
    id,
    kind,
    kind_label: getKindLabel(kind),
    category: input.category,
    category_label: getCategoryLabel(input.category),
    title: input.title.trim(),
    description: input.description.trim(),
    city: input.city.trim(),
    pickup_address:
      typeof input.pickup_address === 'string' && input.pickup_address.trim()
        ? input.pickup_address.trim()
        : null,
    price_paise,
    price_unit: isSale ? 'item' : input.price_unit || 'day',
    condition: isSale ? input.condition || 'used' : null,
    active: input.active ?? true,
    verified_until: null,
    owner_id: input.owner_id || '',
    owner_slug: ownerSlug,
    owner_name: ownerName,
    owner_role: getKindLabel(kind),
    rating: null,
    review_count: 0,
    ...normalizeListingMedia(
      input.media,
      input.cover_url,
      id,
      input.title.trim()
    ),
    specs: input.specs ? [...input.specs] : [],
    availability_mode: availabilityMode,
    available_until:
      !isSale && availabilityMode === 'until_date' && input.available_until
        ? input.available_until
        : null,
    blocked_dates:
      !isSale && input.blocked_dates ? [...input.blocked_dates].sort() : [],
    booked_dates: [],
    distance_km: null,
    created_at: new Date().toISOString(),
  };
}
