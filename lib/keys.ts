import crypto from "crypto";
import { db } from "./supabase";

// No 0/O, 1/I — easy to read and type. 32 symbols → no modulo bias.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newKey(): string {
  const bytes = crypto.randomBytes(12);
  let s = "";
  for (let i = 0; i < 12; i++) s += ALPHABET[bytes[i] % 32];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

export function normalizeKey(key: string): string {
  return key.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function hashKey(key: string): string {
  return crypto.createHash("sha256").update(normalizeKey(key)).digest("hex");
}

export async function findActiveStudentByKey(key: string): Promise<string | null> {
  if (normalizeKey(key).length < 12) return null;
  const { data } = await db()
    .from("students")
    .select("id, active")
    .eq("access_key_hash", hashKey(key))
    .maybeSingle();
  if (!data || !data.active) return null;
  await db().from("students").update({ last_seen_at: new Date().toISOString() }).eq("id", data.id);
  return data.id as string;
}
