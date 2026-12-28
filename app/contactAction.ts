"use server";

import { notifyTeacher } from "@/lib/notify";

export type ContactState = { ok?: boolean; error?: string } | undefined;

// The message goes straight to the teacher's notifications; nothing is stored.
export async function sendContact(_prev: ContactState, form: FormData): Promise<ContactState> {
  if (String(form.get("website") ?? "")) return { ok: true }; // bots fill the hidden field
  const name = String(form.get("name") ?? "").trim().slice(0, 80);
  const reach = String(form.get("reach") ?? "").trim().slice(0, 120);
  const level = String(form.get("level") ?? "").trim().slice(0, 80);
  const msg = String(form.get("message") ?? "").trim().slice(0, 1500);
  if (!name || !reach) return { error: "Γράψε όνομα και τηλέφωνο ή email για να σου απαντήσω." };
  if (form.get("agree") !== "on") return { error: "Χρειάζεται να συμφωνήσεις για να σου απαντήσω." };
  const r = await notifyTeacher(`📩 Νέο μήνυμα από το site\nΌνομα: ${name}\nΕπικοινωνία: ${reach}\nΤάξη / μάθημα: ${level || "—"}\n\n${msg || "(χωρίς μήνυμα)"}`);
  if (!r.sent.length) return { error: "Δεν στάλθηκε. Δοκίμασε ξανά σε λίγο ή γράψε στο konstzan@gmail.com." };
  return { ok: true };
}
