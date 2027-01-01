import { NextRequest, NextResponse } from 'next/server';
import { getShortlistedListings, toggleShortlistItem } from '@/lib/store';
import { getResolvedServerActor } from '@/lib/server-auth';
import { MongoUnavailableError } from '@/lib/mongodb';

export async function GET() {
  try {
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
      return NextResponse.json({ results: [] });
    }
    const results = await getShortlistedListings(actor.user?.id);
    return NextResponse.json({ results });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load shortlist.';
    return NextResponse.json(
      { detail: message },
      { status: err instanceof MongoUnavailableError ? 503 : 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
      return NextResponse.json(
        { detail: 'Please sign in to manage your shortlist.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    if (!body?.listing_id) {
      return NextResponse.json(
        { detail: 'listing_id is required' },
        { status: 400 }
      );
    }
    const shortlisted = await toggleShortlistItem(
      String(body.listing_id),
      actor.user?.id
    );
    return NextResponse.json({ shortlisted });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to update shortlist.';
    return NextResponse.json(
      { detail: message },
      { status: err instanceof MongoUnavailableError ? 503 : 400 }
    );
  }
}
