import crypto from "crypto";
import { cookies } from "next/headers";

export const STUDENT_COOKIE = "mn_student";
export const ADMIN_COOKIE = "mn_admin";
export const STUDENT_DAYS = 180;
export const ADMIN_DAYS = 7;

function secret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET is missing or shorter than 32 characters");
  return s;
}

function sign(value: string): string {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}

export function makeToken(subject: string, days: number): string {
  const value = `${subject}.${Date.now() + days * 86_400_000}`;
  return `${value}.${sign(value)}`;
}

export function readToken(token: string | undefined): string | null {
  if (!token) return null;
  const i = token.lastIndexOf(".");
  if (i < 0) return null;
  const value = token.slice(0, i);
  const sig = Buffer.from(token.slice(i + 1));
  const expected = Buffer.from(sign(value));
  if (sig.length !== expected.length || !crypto.timingSafeEqual(sig, expected)) return null;
  const j = value.lastIndexOf(".");
  const exp = Number(value.slice(j + 1));
  if (!exp || Date.now() > exp) return null;
  return value.slice(0, j);
}

export function cookieOptions(days: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: days * 86_400,
  };
}

export async function currentStudentId(): Promise<string | null> {
  return readToken((await cookies()).get(STUDENT_COOKIE)?.value);
}

export async function isAdmin(): Promise<boolean> {
  return readToken((await cookies()).get(ADMIN_COOKIE)?.value) === "admin";
}

/** Secret realtime channel id for a student's live board (derived, no DB column needed). */
export function boardChannelToken(studentId: string): string {
  return crypto.createHmac("sha256", secret()).update("board:" + studentId).digest("hex").slice(0, 32);
}
