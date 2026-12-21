import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { createQuiz } from "./actions";

export const dynamic = "force-dynamic";

type Row = {
  id: string;
  title: string;
  published: boolean;
  courses: { name: string } | { name: string }[] | null;
  quiz_questions: { id: string }[];
  quiz_attempts: { score: number; total: number }[];
};

export default async function QuizzesPage() {
  if (!(await isAdmin())) redirect("/admin");
  const s = db();
  const [{ data, error }, { data: courses }] = await Promise.all([
    s.from("quizzes")
      .select("id, title, published, courses(name), quiz_questions(id), quiz_attempts(score, total)")
      .order("created_at", { ascending: false }),
    s.from("courses").select("id, name").eq("active", true).order("sort_order"),
  ]);
  const quizzes = (data ?? []) as Row[];
  const name = (c: Row["courses"]) => (Array.isArray(c) ? c[0]?.name : c?.name) ?? "—";

  return (
    <>
      <p><a href="/admin">← Διαχείριση</a></p>
      <h1>Τεστ θεωρίας</h1>
      {error && <p className="error">Σφάλμα βάσης: {error.message} (έτρεξες το migration-005.sql;)</p>}

      <form action={createQuiz} className="card">
        <div className="row">
          <div style={{ flex: 2, minWidth: 220 }}>
            <label htmlFor="title">Νέο τεστ</label>
            <input id="title" name="title" type="text" placeholder="π.χ. Παράγωγοι — βασικοί ορισμοί" required />
          </div>
          <div style={{ flex: 2, minWidth: 220 }}>
            <label htmlFor="course">Μάθημα</label>
            <select id="course" name="course" defaultValue="">
              <option value="">— Χωρίς μάθημα —</option>
              {(courses ?? []).map((c: { id: string; name: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>
        <p><button>Δημιουργία</button></p>
      </form>

      <div className="card">
        {quizzes.length ? (
          <ul className="list">
            {quizzes.map((q) => {
              const n = q.quiz_attempts.length;
              const avg = n ? Math.round((100 * q.quiz_attempts.reduce((a, x) => a + x.score / Math.max(1, x.total), 0)) / n) : null;
              return (
                <li key={q.id}>
                  <span>
                    <a href={`/admin/quizzes/${q.id}`}>{q.title}</a>
                    <span className="muted"> · {name(q.courses)} · {q.quiz_questions.length} ερωτήσεις</span>
                  </span>
                  <span className="row">
                    {n > 0 && <span className="muted">{n} προσπάθειες · μ.ό. {avg}%</span>}
                    <span className="tag" style={q.published ? undefined : { background: "#f1f1ee", color: "var(--muted)" }}>
                      {q.published ? "Δημοσιευμένο" : "Πρόχειρο"}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0 }}>Δεν υπάρχουν τεστ ακόμα.</p>
        )}
      </div>
    </>
  );
}
