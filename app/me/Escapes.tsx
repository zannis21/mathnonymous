import { fmtDuration, getProgress, listRooms, timeIsUp } from "@/lib/escape";

export default async function Escapes({ studentId, courseIds }: { studentId: string; courseIds: string[] }) {
  if (!courseIds.length) return null;
  const rooms = (await listRooms().catch(() => [])).filter((r) => r.published && r.course_id && courseIds.includes(r.course_id) && r.stages.length);
  if (!rooms.length) return null;
  const progress = await Promise.all(rooms.map((r) => getProgress(r.id, studentId)));

  return (
    <>
      <h2>🔐 Escape rooms</h2>
      <div className="card">
        <ul className="list">
          {rooms.map((r, i) => {
            const p = progress[i];
            return (
              <li key={r.id}>
                <span>
                  <a href={`/me/escape/${r.id}`}>{r.title}</a>
                  <span className="muted"> · {r.stages.length} δωμάτια{r.time_limit ? ` · ${r.time_limit}′` : ""}</span>
                </span>
                {p?.best_ms != null ? (
                  <span className="tag" style={{ background: "var(--ok-bg)", color: "var(--ok)" }}>Καλύτερος χρόνος {fmtDuration(p.best_ms)}</span>
                ) : p && !p.finished_at && !timeIsUp(r, p) ? (
                  <span className="tag">Δωμάτιο {p.stage + 1}/{r.stages.length}</span>
                ) : (
                  <span className="muted">{p ? "Ξαναδοκίμασε" : "Νέο!"}</span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
