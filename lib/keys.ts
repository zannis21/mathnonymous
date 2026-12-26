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

// Permanent keys: derived from the student id + a secret, so the same key/QR can be shown again any time.
// "gen" only changes when the teacher deliberately replaces a lost key.
const MAX_GEN = 50;

function keySecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET is missing or shorter than 32 characters");
  return s;
}

export function permanentKey(studentId: string, gen = 0): string {
  const bytes = crypto.createHmac("sha256", keySecret()).update(`student-key:${studentId}:${gen}`).digest();
  let s = "";
  for (let i = 0; i < 12; i++) s += ALPHABET[bytes[i] % 32];
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}`;
}

/** Which generation the stored hash belongs to, or null for an old random key. */
export function keyGeneration(studentId: string, storedHash: string): number | null {
  for (let g = 0; g < MAX_GEN; g++) if (hashKey(permanentKey(studentId, g)) === storedHash) return g;
  return null;
}

export function nextGeneration(current: number | null): number {
  return current === null ? 0 : (current + 1) % MAX_GEN;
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
