'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import Link from 'next/link';
import {
  Check,
  Plus,
  Trash2,
  Calendar,
  ImagePlus,
  Star,
  MapPin,
  AlertTriangle,
} from 'lucide-react';
import {
  KINDS,
  ListingKind,
  PriceUnit,
  getCategoriesForKind,
  getCategoryLabel,
  getKindLabel,
} from '@/lib/taxonomy';
import {
  ListingRecord,
  ListingMediaItem,
  AvailabilityMode,
  MAX_LISTING_PHOTOS,
  toLocalISODate,
} from '@/lib/rules';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CityCombobox } from '@/components/city-combobox';
import { ListingCard } from '@/components/listing-card';
import { CloudinaryPhoto } from '@/components/cloudinary-photo';
import { AvailabilityCalendar } from '@/components/availability-calendar';
import { useApp } from '@/components/app-provider';

interface ListingPhotoDraft extends ListingMediaItem {
  file?: File;
}

export function ListingForm({ listingId }: { listingId?: string }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const photoSeqRef = useRef<number>(0);
  const previewUrlsRef = useRef<Set<string>>(new Set());
  const { toast, startLoader, stopLoader, currentUser, isAuthenticated, clerkEnabled } = useApp();

  const [kind, setKind] = useState<ListingKind>('equipment_hire');
  const [category, setCategory] = useState<string>('cinema-camera');
  const [title, setTitle] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [city, setCity] = useState<string>('Mumbai');
  const [pickupAddress, setPickupAddress] = useState<string>(
    currentUser.pickupAddress || ''
  );
  const [priceRupees, setPriceRupees] = useState<string>('');
  const [priceUnit, setPriceUnit] = useState<PriceUnit>('day');
  const [condition, setCondition] = useState<'new' | 'used'>('used');
  const [active, setActive] = useState<boolean>(true);

  const [photos, setPhotos] = useState<ListingPhotoDraft[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState<boolean>(false);
  const [photoError, setPhotoError] = useState<string>('');
  const [cloudinaryCloudName, setCloudinaryCloudName] =
    useState<string>('eue7ssql');

  const [availabilityMode, setAvailabilityMode] =
    useState<AvailabilityMode>('always');
  const [availableUntil, setAvailableUntil] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 60);
    return toLocalISODate(d);
  });
  const [blockedDates, setBlockedDates] = useState<string[]>([]);
  const [bookedDates, setBookedDates] = useState<string[]>([]);
  const [specs, setSpecs] = useState<string[]>([]);
  const [newSpec, setNewSpec] = useState<string>('');
  const [error, setError] = useState<string>('');
  const [loadingExisting, setLoadingExisting] = useState<boolean>(
    Boolean(listingId)
  );
  const [saving, setSaving] = useState<boolean>(false);

  const categoryGroups = useMemo(() => getCategoriesForKind(kind), [kind]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/cloudinary/upload', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.cloudName) setCloudinaryCloudName(data.cloudName);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(
    () => () => {
      previewUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      previewUrlsRef.current.clear();
    },
    []
  );

  useEffect(() => {
    if (!listingId) return;
    const controller = new AbortController();
    fetch(`/api/listings/${listingId}`, { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('Not found'))))
      .then((data) => {
        const l: ListingRecord = data.listing;
        setKind(l.kind);
        setCategory(l.category);
        setTitle(l.title);
        setDescription(l.description);
        setCity(l.city);
        setPickupAddress((prev) => l.pickup_address || prev || '');
        setPriceRupees(
          l.price_paise !== null ? String(Math.round(l.price_paise / 100)) : ''
        );
        setPriceUnit(l.price_unit);
        if (l.condition) setCondition(l.condition);
        setActive(l.active);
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
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError('Could not load listing details.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingExisting(false);
          stopLoader();
        }
      });

    return () => controller.abort();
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

  function handleFileUpload(fileList: FileList | null) {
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

    const invalidFile = selectedFiles.find(
      (file) =>
        !['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(
          file.type
        ) || file.size > 8 * 1024 * 1024
    );
    if (invalidFile) {
      const msg =
        invalidFile.size > 8 * 1024 * 1024
          ? `"${invalidFile.name}" exceeds the 8 MB per-photo limit.`
          : `"${invalidFile.name}" is not a supported image format. Use JPEG, PNG, WebP, or AVIF.`;
      setPhotoError(msg);
      toast(msg, 'error');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const newPhotos = selectedFiles.map((file) => {
      photoSeqRef.current += 1;
      const url = URL.createObjectURL(file);
      previewUrlsRef.current.add(url);
      return {
        id: `local-photo-${Date.now().toString(36)}-${photoSeqRef.current}`,
        kind: 'photo' as const,
        url,
        caption: file.name.replace(/\.[^.]+$/, ''),
        file,
      };
    });
    setPhotos((prev) => [...prev, ...newPhotos].slice(0, MAX_LISTING_PHOTOS));
    if (fileInputRef.current) fileInputRef.current.value = '';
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
    setPhotos((prev) => {
      const removed = prev[idx];
      if (removed?.file) {
        URL.revokeObjectURL(removed.url);
        previewUrlsRef.current.delete(removed.url);
      }
      return prev.filter((_, i) => i !== idx);
    });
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
      setError('Please choose or enter a city.');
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
      let savedPhotos = cappedPhotos;
      const localPhotos = cappedPhotos.filter(
        (photo): photo is ListingPhotoDraft & { file: File } =>
          Boolean(photo.file)
      );

      if (localPhotos.length > 0) {
        setUploadingPhotos(true);
        const formData = new FormData();
        formData.append(
          'existingCount',
          String(cappedPhotos.length - localPhotos.length)
        );
        localPhotos.forEach((photo) => {
          formData.append('files', photo.file);
        });

        const uploadResponse = await fetch('/api/cloudinary/upload', {
          method: 'POST',
          body: formData,
        });
        const uploadData = await uploadResponse.json();
        if (!uploadResponse.ok) {
          throw new Error(uploadData.detail || 'Photo upload failed.');
        }

        const uploadedItems: ListingMediaItem[] = uploadData.uploaded || [];
        if (uploadedItems.length !== localPhotos.length) {
          throw new Error(
            'Some photos could not be uploaded. Please try again.'
          );
        }

        let uploadedIndex = 0;
        savedPhotos = cappedPhotos.map((photo) => {
          if (!photo.file) return photo;
          URL.revokeObjectURL(photo.url);
          previewUrlsRef.current.delete(photo.url);
          return uploadedItems[uploadedIndex++];
        });
        setPhotos(savedPhotos);
        setUploadingPhotos(false);
      }

      const mediaPhotos: ListingMediaItem[] = savedPhotos.map(
        ({ file: _file, ...photo }) => photo
      );
      const payload = {
        kind,
        category,
        title: title.trim(),
        description: description.trim(),
        city: city.trim(),
        pickup_address: pickupAddress.trim() || currentUser.pickupAddress || city.trim(),
        price_rupees:
          priceRupees.trim() === '' ? null : Math.round(Number(priceRupees)),
        price_unit: isSale ? 'item' : priceUnit,
        condition: isSale ? condition : null,
        active,
        specs,
        cover_url: mediaPhotos[0]?.url || null,
        media: mediaPhotos,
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
      setUploadingPhotos(false);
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
    verified_until: null,
    owner_id: currentUser.id,
    owner_slug: currentUser.slug,
    owner_name: currentUser.studioName,
    owner_role: getKindLabel(kind),
    rating: null,
    review_count: 0,
    cover_url: photos[0]?.url || null,
    media: photos,
    specs,
    availability_mode: availabilityMode,
    available_until:
      availabilityMode === 'until_date' ? availableUntil : null,
    blocked_dates: blockedDates,
    booked_dates: bookedDates,
    distance_km: null,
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
        {clerkEnabled &&
          isAuthenticated &&
          currentUser.verificationStatus !== 'verified' && (
            <Card className="border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-100">
                <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-amber-300">
                    Provider Verification Required Before Publishing
                  </div>
                  <p className="text-amber-100/90 mt-0.5">
                    Upload studio verification photos, a walkthrough video, your
                    self-pickup address, and bio in My Account first.
                  </p>
                </div>
              </div>
              <Link href="/account?onboarding=1#verification">
                <Button size="sm" variant="default">
                  Complete Verification
                </Button>
              </Link>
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
                  Listing Photos (Max {MAX_LISTING_PHOTOS} Photos)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Preview your photos here. They upload to Cloudinary when you
                  publish or save the listing; the first photo is the cover.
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

            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={fileInputRef}
                id="cloudinary-photo-files"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/avif"
                disabled={uploadingPhotos || saving || remainingSlots <= 0}
                onChange={(e) => handleFileUpload(e.target.files)}
                className="sr-only"
              />
              <Button
                type="button"
                variant="secondary"
                disabled={uploadingPhotos || saving || remainingSlots <= 0}
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" />
                {remainingSlots <= 0
                  ? `Limit Reached (${MAX_LISTING_PHOTOS}/${MAX_LISTING_PHOTOS})`
                  : `Choose Photos (${remainingSlots} left)`}
              </Button>
            </div>

            {photoError && (
              <p
                role="alert"
                className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-200"
              >
                {photoError}
              </p>
            )}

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
                        cloudNameOverride={cloudinaryCloudName}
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
                <Select
                  value={kind}
                  onValueChange={(val) => handleKindChange(val as ListingKind)}
                >
                  <SelectTrigger id="kind" aria-label="Listing Type">
                    <SelectValue placeholder="Select listing type" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(KINDS).map(([k, label]) => (
                      <SelectItem key={k} value={k}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label
                  htmlFor="cat"
                  className="mb-1.5 block text-xs font-semibold text-slate-300"
                >
                  Category
                </label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger id="cat" aria-label="Category">
                    <SelectValue placeholder="Choose category…" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(categoryGroups).map(([groupName, items]) => (
                      <SelectGroup key={groupName}>
                        <SelectLabel>{groupName}</SelectLabel>
                        {items.map((item) => (
                          <SelectItem key={item.key} value={item.key}>
                            {item.label}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    ))}
                  </SelectContent>
                </Select>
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
                      : 'Complete list of included accessories, lenses, batteries, serial condition, and self-pickup inspection hours…'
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
                <CityCombobox
                  id="city"
                  variant="field"
                  allowClear={false}
                  value={city}
                  placeholder="Select city"
                  onChange={setCity}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="pickup-address"
                  className="mb-1.5 block text-xs font-semibold text-slate-300 flex items-center gap-1.5"
                >
                  <MapPin className="h-3.5 w-3.5 text-amber-400" />
                  Self-Pickup Address (No delivery — buyers/hirers collect here)
                </label>
                <Input
                  id="pickup-address"
                  placeholder="e.g. Plot 18, Veera Desai Industrial Estate, Andheri West, Mumbai"
                  value={pickupAddress}
                  onChange={(e) => setPickupAddress(e.target.value)}
                />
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
                    <Select
                      value={condition}
                      onValueChange={(val) =>
                        setCondition(val as 'new' | 'used')
                      }
                    >
                      <SelectTrigger id="cond" aria-label="Condition">
                        <SelectValue placeholder="Condition" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="new">New / Sealed</SelectItem>
                        <SelectItem value="used">Used / Inspected</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="unit"
                      className="mb-1.5 block text-xs font-semibold text-slate-300"
                    >
                      Billing Unit
                    </label>
                    <Select
                      value={priceUnit}
                      onValueChange={(val) => setPriceUnit(val as PriceUnit)}
                    >
                      <SelectTrigger id="unit" aria-label="Billing Unit">
                        <SelectValue placeholder="Billing unit" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="day">Per Day</SelectItem>
                        <SelectItem value="shift">Per Shift (12 hr)</SelectItem>
                        <SelectItem value="hour">Per Hour</SelectItem>
                        <SelectItem value="project">Per Project</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </div>

            {/* Availability Window & Off-Dates Configuration */}
            {kind === 'equipment_sale' ? (
              <div className="border-t border-[#1E2633] pt-5">
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-slate-200 space-y-1">
                  <div className="font-bold text-emerald-300">
                    Direct Equipment Purchase · Self-Pickup & Platform Escrow (No
                    Calendar Needed)
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    There is no delivery. Buyers place an on-platform{' '}
                    <strong>Book Request</strong> (4% marketplace fee split
                    evenly: 2% buyer + 2% provider, ₹0 membership). Once they
                    inspect and pick up at your location and you mark{' '}
                    <strong>Picked Up &amp; Settled</strong>, payout releases
                    and this listing is automatically removed.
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

            {/* Visibility toggle */}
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
            </div>
          </Card>

          <div className="flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              disabled={saving}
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
