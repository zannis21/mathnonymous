import { db } from "./supabase";

/** A student may take a quiz if it is published and in one of their courses. */
export async function canTakeQuiz(quizId: string, studentId: string): Promise<boolean> {
  const s = db();
  const { data: q } = await s.from("quizzes").select("course_id, published").eq("id", quizId).maybeSingle();
  if (!q?.published || !q.course_id) return false;
  const { data: e } = await s.from("enrollments").select("course_id").eq("student_id", studentId).eq("course_id", q.course_id).maybeSingle();
  return !!e;
}
