import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { currentStudentId } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { dayKey, fmtDateTime, fmtDay, fmtTime } from "@/lib/time";
import { CANCEL_HOURS, MAX_UPCOMING } from "@/lib/booking";
import { CancelButton, SlotPicker } from "./SlotPicker";
import { requireConsent } from "@/lib/consent";

export const dynamic = "force-dynamic";

type Slot = { id: string; starts_at: string; duration_min: number; location: string | null };

export default async function BookPage() {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) redirect("/logout");
  await requireConsent(sid);

  const s = db();
  const now = new Date();
  const until = new Date(now.getTime() + 42 * 86_400_000).toISOString(); // next 6 weeks

  const [{ data: mineRaw }, { data: freeRaw, error }] = await Promise.all([
    s.from("lesson_slots").select("id, starts_at, duration_min, location").eq("student_id", sid).gt("starts_at", now.toISOString()).order("starts_at"),
    s.from("lesson_slots").select("id, starts_at, duration_min, location").is("student_id", null).gt("starts_at", now.toISOString()).lte("starts_at", until).order("starts_at"),
  ]);
  const mine = (mineRaw ?? []) as Slot[];
  const free = (freeRaw ?? []) as Slot[];

  const days = new Map<string, { key: string; label: string; slots: { id: string; time: string; info: string }[] }>();
  for (const sl of free) {
    const k = dayKey(sl.starts_at);
    if (!days.has(k)) days.set(k, { key: k, label: fmtDay(sl.starts_at), slots: [] });
    days.get(k)!.slots.push({ id: sl.id, time: fmtTime(sl.starts_at), info: [`${sl.duration_min}′`, sl.location].filter(Boolean).join(" · ") });
  }

  return (
    <>
      <p><a href="/me">← Ο χώρος μου</a></p>
      <h1>Κλείσε μάθημα</h1>
      {error && <p className="error">Το πρόγραμμα δεν είναι διαθέσιμο αυτή τη στιγμή.</p>}

      {mine.length > 0 && (
        <>
          <h2>Τα επόμενα μαθήματά μου</h2>
          <div className="card">
            <ul className="list">
              {mine.map((m) => {
                const label = fmtDateTime(m.starts_at);
                const canCancel = new Date(m.starts_at).getTime() - now.getTime() >= CANCEL_HOURS * 3600_000;
                return (
                  <li key={m.id}>
                    <span><b>{label}</b> <span className="muted">· {m.duration_min}′{m.location ? ` · ${m.location}` : ""}</span></span>
                    {canCancel ? <CancelButton slotId={m.id} label={label} /> : <span className="muted">Ακύρωση μόνο με επικοινωνία</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}

      <h2>Ελεύθερες ώρες</h2>
      <p className="muted">
        Πάτα μια ώρα για να την κλείσεις. Ακύρωση έως {CANCEL_HOURS} ώρες πριν. Έως {MAX_UPCOMING} κλεισμένα μαθήματα κάθε φορά.
      </p>
      <SlotPicker days={[...days.values()]} />
    </>
  );
}
