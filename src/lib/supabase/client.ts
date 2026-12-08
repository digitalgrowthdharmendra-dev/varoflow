import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

// Singleton instance — one client shared across the whole browser session.
// Creating multiple clients causes auth-lock contention ("Lock was released
// because another request stole it") and intermittent fetch failures.
let browserClient: SupabaseClient | undefined

// Used only while Next.js prerenders client components on the server at
// build time. No request is ever made with it; it just stops
// createBrowserClient from throwing when the build machine has no
// Supabase env vars (for example a Vercel preview without them).
const BUILD_PLACEHOLDER_URL = 'https://placeholder.supabase.co'
const BUILD_PLACEHOLDER_KEY = 'build-placeholder-anon-key'

export function createClient() {
  if (browserClient) return browserClient

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    if (typeof window === 'undefined') {
      // Server prerender without env: don't cache, don't throw.
      return createBrowserClient(BUILD_PLACEHOLDER_URL, BUILD_PLACEHOLDER_KEY)
    }
    throw new Error(
      'Supabase is not configured: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set for this environment before the build runs.'
    )
  }

  // A key copied from a masked view (e.g. "eyJhbGci•••") can't go in an
  // HTTP header; fail with a message that says which value to fix instead
  // of the browser's "non ISO-8859-1 code point" fetch error.
  if (/[^\x20-\x7e]/.test(anonKey)) {
    throw new Error(
      'NEXT_PUBLIC_SUPABASE_ANON_KEY contains characters that are not part of a real key (often "•••" from a masked copy). Paste the key again from Supabase > Settings > API Keys and rebuild.'
    )
  }

  browserClient = createBrowserClient(url, anonKey)
  return browserClient
}
