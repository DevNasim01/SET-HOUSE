import { NextRequest, NextResponse } from 'next/server';
import { interpretSearchQuery } from '@/lib/taxonomy';

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q') || '';
  const result = interpretSearchQuery(q);
  return NextResponse.json(result);
}
