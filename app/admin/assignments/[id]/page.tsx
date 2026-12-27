import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { STATUS_LABELS } from "@/lib/assignments";
import { deleteAssignment, reopenSubmission } from "../../actions";
import GradeForm from "./GradeForm";
import ConfirmButton from "../../ConfirmButton";

export const dynamic = "force-dynamic";

type Sub = {
  id: string;
  student_id: string;
  files: string[];
  note: string | null;
  status: string;
  submitted_at: string;
  score: number | null;
  feedback: string | null;
  corrected_path: string | null;
};

export default async function AssignmentPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect("/admin");
  const { id } = await params;
  const s = db();

  const { data: a } = await s
    .from("assignments")
    .select("id, title, instructions, pdf_path, due_at, max_score, courses(name)")
    .eq("id", id)
    .maybeSingle();
  if (!a) notFound();

  const { data: links } = await s.from("assignment_students").select("students(id, alias)").eq("assignment_id", id);
  const students = (links ?? [])
    .map((l: { students: { id: string; alias: string } | { id: string; alias: string }[] | null }) =>
      Array.isArray(l.students) ? l.students[0] : l.students
    )
    .filter((x): x is { id: string; alias: string } => !!x)
    .sort((x, y) => x.alias.localeCompare(y.alias));

  const { data: subsRaw } = await s
    .from("submissions")
    .select("id, student_id, files, note, status, submitted_at, score, feedback, corrected_path")
    .eq("assignment_id", id);
  const subs = new Map(((subsRaw ?? []) as Sub[]).map((x) => [x.student_id, x]));
  const course = Array.isArray(a.courses) ? a.courses[0]?.name : (a.courses as { name: string } | null)?.name;

  return (
    <>
      <p><a href="/admin">← Διαχείριση</a></p>
      <h1>{a.title}</h1>
      <p className="muted">
        {[course, a.due_at ? `Προθεσμία: ${new Date(a.due_at).toLocaleDateString("el-GR")}` : null, `Μέγιστος βαθμός: ${a.max_score}`]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {a.instructions && <p style={{ whiteSpace: "pre-wrap" }}>{a.instructions}</p>}
      {a.pdf_path && <p><a href={`/me/assignment/${a.id}/sheet`} target="_blank">Φυλλάδιο (PDF)</a></p>}

      <h2>Παραδόσεις ({subs.size} / {students.length})</h2>
      {students.map((st) => {
        const sub = subs.get(st.id);
        const status = sub?.status ?? "pending";
        return (
          <div key={st.id} className="card">
            <div className="row" style={{ justifyContent: "space-between" }}>
              <b>{st.alias}</b>
              <span className="tag">{STATUS_LABELS[status]}{sub?.status === "graded" && sub.score !== null ? ` · ${sub.score}/${a.max_score}` : ""}</span>
            </div>
            {sub ? (
              <>
                <p className="muted">
                  Παραδόθηκε {new Date(sub.submitted_at).toLocaleString("el-GR")}
                  {a.due_at && new Date(sub.submitted_at) > new Date(a.due_at) && <span className="error"> · εκπρόθεσμα</span>}
                </p>
                <p className="row">
                  {sub.files.map((_, i) => (
                    <a key={i} className="btn" style={{ background: "var(--card)", color: "var(--accent)" }} href={`/me/submission/${sub.id}?i=${i}`} target="_blank">
                      Αρχείο {i + 1}
                    </a>
                  ))}
                  {sub.corrected_path && <a href={`/me/submission/${sub.id}?corrected=1`} target="_blank">Η διόρθωσή σου</a>}
                </p>
                {sub.note && <p><i>«{sub.note}»</i></p>}
                <GradeForm
                  submissionId={sub.id}
                  assignmentId={a.id}
                  maxScore={a.max_score}
                  score={sub.score}
                  feedback={sub.feedback}
                  graded={sub.status === "graded"}
                />
                {sub.status === "graded" && (
                  <form action={reopenSubmission}>
                    <input type="hidden" name="id" value={sub.id} />
                    <input type="hidden" name="assignmentId" value={a.id} />
                    <button className="secondary">Να την ξαναστείλει</button>
                  </form>
                )}
              </>
            ) : (
              <p className="muted">Δεν έχει παραδώσει ακόμα.</p>
            )}
          </div>
        );
      })}

      <form action={deleteAssignment} style={{ marginTop: 32 }}>
        <input type="hidden" name="id" value={a.id} />
        <ConfirmButton message="Οριστική διαγραφή της άσκησης, των παραδόσεων και των διορθώσεων; Δεν αναιρείται.">Διαγραφή άσκησης και όλων των παραδόσεων</ConfirmButton>
      </form>
    </>
  );
}
