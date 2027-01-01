import { NextRequest, NextResponse } from 'next/server';
import { getShortlistedListings, toggleShortlistItem } from '@/lib/store';

export async function GET() {
  const results = await getShortlistedListings();
  return NextResponse.json({ results });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  if (!body.listing_id) {
    return NextResponse.json(
      { detail: 'listing_id is required' },
      { status: 400 }
    );
  }
  const shortlisted = await toggleShortlistItem(String(body.listing_id));
  return NextResponse.json({ shortlisted });
}
