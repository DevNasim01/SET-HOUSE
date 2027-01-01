import { NextRequest, NextResponse } from 'next/server';
import {
  getListingById,
  updateListing,
  deleteListing,
  toggleBlockedDate,
  updateListingAvailabilityWindow,
  toggleShortlistItem,
} from '@/lib/store';
import { validateListingInput, AvailabilityMode } from '@/lib/rules';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const found = await getListingById(id);
  if (!found) {
    return NextResponse.json({ detail: 'Listing not found.' }, { status: 404 });
  }
  return NextResponse.json({
    listing: found.listing,
    shortlisted: found.shortlisted,
    bookings: found.bookings,
  });
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();
    const check = validateListingInput(body);
    if (!check.valid) {
      return NextResponse.json({ detail: check.error }, { status: 400 });
    }
    const updated = await updateListing(id, body);
    if (!updated) {
      return NextResponse.json(
        { detail: 'Listing not found.' },
        { status: 404 }
      );
    }
    return NextResponse.json(updated);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to update listing.';
    return NextResponse.json({ detail: message }, { status: 400 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const removed = await deleteListing(id);
  if (!removed) {
    return NextResponse.json({ detail: 'Listing not found.' }, { status: 404 });
  }
  return NextResponse.json({ deleted: true, id });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

    if (body.type === 'toggle_availability') {
      const res = await toggleBlockedDate(id, body.date, Boolean(body.blocked));
      if (!res) {
        return NextResponse.json(
          { detail: 'Listing not found.' },
          { status: 404 }
        );
      }
      return NextResponse.json(res);
    }

    if (body.type === 'update_availability_window') {
      const mode: AvailabilityMode =
        body.availability_mode === 'until_date' ? 'until_date' : 'always';
      const until: string | null =
        mode === 'until_date' && body.available_until
          ? String(body.available_until)
          : null;
      if (mode === 'until_date' && !until) {
        return NextResponse.json(
          { detail: 'Please select an Available Till date.' },
          { status: 400 }
        );
      }
      const updated = await updateListingAvailabilityWindow(id, mode, until);
      if (!updated) {
        return NextResponse.json(
          { detail: 'Listing not found.' },
          { status: 404 }
        );
      }
      return NextResponse.json({ listing: updated });
    }

    if (body.type === 'toggle_shortlist') {
      const shortlisted = await toggleShortlistItem(id);
      return NextResponse.json({ shortlisted });
    }

    return NextResponse.json({ detail: 'Invalid action.' }, { status: 400 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Operation failed.';
    return NextResponse.json({ detail: message }, { status: 400 });
  }
}
