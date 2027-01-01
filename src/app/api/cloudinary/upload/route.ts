import { NextRequest, NextResponse } from 'next/server';
import {
  getPublicCloudName,
  isCloudinaryServerConfigured,
  uploadImageBufferToCloudinary,
} from '@/lib/cloudinary';
import { MAX_LISTING_PHOTOS, ListingMediaItem } from '@/lib/rules';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB per photo

export async function GET() {
  return NextResponse.json({
    configured: isCloudinaryServerConfigured(),
    cloudName: getPublicCloudName(),
    maxPhotos: MAX_LISTING_PHOTOS,
  });
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const existingCountRaw = Number(formData.get('existingCount') ?? 0);
    const existingCount = Number.isFinite(existingCountRaw)
      ? Math.max(0, Math.floor(existingCountRaw))
      : 0;

    const rawEntries = formData.getAll('files');
    const files = rawEntries.filter(
      (item): item is File => item instanceof File && item.size > 0
    );

    if (files.length === 0) {
      return NextResponse.json(
        { detail: 'Please choose at least one image file to upload.' },
        { status: 400 }
      );
    }

    if (existingCount + files.length > MAX_LISTING_PHOTOS) {
      const remaining = Math.max(0, MAX_LISTING_PHOTOS - existingCount);
      return NextResponse.json(
        {
          detail:
            remaining === 0
              ? `Maximum ${MAX_LISTING_PHOTOS} photos allowed per listing. Remove a photo before uploading another.`
              : `At most ${MAX_LISTING_PHOTOS} photos are allowed per listing. You can add ${remaining} more.`,
        },
        { status: 400 }
      );
    }

    for (const file of files) {
      if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
        return NextResponse.json(
          {
            detail: `Unsupported image format for "${file.name}". Please upload JPEG, PNG, WebP, or AVIF.`,
          },
          { status: 400 }
        );
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        return NextResponse.json(
          {
            detail: `"${file.name}" exceeds the 8 MB per-photo limit.`,
          },
          { status: 400 }
        );
      }
    }

    if (!isCloudinaryServerConfigured()) {
      return NextResponse.json(
        {
          code: 'CLOUDINARY_NOT_CONFIGURED',
          detail:
            'Add CLOUDINARY_URL in Settings → Secrets to upload local image files directly, or attach a Cloudinary sample / Public ID below.',
        },
        { status: 503 }
      );
    }

    const uploaded: ListingMediaItem[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const res = await uploadImageBufferToCloudinary(buffer, file.name);
      uploaded.push({
        id: `cld-${Date.now().toString(36)}-${i}`,
        kind: 'photo',
        url: res.secure_url,
        public_id: res.public_id,
        caption: file.name.replace(/\.[^.]+$/, ''),
      });
    }

    return NextResponse.json({
      cloudName: getPublicCloudName(),
      uploaded,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Cloudinary upload failed.';
    return NextResponse.json({ detail: message }, { status: 500 });
  }
}
