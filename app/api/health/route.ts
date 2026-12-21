import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Shows only WHETHER each setting is present (never the values).
export async function GET() {
  const has = (k: string) => !!process.env[k] && process.env[k]!.trim().length > 0;
  return NextResponse.json({
    NEXT_PUBLIC_SUPABASE_URL: has("NEXT_PUBLIC_SUPABASE_URL"),
    NEXT_PUBLIC_SUPABASE_ANON_KEY: has("NEXT_PUBLIC_SUPABASE_ANON_KEY"),
    SUPABASE_SERVICE_ROLE_KEY: has("SUPABASE_SERVICE_ROLE_KEY"),
    ADMIN_PASSWORD_set: has("ADMIN_PASSWORD"),
    ADMIN_PASSWORD_12plus: (process.env.ADMIN_PASSWORD ?? "").length >= 12,
    SESSION_SECRET_32plus: (process.env.SESSION_SECRET ?? "").length >= 32,
    TELEGRAM_BOT_TOKEN: has("TELEGRAM_BOT_TOKEN"),
    TELEGRAM_CHAT_ID: has("TELEGRAM_CHAT_ID"),
    NTFY_TOPIC: has("NTFY_TOPIC"),
    vercelEnv: process.env.VERCEL_ENV ?? null,
  });
}
