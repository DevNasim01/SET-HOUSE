import { NextRequest, NextResponse } from 'next/server';
import { listListings, createListing, getProviderProfile } from '@/lib/store';
import { getResolvedServerActor } from '@/lib/server-auth';
import {
  validateListingInput,
  ListingFilterParams,
  NewListingInput,
} from '@/lib/rules';
import { MongoUnavailableError } from '@/lib/mongodb';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const mineOnly = sp.get('mine') === 'true';
  const includeInactive = sp.get('all') === 'true' || mineOnly;

  let ownerId = sp.get('owner_id') || undefined;
  if (mineOnly) {
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled && !actor.authenticated) {
      return NextResponse.json({ total: 0, city: null, results: [] });
    }
    ownerId = actor.user?.id;
  }

  const filters: ListingFilterParams = {
    q: sp.get('q') || undefined,
    kind: sp.get('kind') || undefined,
    category: sp.get('category') || undefined,
    city: sp.get('city') || undefined,
    sort: (sp.get('sort') as ListingFilterParams['sort']) || 'relevant',
    max_price: sp.get('max_price') ? Number(sp.get('max_price')) : null,
    min_rating: sp.get('min_rating') ? Number(sp.get('min_rating')) : null,
    verified_only: sp.get('verified_only') === 'true',
    condition: sp.get('condition') || undefined,
    available_from: sp.get('available_from') || undefined,
  };

  try {
    const results = await listListings(filters, includeInactive, ownerId);
    const limit = Number(sp.get('limit')) || 50;

    return NextResponse.json({
      total: results.length,
      city: filters.city || null,
      results: results.slice(0, limit),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load listings.';
    return NextResponse.json(
      { detail: message },
      { status: err instanceof MongoUnavailableError ? 503 : 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const actor = await getResolvedServerActor();
  if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
    return NextResponse.json(
      { detail: 'Please sign in to publish a listing.' },
      { status: 401 }
    );
  }

  let body: NewListingInput;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { detail: 'Invalid listing request body.' },
      { status: 400 }
    );
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json(
      { detail: 'Invalid listing request body.' },
      { status: 400 }
    );
  }

  const check = validateListingInput(body);
  if (!check.valid) {
    return NextResponse.json({ detail: check.error }, { status: 400 });
  }

  try {
    if (actor.clerkEnabled && actor.authenticated && actor.user) {
      const profile = await getProviderProfile(actor.user.id, {
        slug: actor.user.slug,
        fullName: actor.user.name,
        studioName: actor.user.studioName,
        city: actor.user.city,
      });
      if (profile.verification_status !== 'verified') {
        return NextResponse.json(
          {
            code: 'PROVIDER_VERIFICATION_REQUIRED',
            detail:
              'Complete provider verification (upload studio/gear photos, a walkthrough video, self-pickup address, and bio) in My Account before publishing a listing.',
          },
          { status: 403 }
        );
      }
    }

    const created = await createListing({
      ...body,
      owner_id: actor.user?.id || body.owner_id,
      owner_slug: actor.user?.slug || body.owner_slug,
      owner_name: actor.user?.studioName || body.owner_name,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to create listing.';
    return NextResponse.json(
      { detail: message },
      { status: err instanceof MongoUnavailableError ? 503 : 500 }
    );
  }
}
