import { db } from "@/lib/supabase";
import { STATUS_LABELS } from "@/lib/assignments";
import SubmitForm from "./SubmitForm";

type Assignment = {
  id: string;
  title: string;
  instructions: string | null;
  pdf_path: string | null;
  due_at: string | null;
  max_score: number;
  courses: { name: string } | { name: string }[] | null;
};
type Submission = {
  id: string;
  assignment_id: string;
  files: string[];
  status: string;
  submitted_at: string;
  score: number | null;
  feedback: string | null;
  corrected_path: string | null;
};

function courseName(c: Assignment["courses"]): string | null {
  return (Array.isArray(c) ? c[0]?.name : c?.name) ?? null;
}

export default async function Assignments({ studentId }: { studentId: string }) {
  const s = db();
  const { data: links, error } = await s
    .from("assignment_students")
    .select("assignments(id, title, instructions, pdf_path, due_at, max_score, courses(name))")
    .eq("student_id", studentId);
  if (error) {
    // e.g. migration-003 not run yet: hide the section instead of breaking the page
    console.error("Assignments:", error.message);
    return null;
  }

  const assignments = (links ?? [])
    .map((l: { assignments: Assignment | Assignment[] | null }) => (Array.isArray(l.assignments) ? l.assignments[0] : l.assignments))
    .filter((a): a is Assignment => !!a);
  if (!assignments.length) return null;

  const { data: subsRaw } = await s
    .from("submissions")
    .select("id, assignment_id, files, status, submitted_at, score, feedback, corrected_path")
    .eq("student_id", studentId);
  const subs = new Map(((subsRaw ?? []) as Submission[]).map((x) => [x.assignment_id, x]));

  // Pending first (by due date), then submitted, then graded.
  const order: Record<string, number> = { pending: 0, submitted: 1, graded: 2 };
  const rank = (a: Assignment) => order[subs.get(a.id)?.status ?? "pending"] ?? 0;
  assignments.sort((a, b) => rank(a) - rank(b) || (a.due_at ?? "9").localeCompare(b.due_at ?? "9"));

  return (
    <>
      <h2>Ασκήσεις για παράδοση</h2>
      {assignments.map((a) => {
        const sub = subs.get(a.id);
        const st = sub?.status ?? "pending";
        const late = !sub && a.due_at && new Date(a.due_at) < new Date();
        return (
          <section key={a.id} className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <b>{a.title}</b>
              <span className="tag" style={st === "graded" ? { background: "var(--ok-bg)", color: "var(--ok)" } : undefined}>
                {STATUS_LABELS[st]}
              </span>
            </div>
            <p className="muted" style={{ margin: "4px 0" }}>
              {[courseName(a.courses), a.due_at ? `Προθεσμία: ${new Date(a.due_at).toLocaleDateString("el-GR")}` : null]
                .filter(Boolean)
                .join(" · ")}
              {late && <span className="error"> · εκπρόθεσμη</span>}
            </p>
            {a.instructions && <p style={{ whiteSpace: "pre-wrap" }}>{a.instructions}</p>}
            {a.pdf_path && (
              <p><a className="btn" href={`/me/assignment/${a.id}/sheet`} target="_blank" style={{ background: "var(--card)", color: "var(--accent)" }}>Φυλλάδιο ασκήσεων (PDF)</a></p>
            )}

            {sub && (
              <p className="muted">
                Παρέδωσες {sub.files.length} αρχεί{sub.files.length === 1 ? "ο" : "α"} στις {new Date(sub.submitted_at).toLocaleString("el-GR")}:{" "}
                {sub.files.map((_, i) => (
                  <a key={i} href={`/me/submission/${sub.id}?i=${i}`} target="_blank" style={{ marginRight: 8 }}>#{i + 1}</a>
                ))}
              </p>
            )}

            {st === "graded" && sub ? (
              <div className="card" style={{ background: "var(--ok-bg2)", borderColor: "var(--ok-line)" }}>
                <p style={{ margin: 0 }}>Βαθμός: <b>{sub.score ?? "—"} / {a.max_score}</b></p>
                {sub.feedback && <p style={{ whiteSpace: "pre-wrap" }}>{sub.feedback}</p>}
                {sub.corrected_path && <p><a href={`/me/submission/${sub.id}?corrected=1`} target="_blank">Η διόρθωση (PDF)</a></p>}
              </div>
            ) : (
              <SubmitForm assignmentId={a.id} resubmit={!!sub} />
            )}
          </section>
        );
      })}
    </>
  );
}
