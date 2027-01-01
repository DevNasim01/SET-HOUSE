import { NextRequest, NextResponse } from 'next/server';
import { listBookings, createBooking } from '@/lib/store';
import { MongoUnavailableError } from '@/lib/mongodb';

export async function GET() {
  try {
    const results = await listBookings();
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
    const body = await req.json();
    if (!body || typeof body.listing_id !== 'string' || !body.listing_id.trim()) {
      return NextResponse.json(
        { detail: 'Please select a valid listing.' },
        { status: 400 }
      );
    }

    const fulfillment_mode =
      body.fulfillment_mode === 'pickup' ? 'pickup' : 'delivery';

    const created = await createBooking({
      listing_id: body.listing_id.trim(),
      start_date: typeof body.start_date === 'string' ? body.start_date : undefined,
      end_date:
        typeof body.end_date === 'string'
          ? body.end_date
          : typeof body.start_date === 'string'
            ? body.start_date
            : undefined,
      brief: typeof body.brief === 'string' ? body.brief : '',
      customer_name:
        typeof body.customer_name === 'string' ? body.customer_name : undefined,
      fulfillment_mode,
      shipping_address:
        typeof body.shipping_address === 'string' ? body.shipping_address : null,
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
