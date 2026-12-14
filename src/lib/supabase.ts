import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * The Supabase client, or null when no project is set up. Without one, Takar runs as the
 * demo: the Google button signs in to Rina's sample data and nothing leaves the browser.
 */
export const supabase: SupabaseClient | null = url && key
  ? createClient(url, key, {
      auth: {
        // PKCE puts the sign in code in the query string (?code=), so it never collides
        // with the hash router (#/today).
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const cloudEnabled = !!supabase;
