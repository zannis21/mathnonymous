import { createClient } from "@supabase/supabase-js";

// Browser client with the public (anon/publishable) key.
// It can do nothing with the database (RLS blocks it); it is used only for
// signed uploads to Storage and for live Realtime broadcast channels.
export const supabaseBrowser = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://missing.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "missing",
  { auth: { persistSession: false } }
);
