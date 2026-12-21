"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { bookSlot, cancelMyBooking } from "./actions";

type Day = { key: string; label: string; slots: { id: string; time: string; info: string }[] };

export function SlotPicker({ days }: { days: Day[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<{ id: string; label: string } | null>(null);
  const [note, setNote] = useState("");
  const [status, setStatus] = useState<{ msg: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function confirmBooking() {
    if (!picked) return;
    setBusy(true);
    const res = await bookSlot(picked.id, note);
    setBusy(false);
    if (res.error) {
      setStatus({ msg: res.error });
      router.refresh();
      return;
    }
    setStatus({ msg: `Κλείστηκε: ${picked.label} ✓`, ok: true });
    setPicked(null);
    setNote("");
    router.refresh();
  }

  if (!days.length) return <p className="card muted">Δεν υπάρχουν ελεύθερες ώρες αυτή τη στιγμή. Ξαναδές σύντομα.</p>;

  return (
    <>
      {status && <p className={`card ${status.ok ? "success" : "error"}`}>{status.msg}</p>}
      {picked && (
        <div className="card" style={{ borderColor: "var(--accent)", position: "sticky", top: 8, zIndex: 1 }}>
          <p style={{ marginTop: 0 }}>Κράτηση για <b>{picked.label}</b>;</p>
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Τι θέλεις να κάνουμε; (προαιρετικό)" />
          <p className="row">
            <button onClick={confirmBooking} disabled={busy}>{busy ? "Περίμενε…" : "Επιβεβαίωση"}</button>
            <button className="secondary" onClick={() => setPicked(null)} disabled={busy}>Άκυρο</button>
          </p>
        </div>
      )}
      {days.map((d) => (
        <div key={d.key} className="card">
          <h3 style={{ marginTop: 0, textTransform: "capitalize" }}>{d.label}</h3>
          <div className="row">
            {d.slots.map((s) => (
              <button
                key={s.id}
                className={picked?.id === s.id ? "" : "secondary"}
                onClick={() => {
                  setStatus(null);
                  setPicked({ id: s.id, label: `${d.label} ${s.time}` });
                }}
                title={s.info}
              >
                {s.time}
              </button>
            ))}
          </div>
          {d.slots.some((s) => s.info) && <p className="muted" style={{ marginBottom: 0 }}>{[...new Set(d.slots.map((s) => s.info).filter(Boolean))].join(" · ")}</p>}
        </div>
      ))}
    </>
  );
}

export function CancelButton({ slotId, label }: { slotId: string; label: string }) {
  const router = useRouter();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <span>
      <button
        className="danger"
        disabled={busy}
        onClick={async () => {
          if (!confirm(`Ακύρωση του μαθήματος ${label};`)) return;
          setBusy(true);
          const res = await cancelMyBooking(slotId);
          setBusy(false);
          if (res.error) setErr(res.error);
          else router.refresh();
        }}
      >
        Ακύρωση
      </button>
      {err && <span className="error"> {err}</span>}
    </span>
  );
}
