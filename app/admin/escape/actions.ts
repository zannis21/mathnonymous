"use server";

import crypto from "crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { isAdmin } from "@/lib/session";
import { parseEscapeText } from "@/lib/escapeFormat";
import { deleteRoom, getRoom, saveRoom, type EscapeRoom } from "@/lib/escape";
import { ESCAPE_TEMPLATES } from "@/lib/escapeTemplates";

async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Unauthorized");
}

export async function createRoom(form: FormData) {
  await requireAdmin();
  const tpl = ESCAPE_TEMPLATES.find((t) => t.key === String(form.get("template") ?? ""));
  const title = String(form.get("title") ?? "").trim() || tpl?.title || "Νέο escape room";
  const source = tpl?.text ?? "";
  const { escape } = parseEscapeText(source);
  const now = new Date().toISOString();
  const room: EscapeRoom = {
    id: crypto.randomUUID(),
    title,
    course_id: String(form.get("course") ?? "") || null,
    published: false,
    time_limit: tpl?.minutes ?? 30,
    source,
    ...escape,
    created_at: now,
    updated_at: now,
  };
  await saveRoom(room);
  redirect(`/admin/escape/${room.id}`);
}

export type SaveState = { error?: string; ok?: boolean; stages?: number } | undefined;

export async function updateRoom(_prev: SaveState, form: FormData): Promise<SaveState> {
  await requireAdmin();
  const room = await getRoom(String(form.get("id")));
  if (!room) return { error: "Δεν βρέθηκε το escape room." };
  const source = String(form.get("source") ?? "");
  const { escape, errors } = parseEscapeText(source);
  const published = form.get("published") === "on";
  const courseId = String(form.get("course") ?? "") || null;
  if (errors.length) return { error: errors.join("\n") };
  if (published && !courseId) return { error: "Για να το δουν οι μαθητές, διάλεξε μάθημα." };
  const minutes = Math.max(0, Math.min(240, Math.round(Number(form.get("time_limit") ?? 0)) || 0));
  await saveRoom({
    ...room,
    title: String(form.get("title") ?? "").trim() || "Χωρίς τίτλο",
    course_id: courseId,
    published,
    time_limit: minutes,
    source,
    ...escape,
  });
  revalidatePath(`/admin/escape/${room.id}`);
  revalidatePath("/admin/escape");
  return { ok: true, stages: escape.stages.length };
}

export async function removeRoom(form: FormData) {
  await requireAdmin();
  await deleteRoom(String(form.get("id")));
  redirect("/admin/escape");
}
