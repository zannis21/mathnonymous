import { db } from "@/lib/supabase";

type Quiz = { id: string; title: string; course_id: string; quiz_questions: { id: string }[] };

export default async function Quizzes({ studentId, courseIds }: { studentId: string; courseIds: string[] }) {
  if (!courseIds.length) return null;
  const s = db();
  const { data, error } = await s
    .from("quizzes")
    .select("id, title, course_id, quiz_questions(id)")
    .eq("published", true)
    .in("course_id", courseIds)
    .order("created_at", { ascending: false });
  if (error) return null; // migration-005 not run yet
  const quizzes = ((data ?? []) as Quiz[]).filter((q) => q.quiz_questions.length > 0);
  if (!quizzes.length) return null;

  const { data: attempts } = await s.from("quiz_attempts").select("quiz_id, score, total").eq("student_id", studentId);
  const best = new Map<string, { score: number; total: number; n: number }>();
  for (const a of (attempts ?? []) as { quiz_id: string; score: number; total: number }[]) {
    const b = best.get(a.quiz_id);
    if (!b) best.set(a.quiz_id, { score: a.score, total: a.total, n: 1 });
    else {
      b.n++;
      if (a.score / a.total > b.score / b.total) Object.assign(b, { score: a.score, total: a.total });
    }
  }

  return (
    <>
      <h2>Τεστ θεωρίας</h2>
      <div className="card">
        <ul className="list">
          {quizzes.map((q) => {
            const b = best.get(q.id);
            const pct = b ? Math.round((100 * b.score) / b.total) : null;
            return (
              <li key={q.id}>
                <span>
                  <a href={`/me/quiz/${q.id}`}>{q.title}</a>
                  <span className="muted"> · {q.quiz_questions.length} ερωτήσεις</span>
                </span>
                {pct !== null ? (
                  <span className="tag" style={pct === 100 ? { background: "var(--ok-bg)", color: "var(--ok)" } : undefined}>
                    Καλύτερο: {b!.score}/{b!.total}
                  </span>
                ) : (
                  <span className="muted">Δεν το έκανες ακόμα</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
