"use server";

import { db } from "@/lib/supabase";
import { currentStudentId } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { renderMath } from "@/lib/math";
import { canTakeQuiz } from "@/lib/quiz";

export type QuizResult = {
  error?: string;
  score?: number;
  total?: number;
  best?: number;
  review?: { id: string; chosen: number | null; correct: number; ok: boolean; explanationHtml: string | null }[];
};

export async function submitQuiz(quizId: string, answers: Record<string, number>): Promise<QuizResult> {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) return { error: "Η σύνδεση έληξε. Μπες ξανά." };
  if (!(await canTakeQuiz(quizId, sid))) return { error: "Αυτό το τεστ δεν είναι διαθέσιμο." };

  const s = db();
  const { data: qs } = await s.from("quiz_questions").select("id, correct, explanation").eq("quiz_id", quizId).order("position");
  const questions = (qs ?? []) as { id: string; correct: number; explanation: string | null }[];
  if (!questions.length) return { error: "Το τεστ δεν έχει ερωτήσεις." };

  const graded: Record<string, { chosen: number; ok: boolean }> = {};
  const review: NonNullable<QuizResult["review"]> = [];
  let score = 0;
  for (const q of questions) {
    const chosen = Number.isInteger(answers[q.id]) ? answers[q.id] : null;
    const ok = chosen === q.correct;
    if (ok) score++;
    graded[q.id] = { chosen: chosen ?? -1, ok };
    review.push({ id: q.id, chosen, correct: q.correct, ok, explanationHtml: q.explanation ? renderMath(q.explanation) : null });
  }

  const { error } = await s.from("quiz_attempts").insert({ quiz_id: quizId, student_id: sid, answers: graded, score, total: questions.length });
  if (error) return { error: error.message };

  const { data: bestRow } = await s
    .from("quiz_attempts")
    .select("score")
    .eq("quiz_id", quizId)
    .eq("student_id", sid)
    .order("score", { ascending: false })
    .limit(1);
  return { score, total: questions.length, best: bestRow?.[0]?.score ?? score, review };
}
