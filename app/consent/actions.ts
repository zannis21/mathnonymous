"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { currentStudentId } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { POLICY_VERSION } from "@/lib/consent";
import { notifyTeacher } from "@/lib/notify";

/** Parent consent through the secret link (or on the child's phone). */
export async function parentConsent(token: string, signerName: string, confirmed: boolean): Promise<{ error?: string; ok?: boolean }> {
  const name = signerName.trim().replace(/\s+/g, " ");
  if (!confirmed) return { error: "Τσέκαρε τη δήλωση για να συνεχίσεις." };
  if (name.length < 5 || !name.includes(" ")) return { error: "Γράψε ονοματεπώνυμο (όνομα και επώνυμο)." };
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { error: "Μη έγκυρος σύνδεσμος." };
  const s = db();
  const { data: st } = await s.from("students").select("id, alias, active").eq("consent_token", token).maybeSingle();
  if (!st || !st.active) return { error: "Ο σύνδεσμος δεν είναι πια ενεργός." };
  const { error } = await s.from("consents").insert({ student_id: st.id, kind: "parent", signer_name: name.slice(0, 120), policy_version: POLICY_VERSION });
  if (error) return { error: error.message };
  await notifyTeacher(`✅ Συγκατάθεση γονέα για ${st.alias}`);
  revalidatePath("/admin");
  return { ok: true };
}

/** Students 15+ accept for themselves. */
export async function studentConsent(confirmed: boolean): Promise<{ error?: string; ok?: boolean }> {
  if (!confirmed) return { error: "Τσέκαρε τη δήλωση για να συνεχίσεις." };
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) return { error: "Η σύνδεση έληξε. Μπες ξανά." };
  const s = db();
  const { data: st } = await s.from("students").select("needs_parent_consent").eq("id", sid).single();
  if (st?.needs_parent_consent) return { error: "Για μαθητές κάτω των 15 χρειάζεται συγκατάθεση γονέα." };
  const { error } = await s.from("consents").insert({ student_id: sid, kind: "student", policy_version: POLICY_VERSION });
  if (error) return { error: error.message };
  revalidatePath("/me");
  return { ok: true };
}
