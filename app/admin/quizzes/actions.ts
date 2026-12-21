"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { parseQuizText } from "@/lib/quizFormat";

async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Unauthorized");
}

export async function createQuiz(form: FormData) {
  await requireAdmin();
  const title = String(form.get("title") ?? "").trim();
  if (!title) return;
  const courseId = String(form.get("course") ?? "") || null;
  const { data, error } = await db().from("quizzes").insert({ title, course_id: courseId }).select("id").single();
  if (error) throw new Error(error.message);
  redirect(`/admin/quizzes/${data.id}`);
}

export async function updateQuiz(form: FormData) {
  await requireAdmin();
  const id = String(form.get("id"));
  await db()
    .from("quizzes")
    .update({
      title: String(form.get("title") ?? "").trim() || "Χωρίς τίτλο",
      course_id: String(form.get("course") ?? "") || null,
      description: String(form.get("description") ?? "").trim() || null,
      published: form.get("published") === "on",
    })
    .eq("id", id);
  revalidatePath(`/admin/quizzes/${id}`);
  revalidatePath("/admin/quizzes");
}

export async function saveQuestions(
  quizId: string,
  text: string,
  mode: "append" | "replace"
): Promise<{ error?: string; ok?: boolean; count?: number }> {
  await requireAdmin();
  const { questions, errors } = parseQuizText(text);
  if (errors.length) return { error: errors.join("\n") };
  if (!questions.length) return { error: "Δεν βρέθηκε καμία ερώτηση." };

  const s = db();
  let start = 0;
  if (mode === "replace") {
    await s.from("quiz_questions").delete().eq("quiz_id", quizId);
  } else {
    const { data } = await s.from("quiz_questions").select("position").eq("quiz_id", quizId).order("position", { ascending: false }).limit(1);
    start = (data?.[0]?.position ?? -1) + 1;
  }
  const { error } = await s.from("quiz_questions").insert(
    questions.map((q, i) => ({
      quiz_id: quizId,
      position: start + i,
      prompt: q.prompt,
      options: q.options,
      correct: q.correct,
      explanation: q.explanation,
    }))
  );
  if (error) return { error: error.message };
  revalidatePath(`/admin/quizzes/${quizId}`);
  return { ok: true, count: questions.length };
}

export async function deleteQuestion(form: FormData) {
  await requireAdmin();
  const quizId = String(form.get("quizId"));
  await db().from("quiz_questions").delete().eq("id", String(form.get("id"))).eq("quiz_id", quizId);
  revalidatePath(`/admin/quizzes/${quizId}`);
}

export async function deleteQuiz(form: FormData) {
  await requireAdmin();
  await db().from("quizzes").delete().eq("id", String(form.get("id")));
  revalidatePath("/admin/quizzes");
  redirect("/admin/quizzes");
}
