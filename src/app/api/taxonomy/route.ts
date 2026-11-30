import { NextResponse } from 'next/server';
import {
  KINDS,
  KIND_SECTION,
  TAXONOMY_SECTIONS,
  INDIAN_CITIES,
} from '@/lib/taxonomy';

export async function GET() {
  return NextResponse.json({
    kinds: KINDS,
    kind_section: KIND_SECTION,
    sections: TAXONOMY_SECTIONS,
    cities: INDIAN_CITIES,
  });
}
