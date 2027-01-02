import { NextRequest, NextResponse } from 'next/server';
import { getProviderProfile, upsertProviderProfile } from '@/lib/store';
import { getResolvedServerActor } from '@/lib/server-auth';
import { CURRENT_USER } from '@/lib/current-user';
import { MongoUnavailableError } from '@/lib/mongodb';
import { ListingMediaItem } from '@/lib/rules';

export async function GET() {
  try {
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
      return NextResponse.json(
        { detail: 'Please sign in to access your profile.' },
        { status: 401 }
      );
    }

    const user = actor.user || CURRENT_USER;
    const profile = await getProviderProfile(user.id, {
      slug: user.slug,
      fullName: user.name,
      studioName: user.studioName,
      city: user.city,
    });

    return NextResponse.json({ profile });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load provider profile.';
    return NextResponse.json(
      { detail: message },
      { status: err instanceof MongoUnavailableError ? 503 : 500 }
    );
  }
}

export async function PUT(req: NextRequest) {
  try {
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
      return NextResponse.json(
        { detail: 'Please sign in to update your verification profile.' },
        { status: 401 }
      );
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { detail: 'Invalid request body.' },
        { status: 400 }
      );
    }

    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json(
        { detail: 'Invalid profile payload.' },
        { status: 400 }
      );
    }

    const user = actor.user || CURRENT_USER;
    const profile = await upsertProviderProfile(user.id, {
      full_name:
        typeof body.full_name === 'string' ? body.full_name : user.name,
      studio_name:
        typeof body.studio_name === 'string' ? body.studio_name : '',
      city: typeof body.city === 'string' ? body.city : '',
      pickup_address:
        typeof body.pickup_address === 'string' ? body.pickup_address : '',
      about_bio: typeof body.about_bio === 'string' ? body.about_bio : '',
      gst_number:
        typeof body.gst_number === 'string' ? body.gst_number : null,
      verification_photos: Array.isArray(body.verification_photos)
        ? (body.verification_photos as ListingMediaItem[])
        : [],
      verification_video:
        body.verification_video &&
        typeof body.verification_video === 'object' &&
        !Array.isArray(body.verification_video)
          ? (body.verification_video as ListingMediaItem)
          : null,
    });

    return NextResponse.json({ profile });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to save profile.';
    return NextResponse.json(
      { detail: message },
      { status: err instanceof MongoUnavailableError ? 503 : 400 }
    );
  }
}
