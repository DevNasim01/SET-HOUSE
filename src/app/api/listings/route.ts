import { NextRequest, NextResponse } from 'next/server';
import { listListings, createListing } from '@/lib/store';
import { DEMO_USER } from '@/lib/demo-data';
import { validateListingInput, ListingFilterParams } from '@/lib/rules';

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const includeInactive = sp.get('all') === 'true' || sp.get('mine') === 'true';
  const ownerId =
    sp.get('mine') === 'true'
      ? DEMO_USER.id
      : sp.get('owner_id') || undefined;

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

  const results = await listListings(filters, includeInactive, ownerId);
  const limit = Number(sp.get('limit')) || 50;

  return NextResponse.json({
    total: results.length,
    city: filters.city || null,
    results: results.slice(0, limit),
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const check = validateListingInput(body);
    if (!check.valid) {
      return NextResponse.json({ detail: check.error }, { status: 400 });
    }
    const created = await createListing(body);
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to create listing.';
    return NextResponse.json({ detail: message }, { status: 400 });
  }
}
