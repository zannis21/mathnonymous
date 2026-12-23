import { NextResponse } from "next/server";
import { db } from "@/lib/supabase";

export const dynamic = "force-dynamic";

// Shows only WHETHER each setting / table / column exists (never any values or data).
const CHECKS: { name: string; table: string; column?: string }[] = [
  { name: "001 schema", table: "students" },
  { name: "002 materials.course_id", table: "materials", column: "course_id" },
  { name: "003 assignments", table: "submissions" },
  { name: "004 lesson booking", table: "lesson_slots" },
  { name: "005 quizzes", table: "quiz_attempts" },
  { name: "006 board", table: "board_strokes" },
  { name: "006 students.board_token", table: "students", column: "board_token" },
  { name: "007 consent", table: "consents" },
  { name: "007 students.consent_token", table: "students", column: "consent_token" },
];

export async function GET() {
  const has = (k: string) => !!process.env[k] && process.env[k]!.trim().length > 0;
  const migrations: Record<string, boolean> = {};
  let quizCount: number | null = null;
  try {
    const s = db();
    for (const c of CHECKS) {
      const { error } = await s.from(c.table).select(c.column ?? "*", { count: "exact", head: true });
      migrations[c.name] = !error;
    }
    const { count } = await s.from("quizzes").select("id", { count: "exact", head: true });
    quizCount = count ?? null;
  } catch {
    /* ignore */
  }
  return NextResponse.json({
    NEXT_PUBLIC_SUPABASE_URL: has("NEXT_PUBLIC_SUPABASE_URL"),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: has("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    SUPABASE_SERVICE_ROLE_KEY: has("SUPABASE_SERVICE_ROLE_KEY"),
    ADMIN_PASSWORD_set: has("ADMIN_PASSWORD"),
    ADMIN_PASSWORD_12plus: (process.env.ADMIN_PASSWORD ?? "").length >= 12,
    SESSION_SECRET_32plus: (process.env.SESSION_SECRET ?? "").length >= 32,
    TELEGRAM_BOT_TOKEN: has("TELEGRAM_BOT_TOKEN"),
    TELEGRAM_CHAT_ID: has("TELEGRAM_CHAT_ID"),
    migrations,
    quizzes_loaded: quizCount,
    vercelEnv: process.env.VERCEL_ENV ?? null,
  });
}
