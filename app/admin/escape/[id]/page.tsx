import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { renderMath } from "@/lib/math";
import { fmtDuration, getRoom, listProgress } from "@/lib/escape";
import ConfirmButton from "../../ConfirmButton";
import EscapeEditor from "./EscapeEditor";
import { removeRoom } from "../actions";

export const dynamic = "force-dynamic";

const KIND = { code: "Κωδικός", mc: "Πολλαπλή επιλογή", tf: "Σωστό / Λάθος" } as const;

export default async function EscapeRoomAdmin({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdmin())) redirect("/admin");
  const { id } = await params;
  const room = await getRoom(id);
  if (!room) notFound();
  const s = db();
  const [{ data: courses }, progress] = await Promise.all([
    s.from("courses").select("id, name").eq("active", true).order("sort_order"),
    listProgress(id),
  ]);
  const { data: studs } = progress.length
    ? await s.from("students").select("id, alias").in("id", progress.map((p) => p.studentId))
    : { data: [] };
  const alias = new Map((studs ?? []).map((x: { id: string; alias: string }) => [x.id, x.alias]));
  const total = room.stages.length;

  return (
    <>
      <p><a href="/admin/escape">← Escape rooms</a></p>
      <h1>{room.title}</h1>

      <EscapeEditor
        id={room.id}
        title={room.title}
        courseId={room.course_id}
        published={room.published}
        timeLimit={room.time_limit}
        source={room.source}
        courses={(courses ?? []) as { id: string; name: string }[]}
      />

      <h2>Αποτελέσματα</h2>
      <div className="card">
        {progress.length ? (
          <ul className="list">
            {progress
              .sort((a, b) => (a.progress.best_ms ?? Infinity) - (b.progress.best_ms ?? Infinity))
              .map(({ studentId, progress: p }) => (
                <li key={studentId}>
                  <span>{alias.get(studentId) ?? "(διαγραμμένος)"}</span>
                  <span className="row">
                    {p.best_ms !== null && <span className="tag" style={{ background: "#e6f4ec", color: "var(--ok)" }}>Δραπέτευσε σε {fmtDuration(p.best_ms)}</span>}
                    {!p.finished_at && <span className="muted">Τώρα στο δωμάτιο {Math.min(p.stage + 1, total)}/{total}</span>}
                    <span className="muted">{p.wrong} λάθη · {p.attempts} {p.attempts === 1 ? "προσπάθεια" : "προσπάθειες"}</span>
                  </span>
                </li>
              ))}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0 }}>Κανείς δεν έχει παίξει ακόμα.</p>
        )}
      </div>

      <h2>Προεπισκόπηση ({total} δωμάτια)</h2>
      {room.intro && <div className="card" dangerouslySetInnerHTML={{ __html: renderMath(room.intro) }} />}
      {room.stages.map((st, i) => (
        <div className="card" key={i}>
          <p style={{ marginTop: 0 }}><b>{i + 1}. {st.title}</b> <span className="tag">{KIND[st.kind]}</span></p>
          {st.story && <p className="muted" dangerouslySetInnerHTML={{ __html: renderMath(st.story) }} />}
          <p dangerouslySetInnerHTML={{ __html: renderMath(st.prompt) }} />
          {st.kind === "code" && <p className="success">Κωδικός: {st.answers.join(" ή ")}</p>}
          {st.kind === "mc" && (
            <ul>{st.options.map((o, j) => <li key={j}><span dangerouslySetInnerHTML={{ __html: renderMath(o) }} />{j === st.correct ? " ✓" : ""}</li>)}</ul>
          )}
          {st.kind === "tf" && (
            <ul>{st.statements.map((x, j) => <li key={j}><span dangerouslySetInnerHTML={{ __html: renderMath(x.text) }} /> — <b>{x.value ? "Σ" : "Λ"}</b></li>)}</ul>
          )}
          {st.explanation && <p className="muted" dangerouslySetInnerHTML={{ __html: renderMath(st.explanation) }} />}
        </div>
      ))}
      {room.ending && <div className="card" dangerouslySetInnerHTML={{ __html: renderMath(room.ending) }} />}

      <form action={removeRoom}>
        <input type="hidden" name="id" value={room.id} />
        <ConfirmButton message={`Διαγραφή του «${room.title}» και όλων των αποτελεσμάτων; Δεν αναιρείται.`}>Διαγραφή escape room</ConfirmButton>
      </form>
    </>
  );
}
