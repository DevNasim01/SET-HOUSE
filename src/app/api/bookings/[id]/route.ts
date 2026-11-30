import { NextRequest, NextResponse } from 'next/server';
import {
  getBookingById,
  performBookingAction,
  updateBookingChecklist,
  addBookingReview,
} from '@/lib/store';
import { BookingActionType } from '@/lib/rules';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const booking = await getBookingById(id);
  if (!booking) {
    return NextResponse.json({ detail: 'Booking not found.' }, { status: 404 });
  }
  return NextResponse.json(booking);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await req.json();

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
      body.action as BookingActionType,
      {
        quoteRupees: body.quote_rupees,
        note: body.note,
        actorRole: body.actor_role || 'provider',
      }
    );
    return NextResponse.json({
      ...result.booking,
      listing: result.listing,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to update booking.';
    return NextResponse.json({ detail: message }, { status: 400 });
  }
}
