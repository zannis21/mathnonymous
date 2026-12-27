import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { listRooms } from "@/lib/escape";
import { ESCAPE_TEMPLATES } from "@/lib/escapeTemplates";
import { createRoom } from "./actions";

export const dynamic = "force-dynamic";

export default async function EscapeRoomsPage() {
  if (!(await isAdmin())) redirect("/admin");
  const [rooms, { data: courses }] = await Promise.all([
    listRooms(),
    db().from("courses").select("id, name").eq("active", true).order("sort_order"),
  ]);
  const name = new Map((courses ?? []).map((c: { id: string; name: string }) => [c.id, c.name]));

  return (
    <>
      <p><a href="/admin">← Διαχείριση</a></p>
      <h1>Escape rooms</h1>
      <p className="muted">Ο μαθητής περνάει από δωμάτιο σε δωμάτιο λύνοντας γρίφους (ασκήσεις ή θεωρία), με χρονόμετρο.</p>

      <form action={createRoom} className="card">
        <div className="row">
          <div style={{ flex: 2, minWidth: 220 }}>
            <label htmlFor="title">Νέο escape room</label>
            <input id="title" name="title" type="text" placeholder="π.χ. Το κάστρο των εξισώσεων" />
          </div>
          <div style={{ flex: 2, minWidth: 220 }}>
            <label htmlFor="course">Μάθημα</label>
            <select id="course" name="course" defaultValue="">
              <option value="">— Χωρίς μάθημα —</option>
              {(courses ?? []).map((c: { id: string; name: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div style={{ flex: 2, minWidth: 220 }}>
            <label htmlFor="template">Ξεκίνα από</label>
            <select id="template" name="template" defaultValue="">
              <option value="">Κενό</option>
              {ESCAPE_TEMPLATES.map((t) => <option key={t.key} value={t.key}>Παράδειγμα: {t.title} (Γ΄ Γυμνασίου)</option>)}
            </select>
          </div>
        </div>
        <p><button>Δημιουργία</button></p>
      </form>

      <div className="card">
        {rooms.length ? (
          <ul className="list">
            {rooms.map((r) => (
              <li key={r.id}>
                <span>
                  <a href={`/admin/escape/${r.id}`}>{r.title}</a>
                  <span className="muted"> · {r.course_id ? name.get(r.course_id) ?? "—" : "—"} · {r.stages.length} δωμάτια{r.time_limit ? ` · ${r.time_limit}′` : ""}</span>
                </span>
                <span className="tag" style={r.published ? undefined : { background: "var(--soft)", color: "var(--muted)" }}>
                  {r.published ? "Δημοσιευμένο" : "Πρόχειρο"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ margin: 0 }}>Δεν υπάρχουν escape rooms ακόμα. Δοκίμασε το έτοιμο παράδειγμα «Galois Room» (Γ΄ Γυμνασίου).</p>
        )}
      </div>
    </>
  );
}
