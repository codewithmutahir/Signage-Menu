import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !publishableKey) return NextResponse.next({ request });

  const { pathname } = request.nextUrl;
  // The player is anonymous. Refreshing a user session here would add a network hop to every TV poll.
  // /api/v1/player is the same route as /api/player (rewritten in next.config.ts), so both prefixes are skipped.
  if (pathname.startsWith("/player") || pathname.startsWith("/api/player") || pathname.startsWith("/api/v1/player")) {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });
  const supabase = createServerClient(supabaseUrl, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // Keep this call immediately after creating the client so refreshed tokens are written.
  await supabase.auth.getClaims();
  return supabaseResponse;
}
