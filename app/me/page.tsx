import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { currentStudentId } from "@/lib/session";
import { KIND_LABELS } from "@/lib/labels";
import { logout } from "../actions";
import Assignments from "./Assignments";
import Quizzes from "./Quizzes";
import Escapes from "./Escapes";
import { fmtDateTime } from "@/lib/time";
import { requireConsent } from "@/lib/consent";

export const dynamic = "force-dynamic";

type Material = { id: string; title: string; kind: string; course_id: string | null; created_at: string };
type Course = { id: string; name: string; sort_order: number };

function one<T>(x: T | T[] | null): T | null {
  return Array.isArray(x) ? x[0] ?? null : x;
}

export default async function MyPage() {
  const id = await currentStudentId();
  if (!id) redirect("/");
  const s = db();

  const { data: student, error } = await s.from("students").select("alias, active").eq("id", id).maybeSingle();
  if (error) throw new Error(`Database error: ${error.message}`); // show the real problem instead of looping
  if (!student?.active) redirect("/logout"); // clears the stale session, then goes to the login page
  await requireConsent(id);

  const { data: nextRaw } = await s
    .from("lesson_slots")
    .select("starts_at, location")
    .eq("student_id", id)
    .gt("starts_at", new Date().toISOString())
    .order("starts_at")
    .limit(1);
  const next = (nextRaw ?? [])[0] as { starts_at: string; location: string | null } | undefined;

  const { data: enr } = await s.from("enrollments").select("courses(id, name, sort_order)").eq("student_id", id);
  const courses: Course[] = (enr ?? [])
    .map((e: { courses: Course | Course[] | null }) => one(e.courses))
    .filter((c): c is Course => !!c)
    .sort((a, b) => a.sort_order - b.sort_order);

  const { data: mineRaw, error: mineErr } = await s
    .from("student_materials")
    .select("lesson_date, materials(id, title, kind, course_id, created_at)")
    .eq("student_id", id)
    .order("lesson_date", { ascending: false });
  if (mineErr) throw new Error(`Database error: ${mineErr.message}`);
  const mine = (mineRaw ?? [])
    .map((r: { lesson_date: string; materials: Material | Material[] | null }) => ({ date: r.lesson_date, m: one(r.materials) }))
    .filter((r): r is { date: string; m: Material } => !!r.m);

  const courseIds = courses.map((c) => c.id);
  const { data: libRaw, error: libErr } = courseIds.length
    ? await s
        .from("materials")
        .select("id, title, kind, course_id, created_at")
        .eq("is_library", true)
        .in("course_id", courseIds)
        .order("created_at", { ascending: false })
    : { data: [] as Material[], error: null };
  if (libErr) throw new Error(`Database error: ${libErr.message}`);
  const library = (libRaw ?? []) as Material[];

  // Also show courses of materials assigned directly to the student, even if not enrolled.
  const extraIds = [...new Set(mine.map((r) => r.m.course_id).filter((c): c is string => !!c && !courseIds.includes(c)))];
  const { data: extraRaw } = extraIds.length
    ? await s.from("courses").select("id, name, sort_order").in("id", extraIds)
    : { data: [] as Course[] };
  const extra = ((extraRaw ?? []) as Course[]).sort((a, b) => a.sort_order - b.sort_order);

  const sections = [
    ...courses.map((c) => ({ key: c.id, name: c.name })),
    ...extra.map((c) => ({ key: c.id, name: c.name })),
    { key: "none", name: "Γενικά" },
  ];

  return (
    <>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h1>Γεια σου, {student.alias}</h1>
        <form action={logout}><button className="secondary">Έξοδος</button></form>
      </div>

      <section className="card row" style={{ justifyContent: "space-between" }}>
        <span>
          {next ? (
            <>Επόμενο μάθημα: <b>{fmtDateTime(next.starts_at)}</b>{next.location ? <span className="muted"> · {next.location}</span> : null}</>
          ) : (
            <span className="muted">Δεν έχεις κλείσει επόμενο μάθημα.</span>
          )}
        </span>
        <span className="row">
          <a className="btn" href="/me/board" style={{ background: "var(--card)", color: "var(--accent)" }}>Πίνακας μαθήματος</a>
          <a className="btn" href="/me/book">Κλείσε μάθημα</a>
        </span>
      </section>

      <Assignments studentId={id} />

      <Quizzes studentId={id} courseIds={courseIds} />
      <Escapes studentId={id} courseIds={courseIds} />

      {courses.length === 0 && mine.length === 0 && (
        <p className="card muted">Δεν υπάρχει ακόμα υλικό. Θα εμφανιστεί εδώ μόλις ανέβει.</p>
      )}

      {sections.map((sec) => {
        const lessons = mine.filter((r) => (r.m.course_id ?? "none") === sec.key);
        const lib = library.filter((m) => (m.course_id ?? "none") === sec.key);
        if (!lessons.length && !lib.length && sec.key === "none") return null;
        return (
          <section key={sec.key} className="card">
            <h2 style={{ marginTop: 0 }}>{sec.name}</h2>
            <h3>Τα μαθήματά μου</h3>
            {lessons.length ? (
              <ul className="list">
                {lessons.map(({ date, m }) => (
                  <li key={m.id}>
                    <a href={`/me/file/${m.id}`} target="_blank">{m.title}</a>
                    <span className="row">
                      <span className="tag">{KIND_LABELS[m.kind] ?? m.kind}</span>
                      <span className="muted">{new Date(date).toLocaleDateString("el-GR")}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Τίποτα ακόμα.</p>
            )}
            <h3>Βιβλιοθήκη</h3>
            {lib.length ? (
              <ul className="list">
                {lib.map((m) => (
                  <li key={m.id}>
                    <a href={`/me/file/${m.id}`} target="_blank">{m.title}</a>
                    <span className="tag">{KIND_LABELS[m.kind] ?? m.kind}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Τίποτα ακόμα.</p>
            )}
          </section>
        );
      })}

    </>
  );
}
