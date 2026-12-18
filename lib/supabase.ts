import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Server-only client with full access. Never import this into a "use client" file.
let client: SupabaseClient | null = null;

export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

export const BUCKET = "materials";

export async function ensureBucket() {
  const s = db();
  const { data } = await s.storage.getBucket(BUCKET);
  if (!data) {
    const { error } = await s.storage.createBucket(BUCKET, { public: false });
    if (error && !/exist/i.test(error.message)) throw new Error(error.message);
  }
}
