'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  Video,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  MapPin,
  FileCheck2,
  Upload,
  CheckCircle2,
} from 'lucide-react';
import {
  ListingMediaItem,
  ProviderProfileRecord,
  MAX_VERIFICATION_PHOTOS,
  validateGSTIN,
} from '@/lib/rules';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { CityCombobox } from '@/components/city-combobox';
import { CloudinaryPhoto } from '@/components/cloudinary-photo';
import { useApp } from '@/components/app-provider';

export function ProviderVerificationCard({
  onboardingHighlight = false,
}: {
  onboardingHighlight?: boolean;
}) {
  const { currentUser, isAuthenticated, clerkEnabled, toast, refreshProfile } =
    useApp();
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [error, setError] = useState('');

  const [studioName, setStudioName] = useState(currentUser.studioName);
  const [city, setCity] = useState(currentUser.city || 'Mumbai');
  const [pickupAddress, setPickupAddress] = useState(
    currentUser.pickupAddress || ''
  );
  const [aboutBio, setAboutBio] = useState(currentUser.bio || '');
  const [gstNumber, setGstNumber] = useState(currentUser.gstNumber || '');
  const [photos, setPhotos] = useState<ListingMediaItem[]>([]);
  const [video, setVideo] = useState<ListingMediaItem | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<
    'verified' | 'incomplete'
  >(currentUser.verificationStatus);

  useEffect(() => {
    if (clerkEnabled && !isAuthenticated) {
      return;
    }

    const controller = new AbortController();
    fetch('/api/profile', { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const p: ProviderProfileRecord | undefined = data?.profile;
        if (!p) return;
        setStudioName(p.studio_name || currentUser.studioName);
        setCity(p.city || 'Mumbai');
        setPickupAddress(p.pickup_address || '');
        setAboutBio(p.about_bio || '');
        setGstNumber(p.gst_number || '');
        setPhotos(p.verification_photos || []);
        setVideo(p.verification_video || null);
        setVerificationStatus(p.verification_status);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [clerkEnabled, isAuthenticated, currentUser.id, currentUser.studioName]);

  if (clerkEnabled && !isAuthenticated) {
    return null;
  }

  async function handleUploadPhotos(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError('');
    const remaining = MAX_VERIFICATION_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`Maximum ${MAX_VERIFICATION_PHOTOS} verification photos allowed.`);
      return;
    }
    const files = Array.from(fileList).slice(0, remaining);
    const formData = new FormData();
    formData.append('mediaType', 'photo');
    formData.append('purpose', 'verification');
    formData.append('existingCount', String(photos.length));
    files.forEach((f) => formData.append('files', f));

    setUploadingPhotos(true);
    try {
      const res = await fetch('/api/cloudinary/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not upload verification photos.');
      }
      const next = [...photos, ...(data.uploaded || [])].slice(
        0,
        MAX_VERIFICATION_PHOTOS
      );
      setPhotos(next);
      toast('Verification photos uploaded to Cloudinary', 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Photo upload failed.';
      setError(msg);
      toast(msg, 'error');
    } finally {
      setUploadingPhotos(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  }

  async function handleUploadVideo(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setError('');
    const file = fileList[0];
    const formData = new FormData();
    formData.append('mediaType', 'video');
    formData.append('purpose', 'verification');
    formData.append('files', file);

    setUploadingVideo(true);
    try {
      const res = await fetch('/api/cloudinary/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not upload walkthrough video.');
      }
      const uploaded = (data.uploaded || [])[0] || null;
      setVideo(uploaded);
      toast('Walkthrough video uploaded to Cloudinary', 'success');
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Video upload failed.';
      setError(msg);
      toast(msg, 'error');
    } finally {
      setUploadingVideo(false);
      if (videoInputRef.current) videoInputRef.current.value = '';
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    if (studioName.trim().length < 2) {
      setError('Enter your studio or provider name.');
      return;
    }
    if (!city.trim()) {
      setError('Select your primary city.');
      return;
    }
    if (pickupAddress.trim().length < 8) {
      setError(
        'Enter your complete self-pickup location address (minimum 8 characters).'
      );
      return;
    }
    if (aboutBio.trim().length < 20) {
      setError(
        'Write at least 20 characters about yourself, your studio, and your gear inventory.'
      );
      return;
    }
    if (photos.length === 0) {
      setError('Upload at least 1 verification photo of your gear bay or ID.');
      return;
    }
    if (!video) {
      setError('Upload a short verification walkthrough video.');
      return;
    }
    if (gstNumber.trim()) {
      const check = validateGSTIN(gstNumber);
      if (!check.valid) {
        setError(check.error || 'Enter a valid 15-character GSTIN.');
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch('/api/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: currentUser.name,
          studio_name: studioName.trim(),
          city: city.trim(),
          pickup_address: pickupAddress.trim(),
          about_bio: aboutBio.trim(),
          gst_number: gstNumber.trim() || null,
          verification_photos: photos,
          verification_video: video,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || 'Could not save verification profile.');
      }
      setVerificationStatus(data.profile.verification_status);
      refreshProfile();
      toast(
        'Provider verification saved! You can now publish gear & manage pickups.',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed.';
      setError(msg);
      toast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      id="verification"
      className={`p-6 space-y-5 ${
        onboardingHighlight || verificationStatus !== 'verified'
          ? 'border-amber-500/40'
          : 'border-[#1E2633]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#1E2633] pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              {verificationStatus === 'verified' ? (
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
              ) : (
                <AlertTriangle className="h-5 w-5 text-amber-400" />
              )}
              Provider Verification & Marketplace Profile
            </h2>
            <Badge
              variant={
                verificationStatus === 'verified' ? 'emerald' : 'default'
              }
            >
              {verificationStatus === 'verified'
                ? 'Verified Provider'
                : 'Verification Required to List'}
            </Badge>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed max-w-3xl">
            Free membership (₹0) · SetHouse charges a flat 4% marketplace fee
            split evenly (2% buyer + 2% provider). Upload authentic studio/gear
            photos, a walkthrough video, and your bio below so buyers can verify
            you before self-pickup.
          </p>
        </div>

        <div className="text-xs text-slate-400 font-mono">
          {gstNumber.trim() ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-400">
              <FileCheck2 className="h-3.5 w-3.5" />
              GSTIN saved
            </span>
          ) : (
            <span>GSTIN required at 1st transaction</span>
          )}
        </div>
      </div>

      {loading ? (
        <div className="h-36 animate-pulse rounded-xl bg-[#0D1118]" />
      ) : (
        <form onSubmit={handleSave} className="space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-200"
            >
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ver-studio-name"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Studio / Provider Name
              </label>
              <Input
                id="ver-studio-name"
                required
                value={studioName}
                onChange={(e) => setStudioName(e.target.value)}
                placeholder="e.g. KinoGrip Studios Andheri"
              />
            </div>

            <div>
              <label
                htmlFor="ver-city"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                Primary Production Hub
              </label>
              <CityCombobox
                id="ver-city"
                variant="field"
                allowClear={false}
                value={city}
                onChange={setCity}
                placeholder="Select city"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ver-pickup-address"
                className="mb-1.5 block text-xs font-semibold text-slate-300 flex items-center gap-1.5"
              >
                <MapPin className="h-3.5 w-3.5 text-amber-400" />
                Self-Pickup Address (No delivery — buyers/hirers pick up here)
              </label>
              <Input
                id="ver-pickup-address"
                required
                value={pickupAddress}
                onChange={(e) => setPickupAddress(e.target.value)}
                placeholder="Plot / Studio address, landmark, pin code"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ver-bio"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                About Yourself & Gear Authentication Bio (min 20 characters)
              </label>
              <Textarea
                id="ver-bio"
                required
                rows={3}
                value={aboutBio}
                onChange={(e) => setAboutBio(e.target.value)}
                placeholder="Describe your equipment house, production track record, serial verification process, and pickup hours..."
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ver-gstin"
                className="mb-1.5 block text-xs font-semibold text-slate-300"
              >
                GST Number (GSTIN — Optional now, mandatory on your first
                transaction)
              </label>
              <Input
                id="ver-gstin"
                maxLength={15}
                value={gstNumber}
                onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                placeholder="15-character GSTIN (e.g. 27AABCU9603R1ZM)"
                className="font-mono uppercase max-w-md"
              />
            </div>
          </div>

          {/* Verification Photos + Video */}
          <div className="grid gap-5 lg:grid-cols-2 border-t border-[#1E2633] pt-5">
            {/* Photos */}
            <div className="space-y-3 rounded-xl border border-[#242E3D] bg-[#0B0F16] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Camera className="h-4 w-4 text-amber-400" />
                    Studio & Equipment Verification Photos
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Upload 1 to {MAX_VERIFICATION_PHOTOS} photos of your
                    warehouse, gear shelf, or business card.
                  </p>
                </div>
                <span className="font-mono text-xs text-slate-300">
                  {photos.length}/{MAX_VERIFICATION_PHOTOS}
                </span>
              </div>

              <input
                ref={photoInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={(e) => handleUploadPhotos(e.target.files)}
                className="sr-only"
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={uploadingPhotos}
                loadingText="Uploading photos…"
                disabled={
                  uploadingPhotos || photos.length >= MAX_VERIFICATION_PHOTOS
                }
                onClick={() => photoInputRef.current?.click()}
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Verification Photos
              </Button>

              {photos.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5">
                  {photos.map((photo, idx) => (
                    <div
                      key={`${photo.url}-${idx}`}
                      className="group relative overflow-hidden rounded-lg border border-[#242E3D]"
                    >
                      <div className="aspect-[4/3] w-full">
                        <CloudinaryPhoto
                          src={photo.url}
                          alt={photo.caption || `Verification ${idx + 1}`}
                          width={320}
                          height={240}
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove verification photo ${idx + 1}`}
                        onClick={() =>
                          setPhotos((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute right-1.5 top-1.5 rounded bg-[#0A0D12]/80 p-1 text-slate-300 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Walkthrough Video */}
            <div className="space-y-3 rounded-xl border border-[#242E3D] bg-[#0B0F16] p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Video className="h-4 w-4 text-emerald-400" />
                    Walkthrough Verification Video
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Upload 1 short walkthrough video (MP4/WebM/MOV, max 35 MB)
                    showing yourself & gear cases.
                  </p>
                </div>
                {video && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                )}
              </div>

              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => handleUploadVideo(e.target.files)}
                className="sr-only"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  loading={uploadingVideo}
                  loadingText="Uploading video…"
                  disabled={uploadingVideo}
                  onClick={() => videoInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {video ? 'Replace Walkthrough Video' : 'Upload Walkthrough Video'}
                </Button>
                {video && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setVideo(null)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </Button>
                )}
              </div>

              {video && (
                <div className="overflow-hidden rounded-lg border border-[#242E3D] bg-[#05070B]">
                  {video.url.startsWith('https://') ? (
                    <video
                      src={video.url}
                      controls
                      playsInline
                      className="aspect-video w-full object-cover"
                    />
                  ) : (
                    <div className="p-3 text-xs text-slate-300 flex items-center gap-2">
                      <Video className="h-4 w-4 text-emerald-400 shrink-0" />
                      <span>
                        {video.caption || 'Walkthrough verification clip'} (
                        {video.url})
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-400">
              Your bio, pickup address, photos, and walkthrough video appear on
              your public listings for buyer trust.
            </span>
            <Button
              type="submit"
              loading={saving}
              loadingText="Saving verification…"
            >
              <ShieldCheck className="h-4 w-4" />
              Save Verification Profile
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
