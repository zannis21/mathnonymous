import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { renderMath } from "@/lib/math";
import { toQuizText } from "@/lib/quizFormat";
import ConfirmButton from "../../ConfirmButton";
import QuestionEditor from "./QuestionEditor";
import { deleteQuestion, deleteQuiz, updateQuiz } from "../actions";

export const dynamic = "force-dynamic";

type Q = { id: string; prompt: string; options: string[]; correct: number; explanation: string | null };
type Attempt = { score: number; total: number; answers: Record<string, { chosen: number; ok: boolean }> };

export default async function QuizEditPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect("/admin");
  const { id } = await params;
  const s = db();
  const [{ data: quiz }, { data: qs }, { data: attemptsRaw }, { data: courses }] = await Promise.all([
    s.from("quizzes").select("id, title, course_id, description, published").eq("id", id).maybeSingle(),
    s.from("quiz_questions").select("id, prompt, options, correct, explanation").eq("quiz_id", id).order("position"),
    s.from("quiz_attempts").select("score, total, answers").eq("quiz_id", id),
    s.from("courses").select("id, name").eq("active", true).order("sort_order"),
  ]);
  if (!quiz) notFound();
  const questions = (qs ?? []) as Q[];
  const attempts = (attemptsRaw ?? []) as Attempt[];

  // Per-question success rate
  const stats = new Map<string, { n: number; ok: number }>();
  for (const a of attempts) {
    for (const [qid, ans] of Object.entries(a.answers ?? {})) {
      const st = stats.get(qid) ?? { n: 0, ok: 0 };
      st.n++;
      if (ans.ok) st.ok++;
      stats.set(qid, st);
    }
  }
  const avg = attempts.length ? Math.round((100 * attempts.reduce((x, a) => x + a.score / Math.max(1, a.total), 0)) / attempts.length) : null;

  return (
    <>
      <p><a href="/admin/quizzes">← Τεστ</a></p>
      <h1>{quiz.title}</h1>
      <p className="muted">
        {questions.length} ερωτήσεις · {attempts.length} προσπάθειες{avg !== null ? ` · μέσος όρος ${avg}%` : ""}
      </p>

      <form action={updateQuiz} className="card">
        <input type="hidden" name="id" value={quiz.id} />
        <label htmlFor="title">Τίτλος</label>
        <input id="title" name="title" type="text" defaultValue={quiz.title} />
        <label htmlFor="course">Μάθημα (το βλέπουν όσοι είναι γραμμένοι σε αυτό)</label>
        <select id="course" name="course" defaultValue={quiz.course_id ?? ""}>
          <option value="">— Χωρίς μάθημα —</option>
          {(courses ?? []).map((c: { id: string; name: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label htmlFor="description">Περιγραφή (προαιρετικό)</label>
        <input id="description" name="description" type="text" defaultValue={quiz.description ?? ""} />
        <label className="row" style={{ color: "var(--ink)" }}>
          <input type="checkbox" name="published" defaultChecked={quiz.published} /> Δημοσιευμένο (το βλέπουν οι μαθητές)
        </label>
        <p><button className="secondary">Αποθήκευση ρυθμίσεων</button></p>
      </form>

      <h2>Ερωτήσεις</h2>
      <QuestionEditor quizId={quiz.id} current={toQuizText(questions)} />

      {questions.map((q, i) => {
        const st = stats.get(q.id);
        const pct = st && st.n ? Math.round((100 * st.ok) / st.n) : null;
        return (
          <div key={q.id} className="card">
            <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
              <div style={{ flex: 1 }}>
                <b>{i + 1}.</b> <span dangerouslySetInnerHTML={{ __html: renderMath(q.prompt) }} />
              </div>
              {pct !== null && (
                <span className="tag" style={pct < 50 ? { background: "var(--bad-bg)", color: "var(--danger)" } : undefined}>
                  {pct}% σωστά ({st!.n})
                </span>
              )}
            </div>
            <ol style={{ margin: "8px 0", listStyleType: "lower-greek" }}>
              {q.options.map((o, j) => (
                <li key={j} style={j === q.correct ? { color: "var(--ok)", fontWeight: 600 } : undefined}>
                  <span dangerouslySetInnerHTML={{ __html: renderMath(o) }} /> {j === q.correct ? "✓" : ""}
                </li>
              ))}
            </ol>
            {q.explanation && <p className="muted" dangerouslySetInnerHTML={{ __html: renderMath(q.explanation) }} />}
            <form action={deleteQuestion}>
              <input type="hidden" name="id" value={q.id} />
              <input type="hidden" name="quizId" value={quiz.id} />
              <ConfirmButton message="Διαγραφή αυτής της ερώτησης;" className="secondary">Διαγραφή ερώτησης</ConfirmButton>
            </form>
          </div>
        );
      })}

      <form action={deleteQuiz} style={{ marginTop: 32 }}>
        <input type="hidden" name="id" value={quiz.id} />
        <ConfirmButton message="Οριστική διαγραφή του τεστ, των ερωτήσεων και όλων των σκορ;">Διαγραφή τεστ</ConfirmButton>
      </form>
    </>
  );
}
