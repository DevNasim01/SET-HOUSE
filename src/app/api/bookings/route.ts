import { NextRequest, NextResponse } from 'next/server';
import { listBookings, createBooking } from '@/lib/store';
import { getResolvedServerActor } from '@/lib/server-auth';
import { MongoUnavailableError } from '@/lib/mongodb';
import { PaymentChannel } from '@/lib/rules';

export async function GET() {
  try {
    const actor = await getResolvedServerActor();
    if (actor.clerkEnabled && (!actor.authenticated || !actor.user)) {
      return NextResponse.json({ results: [] });
    }

    const all = await listBookings();
    const results =
      actor.clerkEnabled && actor.user
        ? all.filter(
            (b) =>
              b.buyer_id === actor.user!.id || b.owner_id === actor.user!.id
          )
        : all;

    return NextResponse.json({ results });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to load bookings.';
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
        { detail: 'Please sign in to place a booking or purchase order.' },
        { status: 401 }
      );
    }

    const body = await req.json();
    if (!body || typeof body.listing_id !== 'string' || !body.listing_id.trim()) {
      return NextResponse.json(
        { detail: 'Please select a valid listing.' },
        { status: 400 }
      );
    }

    const payment_channel: PaymentChannel =
      body.payment_channel === 'card' || body.payment_channel === 'netbanking'
        ? body.payment_channel
        : 'upi';

    const created = await createBooking({
      listing_id: body.listing_id.trim(),
      start_date:
        typeof body.start_date === 'string' ? body.start_date : undefined,
      end_date:
        typeof body.end_date === 'string'
          ? body.end_date
          : typeof body.start_date === 'string'
            ? body.start_date
            : undefined,
      brief: typeof body.brief === 'string' ? body.brief : '',
      buyer_id: actor.user?.id,
      customer_name:
        typeof body.customer_name === 'string'
          ? body.customer_name
          : actor.user
            ? `${actor.user.name} (${actor.user.studioName})`
            : undefined,
      buyer_gstin:
        typeof body.buyer_gstin === 'string' ? body.buyer_gstin : null,
      payment_channel,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to create booking.';
    return NextResponse.json(
      { detail: message },
      { status: err instanceof MongoUnavailableError ? 503 : 400 }
    );
  }
}
