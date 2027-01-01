import { v2 as cloudinary } from 'cloudinary';

const DEFAULT_PUBLIC_CLOUD_NAME = 'eue7ssql';

interface ParsedCloudinaryCreds {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

function parseCloudinaryUrl(rawUrl?: string): ParsedCloudinaryCreds | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (
    !trimmed.startsWith('cloudinary://') ||
    trimmed.includes('<api_key>') ||
    trimmed.includes('<api_secret>')
  ) {
    return null;
  }

  try {
    const withoutScheme = trimmed.slice('cloudinary://'.length);
    const atIndex = withoutScheme.lastIndexOf('@');
    if (atIndex === -1) return null;

    const authPart = withoutScheme.slice(0, atIndex);
    const cloudName = withoutScheme.slice(atIndex + 1).split(/[/?#]/)[0]?.trim();
    const colonIndex = authPart.indexOf(':');
    if (colonIndex === -1) return null;

    const apiKey = decodeURIComponent(authPart.slice(0, colonIndex).trim());
    const apiSecret = decodeURIComponent(authPart.slice(colonIndex + 1).trim());

    if (
      !cloudName ||
      !apiKey ||
      !apiSecret ||
      apiSecret.includes('*')
    ) {
      return null;
    }

    return { cloudName, apiKey, apiSecret };
  } catch {
    return null;
  }
}

export function getServerCloudinaryConfig(): ParsedCloudinaryCreds | null {
  const fromUrl = parseCloudinaryUrl(process.env.CLOUDINARY_URL);
  if (fromUrl) return fromUrl;

  const cloudName = (
    process.env.CLOUDINARY_CLOUD_NAME ||
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ||
    ''
  ).trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();

  if (
    !cloudName ||
    !apiKey ||
    !apiSecret ||
    apiSecret.includes('<api_secret>') ||
    apiSecret.includes('*')
  ) {
    return null;
  }

  return { cloudName, apiKey, apiSecret };
}

export function getPublicCloudName(): string {
  const fromServer = getServerCloudinaryConfig();
  if (fromServer?.cloudName) return fromServer.cloudName;

  const fromEnv = (
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ||
    process.env.CLOUDINARY_CLOUD_NAME ||
    ''
  ).trim();
  if (fromEnv && !fromEnv.includes('<')) return fromEnv;

  return DEFAULT_PUBLIC_CLOUD_NAME;
}

export function isCloudinaryServerConfigured(): boolean {
  return getServerCloudinaryConfig() !== null;
}

export async function uploadImageBufferToCloudinary(
  buffer: Buffer,
  filename: string
): Promise<{
  public_id: string;
  secure_url: string;
  width: number;
  height: number;
}> {
  const cfg = getServerCloudinaryConfig();
  if (!cfg) {
    throw new Error(
      'Cloudinary server upload credentials (CLOUDINARY_URL) are not configured.'
    );
  }

  cloudinary.config({
    cloud_name: cfg.cloudName,
    api_key: cfg.apiKey,
    api_secret: cfg.apiSecret,
    secure: true,
  });

  const baseName = filename
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .slice(0, 40) || 'listing-photo';

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'sethouse/listings',
        public_id: `${baseName}-${Date.now().toString(36)}`,
        resource_type: 'image',
        overwrite: false,
      },
      (error, result) => {
        if (error || !result) {
          reject(
            new Error(error?.message || 'Cloudinary image upload failed.')
          );
          return;
        }
        resolve({
          public_id: result.public_id,
          secure_url: result.secure_url,
          width: result.width,
          height: result.height,
        });
      }
    );

    stream.end(buffer);
  });
}
