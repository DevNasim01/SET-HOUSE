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
import { getResolvedServerActor } from '@/lib/server-auth';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const actor = await getResolvedServerActor();
    const found = await getListingById(id, actor.user?.id);
    if (!found) {
      return NextResponse.json({ detail: 'Listing not found.' }, { status: 404 });
    }
    return NextResponse.json({
      listing: found.listing,
      shortlisted: found.shortlisted,
      bookings: found.bookings,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load listing.';
    return NextResponse.json({ detail: message }, { status: 500 });
  }
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled) {
      if (!actor.authenticated || !actor.user) {
        return NextResponse.json(
          { detail: 'Please sign in to edit this listing.' },
          { status: 401 }
        );
      }
      const existing = await getListingById(id);
      if (!existing) {
        return NextResponse.json(
          { detail: 'Listing not found.' },
          { status: 404 }
        );
      }
      if (existing.listing.owner_id !== actor.user.id) {
        return NextResponse.json(
          { detail: 'Only the listing owner can edit this listing.' },
          { status: 403 }
        );
      }
    }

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
  try {
    const { id } = await context.params;
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled) {
      if (!actor.authenticated || !actor.user) {
        return NextResponse.json(
          { detail: 'Please sign in to delete this listing.' },
          { status: 401 }
        );
      }
      const existing = await getListingById(id);
      if (!existing) {
        return NextResponse.json(
          { detail: 'Listing not found.' },
          { status: 404 }
        );
      }
      if (existing.listing.owner_id !== actor.user.id) {
        return NextResponse.json(
          { detail: 'Only the listing owner can delete this listing.' },
          { status: 403 }
        );
      }
    }

    const result = await deleteListing(id);
    if (!result.deleted) {
      return NextResponse.json({ detail: 'Listing not found.' }, { status: 404 });
    }
    return NextResponse.json({
      deleted: true,
      id,
      deletedBookingsCount: result.deletedBookingsCount,
      cloudinaryDeleted: result.cloudinaryDeleted,
      cloudinaryFailed: result.cloudinaryFailed,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to delete listing.';
    return NextResponse.json({ detail: message }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const actor = await getResolvedServerActor();
    const body = await req.json();

    if (body.type === 'toggle_shortlist') {
      if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
        return NextResponse.json(
          { detail: 'Please sign in to save listings to your shortlist.' },
          { status: 401 }
        );
      }
      const shortlisted = await toggleShortlistItem(id, actor.user?.id);
      return NextResponse.json({ shortlisted });
    }

    if (actor.clerkEnabled) {
      if (!actor.authenticated || !actor.user) {
        return NextResponse.json(
          { detail: 'Please sign in to update listing availability.' },
          { status: 401 }
        );
      }
      const existing = await getListingById(id, actor.user.id);
      if (!existing) {
        return NextResponse.json(
          { detail: 'Listing not found.' },
          { status: 404 }
        );
      }
      if (existing.listing.owner_id !== actor.user.id) {
        return NextResponse.json(
          { detail: 'Only the listing owner can manage availability.' },
          { status: 403 }
        );
      }
    }

    if (body.type === 'toggle_availability') {
      if (
        typeof body.date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ) {
        return NextResponse.json(
          { detail: 'Please provide a valid YYYY-MM-DD date.' },
          { status: 400 }
        );
      }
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

    return NextResponse.json({ detail: 'Invalid action.' }, { status: 400 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Operation failed.';
    return NextResponse.json({ detail: message }, { status: 400 });
  }
}
