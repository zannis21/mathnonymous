"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { addDays, athensToUtc, fmtDateTime, weekdayOf } from "@/lib/time";
import { findTelegramChats, notifyTeacher } from "@/lib/notify";

async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Unauthorized");
}

export async function createSlots(input: {
  from: string;
  to: string;
  weekdays: number[];
  times: string;
  duration: number;
  location: string;
}): Promise<{ error?: string; created?: number }> {
  await requireAdmin();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.from)) return { error: "Διάλεξε ημερομηνία." };
  const to = input.to || input.from;
  if (to < input.from) return { error: "Το «έως» είναι πριν από το «από»." };

  const times = input.times
    .split(/[,\s]+/)
    .map((t) => t.trim().replace(".", ":"))
    .filter(Boolean);
  if (!times.length || times.some((t) => !/^([01]?\d|2[0-3]):[0-5]\d$/.test(t))) {
    return { error: "Γράψε ώρες σαν 17:00, 18:30" };
  }
  const duration = Math.min(240, Math.max(15, Math.round(input.duration || 60)));
  const singleDay = to === input.from;
  if (!singleDay && !input.weekdays.length) return { error: "Διάλεξε ημέρες της εβδομάδας." };

  const rows: { starts_at: string; duration_min: number; location: string | null }[] = [];
  const now = Date.now();
  for (let d = input.from, i = 0; d <= to && i < 186; d = addDays(d, 1), i++) {
    if (!singleDay && !input.weekdays.includes(weekdayOf(d))) continue;
    for (const t of times) {
      const start = athensToUtc(d, t);
      if (start.getTime() > now) rows.push({ starts_at: start.toISOString(), duration_min: duration, location: input.location.trim() || null });
    }
  }
  if (!rows.length) return { error: "Καμία μελλοντική ώρα σε αυτό το διάστημα." };

  const { data, error } = await db()
    .from("lesson_slots")
    .upsert(rows, { onConflict: "starts_at", ignoreDuplicates: true })
    .select("id");
  if (error) return { error: error.message };
  revalidatePath("/admin/schedule");
  return { created: data?.length ?? 0 };
}

export async function deleteSlot(form: FormData) {
  await requireAdmin();
  // Only free slots can be deleted; booked ones must be cancelled first.
  await db().from("lesson_slots").delete().eq("id", String(form.get("id"))).is("student_id", null);
  revalidatePath("/admin/schedule");
}

export async function adminCancelBooking(form: FormData) {
  await requireAdmin();
  await db()
    .from("lesson_slots")
    .update({ student_id: null, booked_at: null, student_note: null })
    .eq("id", String(form.get("id")));
  revalidatePath("/admin/schedule");
}

export async function testNotification(): Promise<{ msg: string }> {
  await requireAdmin();
  const { sent, failed } = await notifyTeacher(`🔔 Δοκιμαστική ειδοποίηση από το Mathnonymous (${fmtDateTime(new Date())})`);
  if (!sent.length && !failed.length) return { msg: "Δεν έχει ρυθμιστεί ακόμα κανένα κανάλι (ntfy, Telegram ή email)." };
  return { msg: [sent.length ? `Στάλθηκε: ${sent.join(", ")}` : "", failed.length ? `Απέτυχε: ${failed.join(", ")}` : ""].filter(Boolean).join(" · ") };
}

export async function telegramChatIds(): Promise<{ msg: string }> {
  await requireAdmin();
  if (!process.env.TELEGRAM_BOT_TOKEN) return { msg: "Λείπει το TELEGRAM_BOT_TOKEN στο Vercel." };
  const chats = await findTelegramChats();
  if ("error" in chats) return { msg: chats.error };
  if (!chats.length) return { msg: "Δεν βρέθηκε συνομιλία. Στείλε πρώτα ένα μήνυμα (π.χ. «γεια») στο bot σου στο Telegram και ξαναπάτα." };
  return { msg: chats.map((c) => `${c.name}: ${c.id}`).join(" · ") };
}
