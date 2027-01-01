'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import {
  Check,
  Plus,
  Trash2,
  Wand2,
  Calendar,
  ImagePlus,
  Loader2,
  Star,
  AlertCircle,
} from 'lucide-react';
import {
  KINDS,
  ListingKind,
  PriceUnit,
  INDIAN_CITIES,
  getCategoriesForKind,
  getCategoryLabel,
  getKindLabel,
} from '@/lib/taxonomy';
import {
  ListingRecord,
  ListingMediaItem,
  AvailabilityMode,
  MAX_LISTING_PHOTOS,
  isSafeMediaSource,
  toLocalISODate,
} from '@/lib/rules';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { ListingCard } from '@/components/listing-card';
import { CloudinaryPhoto } from '@/components/cloudinary-photo';
import { AvailabilityCalendar } from '@/components/availability-calendar';
import { useApp } from '@/components/app-provider';

interface DemoTemplate {
  label: string;
  kind: ListingKind;
  category: string;
  title: string;
  description: string;
  city: string;
  price: string;
  unit: PriceUnit;
  specs: string[];
}

const DEMO_TEMPLATES: DemoTemplate[] = [
  {
    label: 'RED V-Raptor 8K VV Kit',
    kind: 'equipment_hire',
    category: 'cinema-camera',
    title: 'RED V-Raptor 8K VV + 4x 2TB CFexpress & Tilta Production Armor',
    description:
      'Complete RED V-Raptor 8K VistaVision production package in Andheri West. Includes DSMC3 7" Touch LCD, 4x RED PRO CFexpress 2TB cards, RF-to-PL mount with electronic ND filter pack, and 6x Micro V-Mount 150Wh batteries. Experienced 1st AC / attendant available.',
    city: 'Mumbai',
    price: '16500',
    unit: 'day',
    specs: [
      '8K VV 120fps REDCODE RAW',
      'RF-to-PL Electronic ND Adapter',
      '4x 2TB RED CFexpress Media + Reader',
      '6x 150Wh V-Mount Batteries',
    ],
  },
  {
    label: 'Steadicam & Trinity Operator',
    kind: 'professional',
    category: 'steadicam-operator',
    title: 'Vikramaditya Rao — ARRI Trinity Gen2 & Steadicam M-2 Owner-Operator',
    description:
      '10+ years operating Steadicam and ARRI Trinity 2 stabilization rigs for feature films, commercial long-takes, and live concert broadcasts. Package includes personal ARRI Trinity Gen2 sled, Volt horizon stabilization, Klasik vest, and wireless video feed.',
    city: 'Mumbai',
    price: '32000',
    unit: 'shift',
    specs: [
      'ARRI Trinity Gen2 + Steadicam M-2 Rig Included',
      'Teradek Bolt 6 XT Wireless Director Feed',
      '12-Hour Commercial Shift + Rig Technician',
    ],
  },
  {
    label: 'Chroma & Motion Control Stage',
    kind: 'facility',
    category: 'chroma-studio',
    title: 'Floor B — 3,200 sq.ft Pre-Lit Chroma Green Stage & 63A 3-Phase Grid',
    description:
      'Pre-lit 3-wall chroma green sound stage in Goregaon East with pre-rigged ARRI SkyPanel S60-C overhead space lights on DMX dimmer board. Acoustic treatment for sync dialogue, drive-in loading dock, client viewing room, and 2 makeup stations.',
    city: 'Mumbai',
    price: '28000',
    unit: 'shift',
    specs: [
      '3,200 sq.ft Floor + 22ft Grid Height',
      '12x Pre-Rigged Overhead SkyPanel S60-C Lights',
      '63A 3-Phase Silent Power + Backup DG',
    ],
  },
];

const CLOUDINARY_SAMPLE_IDS = [
  { id: 'cld-sample-5', label: 'Sample #1 (cld-sample-5)' },
  { id: 'cld-sample-4', label: 'Sample #2 (cld-sample-4)' },
  { id: 'cld-sample-3', label: 'Sample #3 (cld-sample-3)' },
  { id: 'cld-sample-2', label: 'Sample #4 (cld-sample-2)' },
];

export function ListingForm({ listingId }: { listingId?: string }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoSeqRef = useRef<number>(0);
  const { toast, startLoader, stopLoader, currentUser } = useApp();

  const [kind, setKind] = useState<ListingKind>('equipment_hire');
  const [category, setCategory] = useState<string>('cinema-camera');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [city, setCity] = useState<string>('Mumbai');
  const [priceRupees, setPriceRupees] = useState<string>('');
  const [priceUnit, setPriceUnit] = useState<PriceUnit>('day');
  const [condition, setCondition] = useState<'new' | 'used'>('used');
  const [active, setActive] = useState<boolean>(true);
  const [verified, setVerified] = useState<boolean>(true);

  const [photos, setPhotos] = useState<ListingMediaItem[]>([]);
  const [photoInput, setPhotoInput] = useState<string>('');
  const [uploadingPhotos, setUploadingPhotos] = useState<boolean>(false);
  const [photoError, setPhotoError] = useState<string>('');
  const [cloudinaryStatus, setCloudinaryStatus] = useState<{
    configured: boolean;
    cloudName: string;
  }>({
    configured: false,
    cloudName: 'eue7ssql',
  });

  const [availabilityMode, setAvailabilityMode] =
    useState<AvailabilityMode>('always');
  const [availableUntil, setAvailableUntil] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 60);
    return toLocalISODate(d);
  });
  const [blockedDates, setBlockedDates] = useState<string[]>([]);
  const [bookedDates, setBookedDates] = useState<string[]>([]);
  const [specs, setSpecs] = useState<string[]>([
    'Same-day pickup & dispatch',
    'SetHouse Verified inspection passed',
    'GST invoice available',
  ]);
  const [newSpec, setNewSpec] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loadingExisting, setLoadingExisting] = useState<boolean>(
    Boolean(listingId)
  );
  const [saving, setSaving] = useState<boolean>(false);

  const categoryGroups = useMemo(() => getCategoriesForKind(kind), [kind]);

  useEffect(() => {
    fetch('/api/cloudinary/upload')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setCloudinaryStatus({
            configured: Boolean(data.configured),
            cloudName: data.cloudName || 'eue7ssql',
          });
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!listingId) return;
    fetch(`/api/listings/${listingId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Not found'))))
      .then((data) => {
        const l: ListingRecord = data.listing;
        setKind(l.kind);
        setCategory(l.category);
        setTitle(l.title);
        setDescription(l.description);
        setCity(l.city);
        setPriceRupees(
          l.price_paise !== null ? String(Math.round(l.price_paise / 100)) : ''
        );
        setPriceUnit(l.price_unit);
        if (l.condition) setCondition(l.condition);
        setActive(l.active);
        setVerified(Boolean(l.verified_until));
        const loadedMedia = (l.media || [])
          .filter((m) => m.kind === 'photo')
          .slice(0, MAX_LISTING_PHOTOS);
        if (loadedMedia.length > 0) {
          setPhotos(loadedMedia);
        } else if (l.cover_url) {
          setPhotos([
            {
              id: `${l.id}-m1`,
              kind: 'photo',
              url: l.cover_url,
              caption: l.title,
            },
          ]);
        }
        setAvailabilityMode(l.availability_mode || 'always');
        if (l.available_until) setAvailableUntil(l.available_until);
        setBlockedDates(l.blocked_dates || []);
        setBookedDates(l.booked_dates || []);
        if (l.specs?.length) setSpecs(l.specs);
      })
      .catch(() => {
        setError('Could not load listing details.');
      })
      .finally(() => {
        setLoadingExisting(false);
        stopLoader();
      });
  }, [listingId, stopLoader]);

  function handleKindChange(nextKind: ListingKind) {
    setKind(nextKind);
    const groups = getCategoriesForKind(nextKind);
    const firstGroup = Object.values(groups)[0];
    setCategory(firstGroup?.[0]?.key || '');
    if (nextKind === 'equipment_sale') {
      setPriceUnit('item');
    } else if (priceUnit === 'item') {
      setPriceUnit('day');
    }
  }

  function applyDemoTemplate(tpl: DemoTemplate) {
    setKind(tpl.kind);
    setCategory(tpl.category);
    setTitle(tpl.title);
    setDescription(tpl.description);
    setCity(tpl.city);
    setPriceRupees(tpl.price);
    setPriceUnit(tpl.unit);
    setSpecs(tpl.specs);
    setError('');
    toast(`Loaded "${tpl.label}" preset into form`, 'info');
  }

  async function handleFileUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setPhotoError('');

    const remainingSlots = MAX_LISTING_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      const msg = `Maximum ${MAX_LISTING_PHOTOS} photos allowed per listing. Remove a photo first.`;
      setPhotoError(msg);
      toast(msg, 'error');
      return;
    }

    const selectedFiles = Array.from(fileList);
    if (selectedFiles.length > remainingSlots) {
      const msg = `At most ${MAX_LISTING_PHOTOS} photos are allowed per listing. You can add ${remainingSlots} more.`;
      setPhotoError(msg);
      toast(msg, 'error');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploadingPhotos(true);
    startLoader();
    try {
      const fd = new FormData();
      fd.append('existingCount', String(photos.length));
      for (const f of selectedFiles) {
        fd.append('files', f);
      }

      const res = await fetch('/api/cloudinary/upload', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Photo upload failed.');
      }

      const uploadedItems: ListingMediaItem[] = data.uploaded || [];
      setPhotos((prev) =>
        [...prev, ...uploadedItems].slice(0, MAX_LISTING_PHOTOS)
      );
      toast(
        `Uploaded ${uploadedItems.length} photo${uploadedItems.length > 1 ? 's' : ''} to Cloudinary!`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      setPhotoError(msg);
      toast(msg, 'error');
    } finally {
      setUploadingPhotos(false);
      stopLoader();
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleAddPhotoSource(rawSource?: string) {
    const candidate = (rawSource ?? photoInput).trim();
    setPhotoError('');

    if (!candidate) return;
    if (!isSafeMediaSource(candidate)) {
      const msg =
        'Enter a valid Cloudinary Public ID (e.g. cld-sample-5) or HTTPS URL.';
      setPhotoError(msg);
      toast(msg, 'error');
      return;
    }

    if (photos.length >= MAX_LISTING_PHOTOS) {
      const msg = `Maximum ${MAX_LISTING_PHOTOS} photos allowed per listing.`;
      setPhotoError(msg);
      toast(msg, 'error');
      return;
    }
    if (photos.some((p) => p.url === candidate)) {
      const msg = 'This photo is already attached to your listing.';
      setPhotoError(msg);
      toast(msg, 'info');
      return;
    }

    photoSeqRef.current += 1;
    const uniqueId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `photo-${Date.now().toString(36)}-${photoSeqRef.current}`;

    setPhotos((prev) => {
      if (prev.length >= MAX_LISTING_PHOTOS) return prev;
      if (prev.some((p) => p.url === candidate)) return prev;
      const nextItem: ListingMediaItem = {
        id: uniqueId,
        kind: 'photo',
        url: candidate,
        public_id: !candidate.startsWith('http') ? candidate : null,
        caption: title.trim() || `Photo ${prev.length + 1}`,
      };
      return [...prev, nextItem].slice(0, MAX_LISTING_PHOTOS);
    });
    if (!rawSource) setPhotoInput('');
    toast('Photo attached to listing', 'info');
  }

  function handleSetCoverPhoto(idx: number) {
    if (idx <= 0 || idx >= photos.length) return;
    setPhotos((prev) => {
      const chosen = prev[idx];
      const rest = prev.filter((_, i) => i !== idx);
      return [chosen, ...rest];
    });
    toast('Updated listing cover photo', 'info');
  }

  function handleRemovePhoto(idx: number) {
    setPhotos((prev) => prev.filter((_, i) => i !== idx));
    setPhotoError('');
  }

  function handleAddSpec() {
    const trimmed = newSpec.trim();
    if (!trimmed) return;
    if (specs.length >= 6) {
      toast('Maximum 6 kit highlights allowed', 'info');
      return;
    }
    setSpecs((prev) => [...prev, trimmed]);
    setNewSpec('');
  }

  function handleRemoveSpec(idx: number) {
    setSpecs((prev) => prev.filter((_, i) => i !== idx));
  }

  function handleToggleBlockDate(dateStr: string, blocked: boolean) {
    setBlockedDates((prev) => {
      const next = new Set(prev);
      if (blocked) next.add(dateStr);
      else next.delete(dateStr);
      return Array.from(next).sort();
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (!category) {
      setError('Please choose a category.');
      return;
    }
    if (title.trim().length < 4) {
      setError('Title must be at least 4 characters.');
      return;
    }
    if (description.trim().length < 10) {
      setError('Description must be at least 10 characters.');
      return;
    }
    if (!city.trim()) {
      setError('Please enter a city.');
      return;
    }
    if (
      kind !== 'equipment_sale' &&
      availabilityMode === 'until_date' &&
      !availableUntil
    ) {
      setError('Please pick an Available Till date.');
      return;
    }
    if (photos.length > MAX_LISTING_PHOTOS) {
      setError(`At most ${MAX_LISTING_PHOTOS} photos are allowed per listing.`);
      return;
    }

    setSaving(true);
    startLoader();

    try {
      const isSale = kind === 'equipment_sale';
      const cappedPhotos = photos.slice(0, MAX_LISTING_PHOTOS);
      const payload = {
        kind,
        category,
        title: title.trim(),
        description: description.trim(),
        city: city.trim(),
        price_rupees:
          priceRupees.trim() === '' ? null : Math.round(Number(priceRupees)),
        price_unit: isSale ? 'item' : priceUnit,
        condition: isSale ? condition : null,
        active,
        verified,
        specs,
        cover_url: cappedPhotos[0]?.url || null,
        media: cappedPhotos,
        owner_id: currentUser.id,
        owner_slug: currentUser.slug,
        owner_name: currentUser.studioName,
        availability_mode: isSale ? 'always' : availabilityMode,
        available_until:
          !isSale && availabilityMode === 'until_date' ? availableUntil : null,
        blocked_dates: isSale ? [] : blockedDates,
      };

      const res = await fetch(
        listingId ? `/api/listings/${listingId}` : '/api/listings',
        {
          method: listingId ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Failed to save listing.');
      }

      toast(
        listingId
          ? 'Listing updated successfully.'
          : 'Listing published and added to My Listings!'
      );
      router.push(`/${data.owner_slug || currentUser.slug}/listing/${data.id}`);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Something went wrong.';
      setError(msg);
      toast(msg, 'error');
      stopLoader();
    } finally {
      setSaving(false);
    }
  }

  const previewListing: ListingRecord = {
    id: listingId || 'preview',
    kind,
    kind_label: getKindLabel(kind),
    category: category || 'cinema-camera',
    category_label: category ? getCategoryLabel(category) : 'Select category',
    title:
      title.trim() || 'Your listing title will appear here (e.g. Sony FX6 Kit)',
    description:
      description.trim() ||
      'Detailed kit inventory, crew credentials, or studio floor specifications...',
    city: city.trim() || 'Mumbai',
    price_paise:
      priceRupees.trim() !== '' && !isNaN(Number(priceRupees))
        ? Math.round(Number(priceRupees) * 100)
        : null,
    price_unit: kind === 'equipment_sale' ? 'item' : priceUnit,
    condition: kind === 'equipment_sale' ? condition : null,
    active,
    verified_until: verified ? '2027-08-30' : null,
    owner_id: currentUser.id,
    owner_slug: currentUser.slug,
    owner_name: currentUser.studioName,
    owner_role: getKindLabel(kind),
    rating: 4.9,
    review_count: 12,
    cover_url: photos[0]?.url || null,
    media: photos,
    specs,
    availability_mode: availabilityMode,
    available_until:
      availabilityMode === 'until_date' ? availableUntil : null,
    blocked_dates: blockedDates,
    booked_dates: bookedDates,
    distance_km: 2.8,
    created_at: new Date().toISOString(),
  };

  if (loadingExisting) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-1/3 animate-pulse rounded-lg bg-[#1C2432]" />
        <div className="h-96 w-full animate-pulse rounded-xl bg-[#11161F]" />
      </div>
    );
  }

  const remainingSlots = MAX_LISTING_PHOTOS - photos.length;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        {/* Demo Quick-Fill Templates Bar */}
        {!listingId && (
          <Card className="p-4 border-amber-500/25 bg-[#121824]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
                <Wand2 className="h-4 w-4" />
                <span>Quick-Fill Demo Presets (1-Click Prototype Test):</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {DEMO_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => applyDemoTemplate(tpl)}
                    className="rounded-lg border border-[#283344] bg-[#0A0D12] px-3 py-1.5 text-xs font-medium text-slate-200 transition-all hover:border-amber-500/60 hover:text-amber-300 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>
          </Card>
        )}

        <form onSubmit={handleSubmit} className="space-y-6">
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm font-medium text-rose-200"
            >
              {error}
            </motion.div>
          )}

          {/* Multi-Photo Cloudinary Uploader Card (Max 4 Photos) */}
          <Card className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <ImagePlus className="h-4 w-4 text-amber-400" />
                  Listing Photos (Cloudinary · Max {MAX_LISTING_PHOTOS} Photos)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Upload up to {MAX_LISTING_PHOTOS} photos. The first photo is
                  shown as the cover on Explore.
                </p>
              </div>
              <span
                className={`rounded-md border px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                  photos.length >= MAX_LISTING_PHOTOS
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                    : 'border-[#242E3D] bg-[#0A0D12] text-slate-200'
                }`}
              >
                {photos.length} / {MAX_LISTING_PHOTOS} photos
              </span>
            </div>

            {!cloudinaryStatus.configured && (
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  Direct file uploads require{' '}
                  <code className="font-mono text-amber-300">CLOUDINARY_URL</code>{' '}
                  set in <strong>Settings → Secrets</strong> (cloud{' '}
                  <code className="font-mono">{cloudinaryStatus.cloudName}</code>
                  ). You can also attach any Cloudinary Public ID or HTTPS photo
                  URL below.
                </span>
              </div>
            )}

            {/* File Upload Trigger */}
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                id="cloudinary-photo-files"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/avif"
                disabled={uploadingPhotos || remainingSlots <= 0}
                onChange={(e) => handleFileUpload(e.target.files)}
                className="sr-only"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={uploadingPhotos || remainingSlots <= 0}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadingPhotos ? (
                  <Loader2 className="h-4 w-4 animate-spin text-amber-400" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                {uploadingPhotos
                  ? 'Uploading to Cloudinary…'
                  : remainingSlots <= 0
                    ? `Limit Reached (${MAX_LISTING_PHOTOS}/${MAX_LISTING_PHOTOS})`
                    : `Upload Photos (${remainingSlots} left)`}
              </Button>

              <div className="flex flex-1 min-w-[220px] gap-2">
                <Input
                  aria-label="Cloudinary Public ID or HTTPS image URL"
                  placeholder="Paste Cloudinary public ID (e.g. cld-sample-5) or HTTPS URL"
                  disabled={remainingSlots <= 0}
                  value={photoInput}
                  onChange={(e) => {
                    setPhotoInput(e.target.value);
                    setPhotoError('');
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPhotoSource();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={remainingSlots <= 0 || !photoInput.trim()}
                  onClick={() => handleAddPhotoSource()}
                >
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </div>
            </div>

            {/* Quick Cloudinary Sample Attach Bar */}
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-400 mr-1">Quick Cloudinary samples:</span>
              {CLOUDINARY_SAMPLE_IDS.map((sample) => {
                const alreadyAdded = photos.some((p) => p.url === sample.id);
                return (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={remainingSlots <= 0 || alreadyAdded}
                    onClick={() => handleAddPhotoSource(sample.id)}
                    className="rounded border border-[#242E3D] bg-[#0D1118] px-2 py-1 text-slate-300 hover:border-amber-500/50 hover:text-amber-300 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                  >
                    + {sample.label}
                  </button>
                );
              })}
            </div>

            {photoError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200"
              >
                {photoError}
              </p>
            )}

            {/* Up to 4 Photo Tiles Grid */}
            {photos.length > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 pt-1">
                {photos.map((photo, idx) => (
                  <div
                    key={`${photo.url}-${idx}`}
                    className="group relative overflow-hidden rounded-xl border border-[#242E3D] bg-[#0A0D12]"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden">
                      <CloudinaryPhoto
                        src={photo.url}
                        alt={photo.caption || `Listing photo ${idx + 1}`}
                        width={400}
                        height={300}
                        loading="eager"
                        cloudNameOverride={cloudinaryStatus.cloudName}
                        className="h-full w-full object-cover"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-1 border-t border-[#1E2633] px-2 py-1.5 text-[11px]">
                      {idx === 0 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-400">
                          <Star className="h-3 w-3 fill-amber-400" />
                          Cover
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleSetCoverPhoto(idx)}
                          className="text-slate-300 hover:text-amber-400 cursor-pointer transition-colors"
                        >
                          Set Cover
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove photo ${idx + 1}`}
                        onClick={() => handleRemovePhoto(idx)}
                        className="text-slate-400 hover:text-rose-400 cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-6 space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="kind"
                  className="mb-1.5 block text-xs font-semibold text-slate-300"
                >
                  Listing Type
                </label>
                <select
                  id="kind"
                  value={kind}
                  onChange={(e) =>
                    handleKindChange(e.target.value as ListingKind)
                  }
                  className="flex h-10 w-full rounded-lg border border-[#242E3D] bg-[#0D1118] px-3 py-2 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-amber-500"
                >
                  {Object.entries(KINDS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cat"
                  className="mb-1.5 block text-xs font-semibold text-slate-300"
                >
                  Category
                </label>
                <select
                  id="cat"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="flex h-10 w-full rounded-lg border border-[#242E3D] bg-[#0D1118] px-3 py-2 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-amber-500"
                >
                  <option value="">Choose category…</option>
                  {Object.entries(categoryGroups).map(([groupName, items]) => (
                    <optgroup key={groupName} label={groupName}>
                      {items.map((item) => (
                        <option key={item.key} value={item.key}>
                          {item.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="title"
                  className="mb-1.5 block text-xs font-semibold text-slate-300"
                >
                  Listing Title
                </label>
                <Input
                  id="title"
                  required
                  minLength={4}
                  maxLength={160}
                  placeholder="e.g. Sony FX6 Full-Frame Cinema Kit with 3x V-Mount Batteries"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="desc"
                  className="mb-1.5 block text-xs font-semibold text-slate-300"
                >
                  Description & Included Kit / Terms
                </label>
                <Textarea
                  id="desc"
                  required
                  minLength={10}
                  rows={5}
                  placeholder={
                    kind === 'location' || kind === 'facility'
                      ? 'Floor dimensions, power load (63A/125A), soundproofing, crew parking, permissions, recce terms…'
                      : 'Complete list of included accessories, lenses, batteries, attendant availability, pickup/delivery terms…'
                  }
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="city"
                  className="mb-1.5 block text-xs font-semibold text-slate-300"
                >
                  City / Production Hub
                </label>
                <Input
                  id="city"
                  list="indian-cities-list"
                  required
                  placeholder="e.g. Mumbai"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
                <datalist id="indian-cities-list">
                  {INDIAN_CITIES.map((c) => (
                    <option key={c} value={c} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="price"
                    className="mb-1.5 block text-xs font-semibold text-slate-300"
                  >
                    Rate / Price (₹)
                  </label>
                  <Input
                    id="price"
                    type="number"
                    min={0}
                    placeholder="Blank = Quote"
                    value={priceRupees}
                    onChange={(e) => setPriceRupees(e.target.value)}
                  />
                </div>

                {kind === 'equipment_sale' ? (
                  <div>
                    <label
                      htmlFor="cond"
                      className="mb-1.5 block text-xs font-semibold text-slate-300"
                    >
                      Condition
                    </label>
                    <select
                      id="cond"
                      value={condition}
                      onChange={(e) =>
                        setCondition(e.target.value as 'new' | 'used')
                      }
                      className="flex h-10 w-full rounded-lg border border-[#242E3D] bg-[#0D1118] px-3 py-2 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-amber-500"
                    >
                      <option value="new">New / Sealed</option>
                      <option value="used">Used / Inspected</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="unit"
                      className="mb-1.5 block text-xs font-semibold text-slate-300"
                    >
                      Billing Unit
                    </label>
                    <select
                      id="unit"
                      value={priceUnit}
                      onChange={(e) =>
                        setPriceUnit(e.target.value as PriceUnit)
                      }
                      className="flex h-10 w-full rounded-lg border border-[#242E3D] bg-[#0D1118] px-3 py-2 text-sm text-slate-100 focus-visible:outline-none focus-visible:border-amber-500"
                    >
                      <option value="day">Per Day</option>
                      <option value="shift">Per Shift (12 hr)</option>
                      <option value="hour">Per Hour</option>
                      <option value="project">Per Project</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Availability Window & Off-Dates Configuration */}
            {kind === 'equipment_sale' ? (
              <div className="border-t border-[#1E2633] pt-5">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-slate-200 space-y-1">
                  <div className="font-bold text-emerald-300">
                    Direct Equipment Purchase · Cash on Delivery (No Calendar
                    Required)
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    Buyers submit a <strong>Book Request (COD)</strong> with
                    their delivery address. Once you mark the item{' '}
                    <strong>Delivered</strong> after cash handover, this listing
                    is automatically removed from the marketplace.
                  </p>
                </div>
              </div>
            ) : (
              <div className="border-t border-[#1E2633] pt-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-amber-400" />
                      Availability Window & In-Between Off Dates
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Choose whether this listing is available all the time or
                      until a specific date, and click any in-between dates to
                      mark them unavailable.
                    </p>
                  </div>

                  <div className="inline-flex rounded-lg border border-[#242E3D] bg-[#0A0D12] p-0.5">
                    <button
                      type="button"
                      onClick={() => setAvailabilityMode('always')}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        availabilityMode === 'always'
                          ? 'bg-emerald-500 text-[#0A0D12]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Available All the Time
                    </button>
                    <button
                      type="button"
                      onClick={() => setAvailabilityMode('until_date')}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        availabilityMode === 'until_date'
                          ? 'bg-amber-500 text-[#0A0D12]'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      Available Till Date
                    </button>
                  </div>
                </div>

                {availabilityMode === 'until_date' && (
                  <div className="max-w-xs">
                    <label
                      htmlFor="available-until"
                      className="mb-1.5 block text-xs font-semibold text-slate-300"
                    >
                      Available Till Date
                    </label>
                    <Input
                      id="available-until"
                      type="date"
                      min={toLocalISODate()}
                      value={availableUntil}
                      onChange={(e) => setAvailableUntil(e.target.value)}
                    />
                  </div>
                )}

                <div className="rounded-xl border border-[#242E3D] bg-[#0D1118] p-4">
                  <AvailabilityCalendar
                    mode="edit"
                    availabilityMode={availabilityMode}
                    availableUntil={
                      availabilityMode === 'until_date' ? availableUntil : null
                    }
                    blockedDates={blockedDates}
                    bookedDates={bookedDates}
                    onToggleBlockDate={handleToggleBlockDate}
                  />
                </div>
              </div>
            )}

            {/* Technical Specs / Kit Highlights */}
            <div className="border-t border-[#1E2633] pt-5">
              <label
                htmlFor="new-spec"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Key Kit Specifications / Highlights
              </label>
              <div className="flex gap-2">
                <Input
                  id="new-spec"
                  placeholder="Add spec (e.g. Includes 3x 150Wh V-Mount Batteries)"
                  value={newSpec}
                  onChange={(e) => setNewSpec(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSpec();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleAddSpec}
                >
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </div>

              {specs.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {specs.map((spec, idx) => (
                    <li
                      key={`${spec}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#1E2633] bg-[#0A0D12] px-3 py-2 text-xs text-slate-300"
                    >
                      <span className="flex items-center gap-2">
                        <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        {spec}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSpec(idx)}
                        aria-label={`Remove ${spec}`}
                        className="text-slate-500 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Visibility & Verification toggles */}
            <div className="flex flex-wrap items-center gap-6 border-t border-[#1E2633] pt-5">
              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-amber-500"
                />
                <span>Visible in public search</span>
              </label>

              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verified}
                  onChange={(e) => setVerified(e.target.checked)}
                  className="h-4 w-4 rounded accent-emerald-500"
                />
                <span>Include SetHouse Verified inspection status</span>
              </label>
            </div>
          </Card>

          <div className="flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.back()}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="lg"
              loading={saving}
              loadingText={
                listingId ? 'Saving changes…' : 'Publishing listing…'
              }
            >
              {listingId ? 'Save Listing' : 'Publish Listing'}
            </Button>
          </div>
        </form>
      </div>

      {/* Live Preview Sidebar */}
      <aside className="space-y-3 lg:sticky lg:top-24 lg:self-start">
        <div className="flex items-center justify-between text-xs text-slate-400">
          <span className="font-semibold text-slate-200">
            Live Card Preview
          </span>
          <span>Updates as you type</span>
        </div>
        <div className="pointer-events-none">
          <ListingCard listing={previewListing} />
        </div>
        <p className="text-xs text-slate-500 leading-relaxed">
          Once published, your listing appears in Explore and under My Account →
          My Listings where you can manage booking requests and up to{' '}
          {MAX_LISTING_PHOTOS} Cloudinary photos.
        </p>
      </aside>
    </div>
  );
}
