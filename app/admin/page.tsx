import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { KIND_LABELS } from "@/lib/labels";
import AdminLogin from "./AdminLogin";
import NewStudentForm from "./NewStudentForm";
import RegenerateKey from "./RegenerateKey";
import UploadForm from "./UploadForm";
import NewAssignmentForm from "./NewAssignmentForm";
import ConfirmButton from "./ConfirmButton";
import { fmtDateTime } from "@/lib/time";
import { adminLogout, deleteMaterial, updateMaterialAccess, deleteStudent, markPaperConsent, setActive, setNeedsParent, updateEnrollments } from "./actions";
import ParentLink from "./ParentLink";
import { POLICY_VERSION } from "@/lib/consent";

export const dynamic = "force-dynamic";

type Course = { id: string; name: string; level: string; sort_order: number };
type StudentRow = {
  id: string;
  alias: string;
  active: boolean;
  last_seen_at: string | null;
  enrollments: { course_id: string }[];
};

const LEVELS: Record<string, string> = {
  gymnasio: "Γυμνάσιο",
  lykeio: "Λύκειο",
  competition: "Διαγωνισμοί & Ολυμπιάδα",
  university: "Πανεπιστήμιο",
};

export default async function AdminPage() {
  if (!(await isAdmin())) {
    return (
      <>
        <h1>Διαχείριση</h1>
        <AdminLogin />
      </>
    );
  }

  const s = db();
  const [{ data: coursesRaw }, { data: studentsRaw }, { data: materials }, { data: assignmentsRaw }, { data: upcomingRaw }] = await Promise.all([
    s.from("courses").select("id, name, level, sort_order").eq("active", true).order("sort_order"),
    s.from("students").select("id, alias, active, last_seen_at, enrollments(course_id)").order("created_at", { ascending: false }),
    s.from("materials").select("id, title, kind, course_id, is_library, created_at").order("created_at", { ascending: false }).limit(100),
    s.from("assignments")
      .select("id, title, course_id, due_at, assignment_students(student_id), submissions(status)")
      .order("created_at", { ascending: false })
      .limit(50),
    s.from("lesson_slots")
      .select("id, starts_at, location, students(alias)")
      .not("student_id", "is", null)
      .gt("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(5),
  ]);
  type Upcoming = { id: string; starts_at: string; location: string | null; students: { alias: string } | { alias: string }[] | null };
  const upcoming = (upcomingRaw ?? []) as Upcoming[];
  type AssignmentRow = {
    id: string;
    title: string;
    course_id: string | null;
    due_at: string | null;
    assignment_students: { student_id: string }[];
    submissions: { status: string }[];
  };
  const assignments = (assignmentsRaw ?? []) as AssignmentRow[];
  // Consent info (separate queries so the page still works before migration 007)
  const [{ data: consentCols }, { data: consentRows }] = await Promise.all([
    s.from("students").select("id, needs_parent_consent"),
    s.from("consents").select("student_id, kind, signer_name, accepted_at").eq("policy_version", POLICY_VERSION),
  ]);
  const needsParent = new Map(((consentCols ?? []) as { id: string; needs_parent_consent: boolean }[]).map((x) => [x.id, x.needs_parent_consent]));
  const consentsBy = new Map<string, { kind: string; signer_name: string | null; accepted_at: string }[]>();
  for (const c of (consentRows ?? []) as { student_id: string; kind: string; signer_name: string | null; accepted_at: string }[]) {
    consentsBy.set(c.student_id, [...(consentsBy.get(c.student_id) ?? []), c]);
  }
  const consentReady = consentCols !== null && consentRows !== null;
  const matIds = (materials ?? []).map((m) => m.id);
  const { data: smRaw } = matIds.length
    ? await s.from("student_materials").select("material_id, student_id").in("material_id", matIds)
    : { data: [] as { material_id: string; student_id: string }[] };
  const assignedTo = new Map<string, string[]>();
  for (const r of (smRaw ?? []) as { material_id: string; student_id: string }[]) {
    assignedTo.set(r.material_id, [...(assignedTo.get(r.material_id) ?? []), r.student_id]);
  }

  const courses = (coursesRaw ?? []) as Course[];
  const students = (studentsRaw ?? []) as StudentRow[];
  const courseName = new Map(courses.map((c) => [c.id, c.name]));
  const studentsForUpload = students
    .filter((x) => x.active)
    .map((x) => ({ id: x.id, alias: x.alias, courseIds: x.enrollments.map((e) => e.course_id) }));

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>Διαχείριση</h1>
        <form action={adminLogout}><button className="secondary">Έξοδος</button></form>
      </div>

      <h2>Επόμενα μαθήματα</h2>
      <div className="card">
        {upcoming.length ? (
          <ul className="list">
            {upcoming.map((u) => (
              <li key={u.id}>
                <span><b>{fmtDateTime(u.starts_at)}</b>{u.location ? <span className="muted"> · {u.location}</span> : null}</span>
                <span className="tag">{(Array.isArray(u.students) ? u.students[0]?.alias : u.students?.alias) ?? "?"}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0 }}>Κανένα κλεισμένο μάθημα.</p>
        )}
        <p className="row" style={{ marginBottom: 0, gap: 20 }}>
          <a href="/admin/schedule">Πρόγραμμα & διαθέσιμες ώρες →</a>
          <a href="/admin/quizzes">Τεστ θεωρίας →</a>
            <a href="/admin/escape">Escape rooms →</a>
        </p>
      </div>

      <h2>Ασκήσεις για παράδοση</h2>
      {assignments.length > 0 && (
        <div className="card">
          <ul className="list">
            {assignments.map((a) => {
              const total = a.assignment_students.length;
              const submitted = a.submissions.length;
              const toGrade = a.submissions.filter((x) => x.status === "submitted").length;
              return (
                <li key={a.id}>
                  <a href={`/admin/assignments/${a.id}`}>{a.title}</a>
                  <span className="row">
                    {toGrade > 0 && <span className="tag" style={{ background: "var(--bad-bg)", color: "var(--danger)" }}>{toGrade} για διόρθωση</span>}
                    <span className="muted">{submitted}/{total} παρέδωσαν</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <details className="card">
        <summary><b>+ Νέα άσκηση για παράδοση</b></summary>
        <NewAssignmentForm courses={courses} students={studentsForUpload} />
      </details>

      <h2>Ανέβασμα υλικού</h2>
      <UploadForm courses={courses} students={studentsForUpload} />

      <h2>Νέος μαθητής</h2>
      <NewStudentForm courses={courses} />

      <h2>Μαθητές ({students.length})</h2>
      {students.map((st) => {
        const enrolled = new Set(st.enrollments.map((e) => e.course_id));
        return (
          <div key={st.id} className="card" style={{ opacity: st.active ? 1 : 0.55 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <b>{st.alias}</b>
              <span className="muted">
                {st.active ? "Ενεργός" : "Ανενεργός"} · τελευταία είσοδος:{" "}
                {st.last_seen_at ? new Date(st.last_seen_at).toLocaleDateString("el-GR") : "ποτέ"}
              </span>
            </div>
            <p className="muted" style={{ margin: "6px 0" }}>
              {[...enrolled].map((id) => courseName.get(id)).filter(Boolean).join(" · ") || "Χωρίς μαθήματα"}
            </p>
            {consentReady && (() => {
              const np = needsParent.get(st.id) ?? true;
              const list = consentsBy.get(st.id) ?? [];
              const valid = list.find((c) => c.kind === "parent" || c.kind === "paper") ?? (!np ? list.find((c) => c.kind === "student") : undefined);
              return (
                <div className="row" style={{ margin: "6px 0", gap: 10 }}>
                  {valid ? (
                    <span className="tag" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>
                      ✓ Συγκατάθεση: {valid.kind === "student" ? "ο ίδιος" : valid.signer_name} · {new Date(valid.accepted_at).toLocaleDateString("el-GR")}
                    </span>
                  ) : (
                    <span className="tag" style={{ background: "var(--bad-bg)", color: "var(--danger)" }}>Χωρίς συγκατάθεση: δεν μπορεί να μπει</span>
                  )}
                  <form action={setNeedsParent}>
                    <input type="hidden" name="id" value={st.id} />
                    <input type="hidden" name="value" value={np ? "false" : "true"} />
                    <button className="secondary" title="Αλλαγή">{np ? "Κάτω των 15 (γονέας)" : "15+ (αποδέχεται ο ίδιος)"}</button>
                  </form>
                  {!valid && (
                    <form action={markPaperConsent}>
                      <input type="hidden" name="id" value={st.id} />
                      <button className="secondary">Έχω χάρτινο έντυπο</button>
                    </form>
                  )}
                </div>
              );
            })()}
            {consentReady && <ParentLink id={st.id} />}
            <details>
              <summary className="muted">Αλλαγή μαθημάτων</summary>
              <form action={updateEnrollments}>
                <input type="hidden" name="id" value={st.id} />
                {Object.entries(LEVELS).map(([lvl, label]) => {
                  const list = courses.filter((c) => c.level === lvl);
                  if (!list.length) return null;
                  return (
                    <div key={lvl}>
                      <h3>{label}</h3>
                      <div className="checks">
                        {list.map((c) => (
                          <label key={c.id}>
                            <input type="checkbox" name="courses" value={c.id} defaultChecked={enrolled.has(c.id)} /> {c.name}
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
                <p><button className="secondary">Αποθήκευση μαθημάτων</button></p>
              </form>
            </details>
            <div className="row" style={{ marginTop: 10 }}>
              <a className="btn" href={`/admin/board/${st.id}`}>Πίνακας μαθήματος</a>
              <RegenerateKey id={st.id} />
              <form action={setActive}>
                <input type="hidden" name="id" value={st.id} />
                <input type="hidden" name="active" value={st.active ? "false" : "true"} />
                <button className={st.active ? "danger" : "secondary"}>{st.active ? "Απενεργοποίηση" : "Ενεργοποίηση"}</button>
              </form>
              {!st.active && (
                <form action={deleteStudent}>
                  <input type="hidden" name="id" value={st.id} />
                  <ConfirmButton message={`Οριστική διαγραφή του ${st.alias} και όλων των στοιχείων του (εγγραφές, παραδόσεις, αρχεία); Δεν αναιρείται.`}>Οριστική διαγραφή</ConfirmButton>
                </form>
              )}
            </div>
          </div>
        );
      })}

      <h2>Υλικό</h2>
      <div className="card">
        {materials?.length ? (
          <table>
            <tbody>
              {materials.map((m) => (
                <tr key={m.id}>
                  <td>
                    <a href={`/me/file/${m.id}`} target="_blank">{m.title}</a>
                    {(() => {
                      const ids = assignedTo.get(m.id) ?? [];
                      const names = ids.map((x) => students.find((st) => st.id === x)?.alias).filter(Boolean);
                      const libCount = m.is_library && m.course_id ? students.filter((st) => st.enrollments.some((e) => e.course_id === m.course_id)).length : 0;
                      const nobody = !names.length && !libCount;
                      return (
                        <details style={{ marginTop: 4 }}>
                          <summary className={nobody ? "error" : "muted"} style={{ cursor: "pointer", fontSize: 13 }}>
                            {nobody
                              ? "⚠️ Δεν το βλέπει κανείς — πάτα για να διαλέξεις"
                              : `Το βλέπουν: ${[m.is_library ? `βιβλιοθήκη (${libCount} μαθητ${libCount === 1 ? "ής" : "ές"})` : "", ...names].filter(Boolean).join(", ")}`}
                          </summary>
                          <form action={updateMaterialAccess} style={{ marginTop: 6 }}>
                            <input type="hidden" name="id" value={m.id} />
                            {m.course_id && (
                              <label className="row" style={{ color: "var(--ink)" }}>
                                <input type="checkbox" name="library" defaultChecked={m.is_library} /> Στη βιβλιοθήκη του μαθήματος
                              </label>
                            )}
                            <div className="checks">
                              {students.filter((st) => st.active).map((st) => (
                                <label key={st.id}>
                                  <input type="checkbox" name="students" value={st.id} defaultChecked={ids.includes(st.id)} /> {st.alias}
                                </label>
                              ))}
                            </div>
                            <button type="submit" style={{ marginTop: 6 }}>Αποθήκευση</button>
                          </form>
                        </details>
                      );
                    })()}
                  </td>
                  <td><span className="tag">{KIND_LABELS[m.kind] ?? m.kind}</span></td>
                  <td className="muted">{m.course_id ? courseName.get(m.course_id) ?? "—" : "—"}{m.is_library ? " · βιβλιοθήκη" : ""}</td>
                  <td>
                    <form action={deleteMaterial}>
                      <input type="hidden" name="id" value={m.id} />
                      <ConfirmButton message="Οριστική διαγραφή αυτού του αρχείου;">Διαγραφή</ConfirmButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">Δεν έχει ανέβει υλικό ακόμα.</p>
        )}
      </div>
    </>
  );
}
