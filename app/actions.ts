"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { findActiveStudentByKey } from "@/lib/keys";
import { STUDENT_COOKIE, STUDENT_DAYS, cookieOptions, makeToken } from "@/lib/session";
import type { ActionState } from "@/lib/labels";

export async function loginWithKey(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = await findActiveStudentByKey(String(form.get("key") ?? ""));
  if (!id) return { error: "Λάθος ή ανενεργό κλειδί. Έλεγξε ότι το έγραψες σωστά." };
  (await cookies()).set(STUDENT_COOKIE, makeToken(id, STUDENT_DAYS), cookieOptions(STUDENT_DAYS));
  redirect("/me");
}

export async function logout() {
  (await cookies()).delete(STUDENT_COOKIE);
  redirect("/");
}
