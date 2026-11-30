import { NextRequest, NextResponse } from 'next/server';
import { listBookings, createBooking } from '@/lib/store';

export async function GET() {
  const results = await listBookings();
  return NextResponse.json({ results });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body.listing_id || !body.start_date) {
      return NextResponse.json(
        { detail: 'Please select a listing and shoot dates.' },
        { status: 400 }
      );
    }
    const created = await createBooking({
      listing_id: String(body.listing_id),
      start_date: String(body.start_date),
      end_date: String(body.end_date || body.start_date),
      brief: String(body.brief || ''),
      customer_name: body.customer_name,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to create booking.';
    return NextResponse.json({ detail: message }, { status: 400 });
  }
}
