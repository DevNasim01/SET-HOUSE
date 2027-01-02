import { NextRequest, NextResponse } from 'next/server';
import {
  getBookingById,
  getListingById,
  performBookingAction,
  updateBookingChecklist,
  addBookingReview,
} from '@/lib/store';
import { getResolvedServerActor } from '@/lib/server-auth';
import { BookingActionType } from '@/lib/rules';
import { MongoUnavailableError } from '@/lib/mongodb';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
      return NextResponse.json(
        { detail: 'Please sign in to view order details.' },
        { status: 401 }
      );
    }

    const booking = await getBookingById(id);
    if (!booking) {
      return NextResponse.json({ detail: 'Booking not found.' }, { status: 404 });
    }

    if (actor.clerkEnabled && actor.user) {
      const isParticipant =
        booking.buyer_id === actor.user.id ||
        booking.owner_id === actor.user.id;
      if (!isParticipant && (booking.buyer_id || booking.owner_id)) {
        return NextResponse.json(
          { detail: 'You do not have permission to view this order.' },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(booking);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load order.';
    return NextResponse.json(
      { detail: message },
      { status: err instanceof MongoUnavailableError ? 503 : 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
      return NextResponse.json(
        { detail: 'Please sign in to update this order.' },
        { status: 401 }
      );
    }

    const existing = await getBookingById(id);
    if (!existing) {
      return NextResponse.json({ detail: 'Booking not found.' }, { status: 404 });
    }

    const body = await req.json();

    if (actor.clerkEnabled && actor.user) {
      const listingOwnerId =
        existing.owner_id ||
        (await getListingById(existing.listing_id))?.listing.owner_id;
      const isOwner = listingOwnerId === actor.user.id;
      const isBuyer = !existing.buyer_id || existing.buyer_id === actor.user.id;

      if (body.type === 'checklist' || body.type === 'review') {
        if (!isOwner && !isBuyer) {
          return NextResponse.json(
            { detail: 'You are not authorized to update this order.' },
            { status: 403 }
          );
        }
      } else {
        const actorRole =
          body.actor_role === 'customer' ? 'customer' : 'provider';
        if (actorRole === 'provider' && !isOwner) {
          return NextResponse.json(
            { detail: 'Only the listing provider can perform this action.' },
            { status: 403 }
          );
        }
        if (actorRole === 'customer' && !isBuyer) {
          return NextResponse.json(
            { detail: 'Only the buyer or hirer can perform this action.' },
            { status: 403 }
          );
        }
      }
    }

    if (body.type === 'checklist') {
      const updated = await updateBookingChecklist(
        id,
        String(body.item),
        Boolean(body.done)
      );
      return NextResponse.json(updated);
    }

    if (body.type === 'review') {
      const updated = await addBookingReview(
        id,
        Number(body.rating),
        String(body.comment || '')
      );
      return NextResponse.json(updated);
    }

    const result = await performBookingAction(
      id,
      String(body.action) as BookingActionType,
      {
        quoteRupees:
          body.quote_rupees !== undefined && body.quote_rupees !== null
            ? Number(body.quote_rupees)
            : undefined,
        note: typeof body.note === 'string' ? body.note : undefined,
        dispatchNote:
          typeof body.dispatch_note === 'string'
            ? body.dispatch_note
            : undefined,
        providerGstin:
          typeof body.provider_gstin === 'string'
            ? body.provider_gstin
            : undefined,
        actorRole: body.actor_role === 'customer' ? 'customer' : 'provider',
      }
    );
    return NextResponse.json({
      ...result.booking,
      listing: result.listing,
      listingAutoRemoved: result.listingAutoRemoved,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to update booking.';
    return NextResponse.json(
      { detail: message },
      { status: err instanceof MongoUnavailableError ? 503 : 400 }
    );
  }
}
