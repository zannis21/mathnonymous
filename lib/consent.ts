import { redirect } from "next/navigation";
import { db } from "./supabase";

// Bump when the privacy text changes in meaning: everyone is then asked to accept again.
export const POLICY_VERSION = "v1-2026-12";

export type ConsentState = { ok: boolean; needsParent: boolean; hasStudent: boolean; hasParent: boolean };

export async function consentState(studentId: string): Promise<ConsentState> {
  const s = db();
  const [{ data: st }, { data: rows, error }] = await Promise.all([
    s.from("students").select("needs_parent_consent").eq("id", studentId).maybeSingle(),
    s.from("consents").select("kind").eq("student_id", studentId).eq("policy_version", POLICY_VERSION),
  ]);
  // Migration 007 not run yet → don't lock anyone out.
  if (error || !st || st.needs_parent_consent === undefined) return { ok: true, needsParent: false, hasStudent: true, hasParent: true };
  const kinds = new Set((rows ?? []).map((r: { kind: string }) => r.kind));
  const hasParent = kinds.has("parent") || kinds.has("paper");
  const hasStudent = kinds.has("student");
  const ok = st.needs_parent_consent ? hasParent : hasParent || hasStudent;
  return { ok, needsParent: !!st.needs_parent_consent, hasStudent, hasParent };
}

/** Use at the top of every student page. */
export async function requireConsent(studentId: string) {
  if (!(await consentState(studentId)).ok) redirect("/me/consent");
}
