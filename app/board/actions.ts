"use server";

import crypto from "crypto";
import { BUCKET, db, ensureBucket } from "@/lib/supabase";
import { currentStudentId, isAdmin } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { safeName } from "@/lib/labels";
import { signedImage, strokesOf } from "@/lib/board";
import type { BoardPage, Role, Stroke } from "@/lib/boardTypes";

/** Teacher (admin) can use every board; a student only their own. */
async function roleFor(studentId: string): Promise<Role> {
  if (await isAdmin()) return "teacher";
  const sid = await currentStudentId();
  if (sid && sid === studentId && (await isActiveStudent(sid))) return "student";
  throw new Error("Unauthorized");
}

async function pageOf(studentId: string, pageId: string) {
  const { data } = await db().from("board_pages").select("id, image_path").eq("id", pageId).eq("student_id", studentId).maybeSingle();
  if (!data) throw new Error("Η σελίδα δεν βρέθηκε.");
  return data as { id: string; image_path: string | null };
}

export async function boardUploadUrl(studentId: string, filename: string): Promise<{ path: string; token: string }> {
  await roleFor(studentId);
  await ensureBucket();
  const path = `boards/${studentId}/${crypto.randomUUID()}-${safeName(filename)}`;
  const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Upload URL failed");
  return { path: data.path, token: data.token };
}

export async function addPage(studentId: string, imagePath: string | null, title: string | null): Promise<BoardPage> {
  await roleFor(studentId);
  if (imagePath && !imagePath.startsWith(`boards/${studentId}/`)) throw new Error("Μη έγκυρο αρχείο.");
  const { data, error } = await db()
    .from("board_pages")
    .insert({ student_id: studentId, image_path: imagePath, title: title?.slice(0, 80) || null })
    .select("id, title, image_path, created_at")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id, title: data.title, imageUrl: await signedImage(data.image_path), createdAt: data.created_at };
}

export async function loadPage(studentId: string, pageId: string): Promise<Stroke[]> {
  await roleFor(studentId);
  await pageOf(studentId, pageId);
  return strokesOf(pageId);
}

export async function addStroke(studentId: string, pageId: string, stroke: Omit<Stroke, "author">): Promise<{ error?: string }> {
  const role = await roleFor(studentId);
  await pageOf(studentId, pageId);
  const ok =
    /^[0-9a-f-]{36}$/i.test(stroke.id) &&
    /^#[0-9a-f]{6}$/i.test(stroke.color) &&
    stroke.width > 0 &&
    stroke.width < 0.05 &&
    Array.isArray(stroke.points) &&
    stroke.points.length > 0 &&
    stroke.points.length <= 6000;
  if (!ok) return { error: "Μη έγκυρη γραμμή." };
  const points = stroke.points.map(([x, y, p]) => [Math.round(x * 1e4) / 1e4, Math.round(y * 1e4) / 1e4, Math.round(p * 100) / 100]);
  const { error } = await db()
    .from("board_strokes")
    .insert({ id: stroke.id, page_id: pageId, author: role, color: stroke.color, width: stroke.width, points });
  return error ? { error: error.message } : {};
}

export async function undoStroke(studentId: string, pageId: string, strokeId: string) {
  const role = await roleFor(studentId);
  await pageOf(studentId, pageId);
  await db().from("board_strokes").delete().eq("id", strokeId).eq("page_id", pageId).eq("author", role);
}

export async function clearPage(studentId: string, pageId: string) {
  if ((await roleFor(studentId)) !== "teacher") throw new Error("Unauthorized");
  await pageOf(studentId, pageId);
  await db().from("board_strokes").delete().eq("page_id", pageId);
}

export async function deletePage(studentId: string, pageId: string) {
  if ((await roleFor(studentId)) !== "teacher") throw new Error("Unauthorized");
  const page = await pageOf(studentId, pageId);
  if (page.image_path) await db().storage.from(BUCKET).remove([page.image_path]);
  await db().from("board_pages").delete().eq("id", pageId);
}
