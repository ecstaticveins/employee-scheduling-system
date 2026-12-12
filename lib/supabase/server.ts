import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import type { Database } from "@/types/database.types";

/**
 * Creates a Supabase client for Server Components, Server Actions, and Route Handlers.
 * Must be created per request so cookie updates never leak across requests.
 */
export async function createClient() {
  const cookieStore = await cookies();
  // Defer past runtime prefetching before createServerClient() reads Date.now().
  await io();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // setAll is called from a Server Component where cookie mutation is disallowed.
            // Session refresh is handled in proxy.ts / lib/supabase/middleware.ts.
          }
        },
      },
    }
  );
}
