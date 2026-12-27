"use server";

import crypto from "crypto";
import QRCode from "qrcode";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { BUCKET, db, ensureBucket } from "@/lib/supabase";
import { hashKey, permanentKey, keyGeneration, nextGeneration } from "@/lib/keys";
import { ADMIN_COOKIE, ADMIN_DAYS, cookieOptions, isAdmin, makeToken } from "@/lib/session";
import type { ActionState } from "@/lib/labels";
import { POLICY_VERSION } from "@/lib/consent";
import { deleteStudentProgress } from "@/lib/escape";

async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Unauthorized");
}

// ---------- Admin login ----------
export async function adminLogin(_prev: ActionState, form: FormData): Promise<ActionState> {
  const real = process.env.ADMIN_PASSWORD ?? "";
  if (real.length < 12) return { error: "Το ADMIN_PASSWORD δεν έχει οριστεί στο Vercel (τουλάχιστον 12 χαρακτήρες)." };
  const given = crypto.createHash("sha256").update(String(form.get("password") ?? "")).digest();
  const expected = crypto.createHash("sha256").update(real).digest();
  if (!crypto.timingSafeEqual(given, expected)) {
    await new Promise((r) => setTimeout(r, 1000)); // slow down guessing
    return { error: "Λάθος κωδικός." };
  }
  (await cookies()).set(ADMIN_COOKIE, makeToken("admin", ADMIN_DAYS), cookieOptions(ADMIN_DAYS));
  redirect("/admin");
}

export async function adminLogout() {
  (await cookies()).delete(ADMIN_COOKIE);
  redirect("/admin");
}

// ---------- Keys & QR ----------
// Short public address used in QR codes and links sent to students/parents.
const PUBLIC_ORIGIN = process.env.PUBLIC_SITE_URL || "https://mathnonymous.com";

async function siteOrigin(): Promise<string> {
  const h = await headers();
  if (process.env.VERCEL_ENV === "production") return PUBLIC_ORIGIN;
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function keyPayload(alias: string, key: string): Promise<ActionState> {
  const url = `${await siteOrigin()}/k/${key}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 1, width: 220 });
  return { ok: true, alias, key, url, qr };
}

// ---------- Students ----------
export async function createStudent(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const alias = String(form.get("alias") ?? "").trim();
  const courseIds = form.getAll("courses").map(String);
  if (!alias) return { error: "Δώσε ψευδώνυμο." };

  const s = db();
  const id = crypto.randomUUID();
  const key = permanentKey(id, 0);
  const { data, error } = await s.from("students").insert({ id, alias, access_key_hash: hashKey(key) }).select("id").single();
  if (error) return { error: error.code === "23505" ? "Υπάρχει ήδη μαθητής με αυτό το ψευδώνυμο." : error.message };

  if (courseIds.length) {
    const { error: e2 } = await s.from("enrollments").insert(courseIds.map((c) => ({ student_id: data.id, course_id: c })));
    if (e2) return { error: e2.message };
  }
  revalidatePath("/admin");
  return keyPayload(alias, key);
}

/** Shows the student's permanent key + QR (does not change anything). */
export async function showKey(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = String(form.get("id"));
  const { data, error } = await db().from("students").select("alias, access_key_hash").eq("id", id).single();
  if (error) return { error: error.message };
  const gen = keyGeneration(id, data.access_key_hash);
  if (gen === null) return { error: "LEGACY" };
  return keyPayload(data.alias, permanentKey(id, gen));
}

/** Replaces the key (lost key, or one-time switch from an old random key to a permanent one). */
export async function regenerateKey(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = String(form.get("id"));
  const s = db();
  const { data: cur, error: e1 } = await s.from("students").select("access_key_hash").eq("id", id).single();
  if (e1) return { error: e1.message };
  const key = permanentKey(id, nextGeneration(keyGeneration(id, cur.access_key_hash)));
  const { data, error } = await s.from("students").update({ access_key_hash: hashKey(key) }).eq("id", id).select("alias").single();
  if (error) return { error: error.message };
  return keyPayload(data.alias, key);
}

export async function setActive(form: FormData) {
  await requireAdmin();
  await db().from("students").update({ active: form.get("active") === "true" }).eq("id", String(form.get("id")));
  revalidatePath("/admin");
}

export async function updateEnrollments(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const courseIds = form.getAll("courses").map(String);
  const s = db();
  await s.from("enrollments").delete().eq("student_id", id);
  if (courseIds.length) await s.from("enrollments").insert(courseIds.map((c) => ({ student_id: id, course_id: c })));
  revalidatePath("/admin");
}

// ---------- Materials ----------
export async function getUploadUrl(filename: string): Promise<{ path: string; token: string }> {
  await requireAdmin();
  await ensureBucket();
  const safe = filename.normalize("NFD").replace(/[^\w.\-]/g, "_").slice(-80);
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}-${safe}`;
  const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Upload URL failed");
  return { path: data.path, token: data.token };
}

export async function createMaterial(input: {
  title: string;
  kind: string;
  courseId: string | null;
  pdfPath: string;
  texPath: string | null;
  library: boolean;
  studentIds: string[];
  lessonDate: string;
}): Promise<ActionState> {
  await requireAdmin();
  if (!input.title.trim()) return { error: "Δώσε τίτλο." };
  if (input.library && !input.courseId) return { error: "Για τη βιβλιοθήκη διάλεξε μάθημα." };
  if (!input.library && !input.studentIds.length) return { error: "Τσέκαρε «Στη βιβλιοθήκη» ή τουλάχιστον έναν μαθητή, αλλιώς δεν θα το βλέπει κανείς." };
  const s = db();
  const { data, error } = await s
    .from("materials")
    .insert({
      title: input.title.trim(),
      kind: input.kind,
      course_id: input.courseId,
      pdf_path: input.pdfPath,
      tex_path: input.texPath,
      is_library: input.library,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };

  if (input.studentIds.length) {
    const { error: e2 } = await s
      .from("student_materials")
      .insert(input.studentIds.map((sid) => ({ student_id: sid, material_id: data.id, lesson_date: input.lessonDate })));
    if (e2) return { error: e2.message };
  }
  revalidatePath("/admin");
  return { ok: true };
}

// Change who can see an already uploaded file: library on/off and the list of students.
export async function updateMaterialAccess(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const library = form.get("library") === "on";
  const wanted = new Set(form.getAll("students").map(String));
  const s = db();
  const { data: m } = await s.from("materials").select("course_id").eq("id", id).maybeSingle();
  if (!m) return;
  await s.from("materials").update({ is_library: library && !!m.course_id }).eq("id", id);
  const { data: cur } = await s.from("student_materials").select("student_id").eq("material_id", id);
  const have = new Set((cur ?? []).map((r: { student_id: string }) => r.student_id));
  const remove = [...have].filter((x) => !wanted.has(x));
  const add = [...wanted].filter((x) => !have.has(x));
  if (remove.length) await s.from("student_materials").delete().eq("material_id", id).in("student_id", remove);
  if (add.length) {
    const today = new Date().toISOString().slice(0, 10);
    await s.from("student_materials").insert(add.map((sid) => ({ student_id: sid, material_id: id, lesson_date: today })));
  }
  revalidatePath("/admin");
  revalidatePath("/me");
}

export async function deleteMaterial(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const s = db();
  const { data: m } = await s.from("materials").select("pdf_path, tex_path").eq("id", id).maybeSingle();
  if (m) {
    await s.storage.from(BUCKET).remove([m.pdf_path, m.tex_path].filter(Boolean) as string[]);
    await s.from("materials").delete().eq("id", id);
  }
  revalidatePath("/admin");
}

// ---------- Homework (assignments) ----------
export async function createAssignment(input: {
  title: string;
  courseId: string | null;
  instructions: string;
  pdfPath: string | null;
  dueDate: string | null;
  maxScore: number;
  studentIds: string[];
}): Promise<ActionState> {
  await requireAdmin();
  if (!input.title.trim()) return { error: "Δώσε τίτλο." };
  if (!input.studentIds.length) return { error: "Διάλεξε τουλάχιστον έναν μαθητή." };
  const max = Number.isFinite(input.maxScore) && input.maxScore > 0 ? Math.round(input.maxScore) : 100;
  const s = db();
  const { data, error } = await s
    .from("assignments")
    .insert({
      title: input.title.trim(),
      course_id: input.courseId,
      instructions: input.instructions.trim() || null,
      pdf_path: input.pdfPath,
      due_at: input.dueDate ? new Date(`${input.dueDate}T23:59:00+02:00`).toISOString() : null,
      max_score: max,
    })
    .select("id")
    .single();
  if (error) return { error: error.message };
  const { error: e2 } = await s
    .from("assignment_students")
    .insert(input.studentIds.map((sid) => ({ assignment_id: data.id, student_id: sid })));
  if (e2) return { error: e2.message };
  revalidatePath("/admin");
  return { ok: true };
}

export async function gradeSubmission(input: {
  submissionId: string;
  assignmentId: string;
  score: number | null;
  feedback: string;
  correctedPath: string | null;
}): Promise<ActionState> {
  await requireAdmin();
  const s = db();
  const { data: a } = await s.from("assignments").select("max_score").eq("id", input.assignmentId).maybeSingle();
  if (!a) return { error: "Η άσκηση δεν βρέθηκε." };
  if (input.score !== null && (input.score < 0 || input.score > a.max_score)) return { error: `Ο βαθμός πρέπει να είναι από 0 έως ${a.max_score}.` };

  const update: Record<string, unknown> = {
    status: "graded",
    score: input.score,
    feedback: input.feedback.trim() || null,
    graded_at: new Date().toISOString(),
  };
  if (input.correctedPath) {
    const { data: old } = await s.from("submissions").select("corrected_path").eq("id", input.submissionId).maybeSingle();
    if (old?.corrected_path) await s.storage.from(BUCKET).remove([old.corrected_path]);
    update.corrected_path = input.correctedPath;
  }
  const { error } = await s.from("submissions").update(update).eq("id", input.submissionId).eq("assignment_id", input.assignmentId);
  if (error) return { error: error.message };
  revalidatePath(`/admin/assignments/${input.assignmentId}`);
  return { ok: true };
}

// Lets the student submit again (e.g. "ξαναπροσπάθησε").
export async function reopenSubmission(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const assignmentId = String(form.get("assignmentId"));
  await db().from("submissions").update({ status: "submitted" }).eq("id", id);
  revalidatePath(`/admin/assignments/${assignmentId}`);
}

export async function deleteAssignment(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const s = db();
  const { data: a } = await s.from("assignments").select("pdf_path").eq("id", id).maybeSingle();
  const { data: subs } = await s.from("submissions").select("files, corrected_path").eq("assignment_id", id);
  const paths = [
    a?.pdf_path,
    ...(subs ?? []).flatMap((x: { files: string[]; corrected_path: string | null }) => [...x.files, x.corrected_path]),
  ].filter(Boolean) as string[];
  if (paths.length) await s.storage.from(BUCKET).remove(paths);
  await s.from("assignments").delete().eq("id", id);
  revalidatePath("/admin");
  redirect("/admin");
}

// Permanently deletes an (already deactivated) student and everything of theirs:
// enrollments, assigned lessons list, homework submissions + uploaded files. Booked slots become free again.
export async function deleteStudent(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  const s = db();
  const { data: st } = await s.from("students").select("active").eq("id", id).maybeSingle();
  if (!st || st.active) return; // must be deactivated first
  const { data: subs } = await s.from("submissions").select("files, corrected_path").eq("student_id", id);
  const { data: boardPages } = await s.from("board_pages").select("image_path").eq("student_id", id);
  const paths = [
    ...(subs ?? []).flatMap((x: { files: string[]; corrected_path: string | null }) => [...x.files, x.corrected_path]),
    ...(boardPages ?? []).map((p: { image_path: string | null }) => p.image_path),
  ].filter(Boolean) as string[];
  if (paths.length) await s.storage.from(BUCKET).remove(paths);
  await s.from("lesson_slots").update({ student_id: null, booked_at: null, student_note: null }).eq("student_id", id);
  await deleteStudentProgress(id).catch(() => {});
  await s.from("students").delete().eq("id", id);
  revalidatePath("/admin");
}


// ---------- Consent ----------
export async function setNeedsParent(form: FormData) {
  await requireAdmin();
  await db().from("students").update({ needs_parent_consent: form.get("value") === "true" }).eq("id", String(form.get("id")));
  revalidatePath("/admin");
}

export async function markPaperConsent(form: FormData) {
  await requireAdmin();
  await db().from("consents").insert({ student_id: String(form.get("id")), kind: "paper", signer_name: "Έντυπο (χειρόγραφη υπογραφή)", policy_version: POLICY_VERSION });
  revalidatePath("/admin");
}

export async function parentConsentLink(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const { data } = await db().from("students").select("alias, consent_token").eq("id", String(form.get("id"))).single();
  if (!data?.consent_token) return { error: "Τρέξε πρώτα το migration-007.sql." };
  const url = `${await siteOrigin()}/consent/${data.consent_token}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 1, width: 200 });
  return { ok: true, alias: data.alias, url, qr };
}
