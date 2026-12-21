import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { dayKey, fmtDay, fmtTime, todayAthens } from "@/lib/time";
import ConfirmButton from "../ConfirmButton";
import SlotForm from "./SlotForm";
import NotifySetup from "./NotifySetup";
import { adminCancelBooking, deleteSlot } from "./actions";

export const dynamic = "force-dynamic";

type Slot = {
  id: string;
  starts_at: string;
  duration_min: number;
  location: string | null;
  student_note: string | null;
  students: { alias: string } | { alias: string }[] | null;
};

export default async function SchedulePage() {
  if (!(await isAdmin())) redirect("/admin");

  const since = new Date(Date.now() - 2 * 3600_000).toISOString();
  const { data, error } = await db()
    .from("lesson_slots")
    .select("id, starts_at, duration_min, location, student_note, students(alias)")
    .gte("starts_at", since)
    .order("starts_at")
    .limit(400);
  const slots = (data ?? []) as Slot[];

  const days = new Map<string, Slot[]>();
  for (const s of slots) {
    const k = dayKey(s.starts_at);
    days.set(k, [...(days.get(k) ?? []), s]);
  }
  const alias = (s: Slot) => (Array.isArray(s.students) ? s.students[0]?.alias : s.students?.alias) ?? null;
  const booked = slots.filter((s) => alias(s)).length;

  return (
    <>
      <p><a href="/admin">← Διαχείριση</a></p>
      <h1>Πρόγραμμα μαθημάτων</h1>
      {error && <p className="error">Σφάλμα βάσης: {error.message} (έτρεξες το migration-004.sql;)</p>}

      <h2>Άνοιγμα διαθέσιμων ωρών</h2>
      <SlotForm today={todayAthens()} />

      <h2>Επόμενες ώρες <span className="muted">({booked} κλεισμένες · {slots.length - booked} ελεύθερες)</span></h2>
      {!slots.length && <p className="muted">Δεν έχεις ανοιχτές ώρες.</p>}
      {[...days].map(([k, list]) => (
        <div key={k} className="card">
          <h3 style={{ marginTop: 0, textTransform: "capitalize" }}>{fmtDay(list[0].starts_at)}</h3>
          <ul className="list">
            {list.map((s) => {
              const who = alias(s);
              return (
                <li key={s.id}>
                  <span>
                    <b>{fmtTime(s.starts_at)}</b> <span className="muted">· {s.duration_min}′{s.location ? ` · ${s.location}` : ""}</span>
                    {who ? (
                      <>
                        {" "}— <span className="tag">{who}</span>
                        {s.student_note && <span className="muted"> «{s.student_note}»</span>}
                      </>
                    ) : (
                      <span className="muted"> — ελεύθερη</span>
                    )}
                  </span>
                  {who ? (
                    <form action={adminCancelBooking}>
                      <input type="hidden" name="id" value={s.id} />
                      <ConfirmButton message={`Ακύρωση της κράτησης του ${who}; Η ώρα θα ξαναγίνει ελεύθερη.`} className="secondary">Ακύρωση κράτησης</ConfirmButton>
                    </form>
                  ) : (
                    <form action={deleteSlot}>
                      <input type="hidden" name="id" value={s.id} />
                      <button className="danger">Κλείσιμο ώρας</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <h2>Ειδοποιήσεις</h2>
      <NotifySetup />
    </>
  );
}
