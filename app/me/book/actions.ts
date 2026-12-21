"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { currentStudentId } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { notifyTeacher } from "@/lib/notify";
import { fmtDateTime } from "@/lib/time";
import { CANCEL_HOURS, MAX_UPCOMING } from "@/lib/booking";


async function requireStudent(): Promise<{ id: string; alias: string }> {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) throw new Error("Unauthorized");
  const { data } = await db().from("students").select("alias").eq("id", sid).single();
  return { id: sid, alias: data?.alias ?? "?" };
}

export async function bookSlot(slotId: string, note: string): Promise<{ error?: string; ok?: boolean }> {
  const me = await requireStudent();
  const s = db();
  const nowIso = new Date().toISOString();

  const { count } = await s
    .from("lesson_slots")
    .select("id", { count: "exact", head: true })
    .eq("student_id", me.id)
    .gt("starts_at", nowIso);
  if ((count ?? 0) >= MAX_UPCOMING) return { error: `Μπορείς να έχεις έως ${MAX_UPCOMING} κλεισμένα μαθήματα μπροστά σου.` };

  // Atomic: succeeds only if the slot is still free and in the future.
  const { data, error } = await s
    .from("lesson_slots")
    .update({ student_id: me.id, booked_at: nowIso, student_note: note.trim().slice(0, 300) || null })
    .eq("id", slotId)
    .is("student_id", null)
    .gt("starts_at", nowIso)
    .select("starts_at, location");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Αυτή η ώρα μόλις κλείστηκε από κάποιον άλλον. Διάλεξε άλλη." };

  const slot = data[0];
  await notifyTeacher(
    `📅 Νέα κράτηση: ${me.alias}\n${fmtDateTime(slot.starts_at)}${slot.location ? ` · ${slot.location}` : ""}${note.trim() ? `\n«${note.trim()}»` : ""}`
  );
  revalidatePath("/me");
  revalidatePath("/me/book");
  return { ok: true };
}

export async function cancelMyBooking(slotId: string): Promise<{ error?: string; ok?: boolean }> {
  const me = await requireStudent();
  const s = db();
  const { data: slot } = await s.from("lesson_slots").select("starts_at, student_id").eq("id", slotId).maybeSingle();
  if (!slot || slot.student_id !== me.id) return { error: "Η κράτηση δεν βρέθηκε." };
  if (new Date(slot.starts_at).getTime() - Date.now() < CANCEL_HOURS * 3600_000) {
    return { error: `Ακύρωση γίνεται έως ${CANCEL_HOURS} ώρες πριν. Επικοινώνησε με τον καθηγητή.` };
  }
  const { error } = await s
    .from("lesson_slots")
    .update({ student_id: null, booked_at: null, student_note: null })
    .eq("id", slotId)
    .eq("student_id", me.id);
  if (error) return { error: error.message };

  await notifyTeacher(`❌ Ακύρωση: ${me.alias}\n${fmtDateTime(slot.starts_at)} (η ώρα είναι ξανά ελεύθερη)`);
  revalidatePath("/me");
  revalidatePath("/me/book");
  return { ok: true };
}
