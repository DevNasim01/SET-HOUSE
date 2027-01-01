'use client';

import React from 'react';
import { CldImage } from 'next-cloudinary';

const DEFAULT_CLOUD_NAME =
  process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || 'eue7ssql';

function parseCloudinaryHostCloudName(src: string): {
  isCloudinary: boolean;
  cloudName: string;
} {
  const trimmed = src.trim();
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return { isCloudinary: false, cloudName: DEFAULT_CLOUD_NAME };
  }
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) {
    return { isCloudinary: true, cloudName: DEFAULT_CLOUD_NAME };
  }
  try {
    const u = new URL(trimmed);
    if (u.hostname === 'res.cloudinary.com') {
      const seg = u.pathname.split('/').filter(Boolean)[0];
      return {
        isCloudinary: true,
        cloudName: seg || DEFAULT_CLOUD_NAME,
      };
    }
    return { isCloudinary: false, cloudName: DEFAULT_CLOUD_NAME };
  } catch {
    return { isCloudinary: false, cloudName: DEFAULT_CLOUD_NAME };
  }
}

export function CloudinaryPhoto({
  src,
  alt,
  width = 800,
  height = 600,
  loading,
  className = '',
  cloudNameOverride,
  onError,
}: {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  loading?: 'eager' | 'lazy';
  className?: string;
  cloudNameOverride?: string;
  onError?: () => void;
}) {
  const parsed = parseCloudinaryHostCloudName(src);

  if (parsed.isCloudinary) {
    return (
      <CldImage
        src={src}
        alt={alt}
        width={width}
        height={height}
        loading={loading}
        crop={{
          type: 'auto',
          source: true,
        }}
        config={{
          cloud: {
            cloudName: cloudNameOverride || parsed.cloudName,
          },
        }}
        referrerPolicy="no-referrer"
        onError={onError}
        className={className}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={loading}
      referrerPolicy="no-referrer"
      onError={onError}
      className={className}
    />
  );
}
