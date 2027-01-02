import { NextRequest, NextResponse } from 'next/server';
import {
  getPublicCloudName,
  isCloudinaryServerConfigured,
  uploadMediaBufferToCloudinary,
} from '@/lib/cloudinary';
import { MAX_LISTING_PHOTOS, ListingMediaItem } from '@/lib/rules';
import { getResolvedServerActor } from '@/lib/server-auth';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

const MAX_IMAGE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB per photo
const MAX_VIDEO_SIZE_BYTES = 35 * 1024 * 1024; // 35 MB per verification video

export async function GET() {
  return NextResponse.json({
    configured: isCloudinaryServerConfigured(),
    cloudName: getPublicCloudName(),
    maxPhotos: MAX_LISTING_PHOTOS,
  });
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
      return NextResponse.json(
        { detail: 'Please sign in to upload photos or videos.' },
        { status: 401 }
      );
    }

    const formData = await req.formData();
    const mediaType =
      formData.get('mediaType') === 'video' ? 'video' : 'photo';
    const purpose =
      formData.get('purpose') === 'verification' ? 'verification' : 'listing';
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
        {
          detail:
            mediaType === 'video'
              ? 'Please choose a video file to upload.'
              : 'Please choose at least one image file to upload.',
        },
        { status: 400 }
      );
    }

    if (mediaType === 'video') {
      if (files.length > 1) {
        return NextResponse.json(
          { detail: 'Please upload 1 verification walkthrough video at a time.' },
          { status: 400 }
        );
      }
      const videoFile = files[0];
      if (!ALLOWED_VIDEO_MIME_TYPES.has(videoFile.type)) {
        return NextResponse.json(
          {
            detail: `Unsupported video format for "${videoFile.name}". Please upload MP4, WebM, or MOV.`,
          },
          { status: 400 }
        );
      }
      if (videoFile.size > MAX_VIDEO_SIZE_BYTES) {
        return NextResponse.json(
          {
            detail: `"${videoFile.name}" exceeds the 35 MB verification video limit.`,
          },
          { status: 400 }
        );
      }
    } else {
      if (existingCount + files.length > MAX_LISTING_PHOTOS) {
        const remaining = Math.max(0, MAX_LISTING_PHOTOS - existingCount);
        return NextResponse.json(
          {
            detail:
              remaining === 0
                ? `Maximum ${MAX_LISTING_PHOTOS} photos allowed. Remove a photo before uploading another.`
                : `At most ${MAX_LISTING_PHOTOS} photos are allowed. You can add ${remaining} more.`,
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
        if (file.size > MAX_IMAGE_SIZE_BYTES) {
          return NextResponse.json(
            {
              detail: `"${file.name}" exceeds the 8 MB per-photo limit.`,
            },
            { status: 400 }
          );
        }
      }
    }

    if (!isCloudinaryServerConfigured()) {
      return NextResponse.json(
        {
          code: 'CLOUDINARY_NOT_CONFIGURED',
          detail:
            'Cloudinary uploads are not configured. Please try again later.',
        },
        { status: 503 }
      );
    }

    const uploaded: ListingMediaItem[] = [];
    const folder =
      mediaType === 'video'
        ? 'sethouse/verification-videos'
        : purpose === 'verification'
          ? 'sethouse/verification-photos'
          : 'sethouse/listings';

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const arrayBuf = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      const res = await uploadMediaBufferToCloudinary(
        buffer,
        file.name,
        mediaType,
        folder
      );
      uploaded.push({
        id: `cld-${Date.now().toString(36)}-${i}`,
        kind: mediaType,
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
