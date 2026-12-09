import { type NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

const REASONS = new Set(['inactive', 'noProfile']);

/** Ends the session (used when the account is deactivated or has no profile) and shows why. */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const reason = request.nextUrl.searchParams.get('reason');
  const url = new URL('/login', request.url);
  if (reason && REASONS.has(reason)) url.searchParams.set('error', reason);
  return NextResponse.redirect(url);
}
