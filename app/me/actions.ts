"use server";

import crypto from "crypto";
import { revalidatePath } from "next/cache";
import { BUCKET, db, ensureBucket } from "@/lib/supabase";
import { currentStudentId } from "@/lib/session";
import { isActiveStudent, isAssigned, submissionPrefix } from "@/lib/assignments";
import { safeName } from "@/lib/labels";
import { notifyTeacher } from "@/lib/notify";

async function requireStudentFor(assignmentId: string): Promise<string> {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid)) || !(await isAssigned(assignmentId, sid))) throw new Error("Unauthorized");
  const { data: sub } = await db()
    .from("submissions")
    .select("status")
    .eq("assignment_id", assignmentId)
    .eq("student_id", sid)
    .maybeSingle();
  if (sub?.status === "graded") throw new Error("Η άσκηση έχει ήδη διορθωθεί.");
  return sid;
}

export async function getSubmissionUploadUrl(assignmentId: string, filename: string): Promise<{ path: string; token: string }> {
  const sid = await requireStudentFor(assignmentId);
  await ensureBucket();
  const path = `${submissionPrefix(assignmentId, sid)}${crypto.randomUUID()}-${safeName(filename)}`;
  const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Upload URL failed");
  return { path: data.path, token: data.token };
}

export async function submitAssignment(assignmentId: string, paths: string[], note: string): Promise<{ error?: string; ok?: boolean }> {
  let sid: string;
  try {
    sid = await requireStudentFor(assignmentId);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const prefix = submissionPrefix(assignmentId, sid);
  if (!paths.length) return { error: "Ανέβασε τουλάχιστον ένα αρχείο." };
  if (paths.length > 20 || paths.some((p) => !p.startsWith(prefix))) return { error: "Μη έγκυρα αρχεία." };

  const s = db();
  const { data: old } = await s.from("submissions").select("files").eq("assignment_id", assignmentId).eq("student_id", sid).maybeSingle();

  const { error } = await s.from("submissions").upsert(
    {
      assignment_id: assignmentId,
      student_id: sid,
      files: paths,
      note: note.trim() || null,
      status: "submitted",
      submitted_at: new Date().toISOString(),
    },
    { onConflict: "assignment_id,student_id" }
  );
  if (error) return { error: error.message };

  // Resubmission replaces the previous files.
  const stale = ((old?.files as string[] | undefined) ?? []).filter((p) => !paths.includes(p));
  if (stale.length) await s.storage.from(BUCKET).remove(stale);

  const [{ data: st }, { data: a }] = await Promise.all([
    s.from("students").select("alias").eq("id", sid).single(),
    s.from("assignments").select("title").eq("id", assignmentId).single(),
  ]);
  await notifyTeacher(
    `📝 ${old ? "Νέα παράδοση (ξανά)" : "Νέα παράδοση"}: ${st?.alias ?? "?"}
${a?.title ?? ""} · ${paths.length} αρχεία${note.trim() ? `\n«${note.trim()}»` : ""}`
  );

  revalidatePath("/me");
  return { ok: true };
}
