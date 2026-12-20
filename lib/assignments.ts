import { db } from "./supabase";

export async function isAssigned(assignmentId: string, studentId: string): Promise<boolean> {
  const { data } = await db()
    .from("assignment_students")
    .select("assignment_id")
    .eq("assignment_id", assignmentId)
    .eq("student_id", studentId)
    .maybeSingle();
  return !!data;
}

export async function isActiveStudent(studentId: string): Promise<boolean> {
  const { data } = await db().from("students").select("active").eq("id", studentId).maybeSingle();
  return !!data?.active;
}

export function submissionPrefix(assignmentId: string, studentId: string): string {
  return `submissions/${assignmentId}/${studentId}/`;
}

export const STATUS_LABELS: Record<string, string> = {
  pending: "Εκκρεμεί",
  submitted: "Παραδόθηκε",
  graded: "Διορθώθηκε",
};
