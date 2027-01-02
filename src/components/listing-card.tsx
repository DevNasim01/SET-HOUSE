'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import {
  Camera,
  SunMedium,
  Mic,
  Clapperboard,
  Building2,
  MapPin,
  Film,
  Star,
  Check,
} from 'lucide-react';
import { ListingRecord, formatINR } from '@/lib/rules';
import { PRICE_UNIT_LABELS, ListingKind } from '@/lib/taxonomy';
import { CloudinaryPhoto } from '@/components/cloudinary-photo';

const KIND_ACCENTS: Record<
  ListingKind,
  {
    gradient: string;
    accentText: string;
    iconBg: string;
  }
> = {
  equipment_hire: {
    gradient: 'from-amber-500/20 via-amber-500/5 to-[#11161F]',
    accentText: 'text-amber-400',
    iconBg: 'text-amber-400/80',
  },
  equipment_sale: {
    gradient: 'from-orange-500/20 via-orange-500/5 to-[#11161F]',
    accentText: 'text-orange-400',
    iconBg: 'text-orange-400/80',
  },
  professional: {
    gradient: 'from-sky-500/20 via-sky-500/5 to-[#11161F]',
    accentText: 'text-sky-400',
    iconBg: 'text-sky-400/80',
  },
  facility: {
    gradient: 'from-emerald-500/20 via-emerald-500/5 to-[#11161F]',
    accentText: 'text-emerald-400',
    iconBg: 'text-emerald-400/80',
  },
  location: {
    gradient: 'from-teal-500/20 via-teal-500/5 to-[#11161F]',
    accentText: 'text-teal-400',
    iconBg: 'text-teal-400/80',
  },
  production_house: {
    gradient: 'from-indigo-500/20 via-indigo-500/5 to-[#11161F]',
    accentText: 'text-indigo-400',
    iconBg: 'text-indigo-400/80',
  },
};

export function CategoryIcon({
  category,
  kind,
  className = '',
}: {
  category: string;
  kind: ListingKind;
  className?: string;
}) {
  if (
    category.includes('light') ||
    category.includes('hmi') ||
    category === 'gaffer'
  ) {
    return <SunMedium className={className} />;
  }
  if (
    category.includes('mic') ||
    category.includes('audio') ||
    category === 'sound' ||
    category.includes('sound')
  ) {
    return <Mic className={className} />;
  }
  if (kind === 'facility') {
    return <Building2 className={className} />;
  }
  if (kind === 'location') {
    return <MapPin className={className} />;
  }
  if (kind === 'professional') {
    return <Clapperboard className={className} />;
  }
  if (kind === 'production_house') {
    return <Film className={className} />;
  }
  return <Camera className={className} />;
}

export function ListingCoverVisual({
  listing,
  className = '',
}: {
  listing: ListingRecord;
  className?: string;
}) {
  const [imgError, setImgError] = useState(false);
  const style = KIND_ACCENTS[listing.kind] || KIND_ACCENTS.equipment_hire;
  const photos = (listing.media || []).filter((m) => m.kind === 'photo');
  const activeCover = listing.cover_url || photos[0]?.url || null;

  if (activeCover && !imgError) {
    return (
      <div className={`relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br from-[#161C26] to-[#0D1118] ${className}`}>
        <CloudinaryPhoto
          src={activeCover}
          alt={listing.title}
          width={800}
          height={600}
          loading="eager"
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
        {photos.length > 1 && (
          <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md border border-white/15 bg-[#0A0D12]/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-white backdrop-blur-sm">
            <Camera className="h-3 w-3 text-amber-400" />
            {photos.length}/4
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative flex aspect-[4/3] w-full flex-col justify-between overflow-hidden bg-gradient-to-br ${style.gradient} p-5 ${className}`}
    >
      <div className="flex items-center justify-between text-xs text-slate-400">
        <span className="font-mono tracking-tight text-slate-300">
          {listing.kind_label}
        </span>
        {listing.verified_until && (
          <span className="inline-flex items-center gap-1 font-medium text-emerald-400">
            <Check className="h-3.5 w-3.5" />
            Verified
          </span>
        )}
      </div>

      <div className="my-auto flex flex-col items-center justify-center gap-2.5 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 bg-[#0A0D12]/60 shadow-inner">
          <CategoryIcon
            category={listing.category}
            kind={listing.kind}
            className={`h-6 w-6 ${style.iconBg}`}
          />
        </div>
        <span className="px-4 text-xs font-medium text-slate-300">
          {listing.category_label}
        </span>
      </div>

      <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono">
        <span className="truncate max-w-[70%]">
          {listing.specs?.[0] || listing.owner_name}
        </span>
        <span>{listing.city}</span>
      </div>
    </div>
  );
}

export function ListingCard({ listing }: { listing: ListingRecord }) {
  const style = KIND_ACCENTS[listing.kind] || KIND_ACCENTS.equipment_hire;

  return (
    <motion.div
      whileHover={{ y: -3 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="h-full"
    >
      <Link
        href={`/listing/${listing.id}`}
        className="group flex h-full flex-col overflow-hidden rounded-xl border border-[#1E2633] bg-[#11161F] transition-colors duration-150 hover:border-amber-500/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
      >
        <div className="relative overflow-hidden border-b border-[#1E2633]">
          <ListingCoverVisual
            listing={listing}
            className="transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </div>

        <div className="flex flex-1 flex-col gap-2 p-5">
          {/* Unboxed clean metadata line */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
            <span className={`font-semibold ${style.accentText}`}>
              {listing.category_label}
            </span>
            <span aria-hidden="true">·</span>
            <span>{listing.kind_label}</span>
            {listing.kind === 'equipment_sale' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-emerald-400">Self-Pickup</span>
              </>
            )}
            {listing.condition && (
              <>
                <span aria-hidden="true">·</span>
                <span className="capitalize text-slate-300">
                  {listing.condition}
                </span>
              </>
            )}
          </div>

          <h3 className="line-clamp-2 text-base font-bold leading-snug text-slate-100 transition-colors group-hover:text-amber-400">
            {listing.title}
          </h3>

          <p className="text-xs text-slate-400">{listing.owner_name}</p>

          <div className="mt-auto flex items-end justify-between gap-2 border-t border-[#1E2633] pt-3.5">
            <div>
              <div className="font-mono text-base font-bold tabular-nums text-white">
                {formatINR(listing.price_paise)}{' '}
                {listing.price_paise !== null && (
                  <span className="font-sans text-xs font-normal text-slate-400">
                    {listing.kind === 'equipment_sale'
                      ? '· Self-Pickup'
                      : PRICE_UNIT_LABELS[listing.price_unit]}
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1 text-xs text-slate-400 tabular-nums">
                {listing.rating !== null ? (
                  <>
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    <span className="font-medium text-slate-200">
                      {listing.rating.toFixed(1)}
                    </span>
                    <span>({listing.review_count})</span>
                  </>
                ) : (
                  <span>New listing</span>
                )}
              </div>
            </div>

            <div className="text-right text-xs text-slate-400 tabular-nums">
              <div className="font-medium text-slate-300">{listing.city}</div>
              {listing.distance_km !== null && listing.distance_km > 0 && (
                <div>~{listing.distance_km} km</div>
              )}
            </div>
          </div>
        </div>
      </Link>
    </motion.div>
  );
}
