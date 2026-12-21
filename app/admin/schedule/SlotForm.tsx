"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { WEEKDAYS } from "@/lib/time";
import { createSlots } from "./actions";

export default function SlotForm({ today }: { today: string }) {
  const router = useRouter();
  const [status, setStatus] = useState<{ msg: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const res = await createSlots({
      from: String(f.get("from") ?? ""),
      to: String(f.get("to") ?? ""),
      weekdays: f.getAll("wd").map(Number),
      times: String(f.get("times") ?? ""),
      duration: Number(f.get("duration") || 60),
      location: String(f.get("location") ?? ""),
    });
    setBusy(false);
    if (res.error) return setStatus({ msg: res.error });
    setStatus({ msg: `Άνοιξαν ${res.created} ώρες ✓ (όσες υπήρχαν ήδη παραλείφθηκαν)`, ok: true });
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="card">
      <div className="row">
        <div style={{ flex: 1, minWidth: 150 }}>
          <label htmlFor="from">Από</label>
          <input id="from" name="from" type="date" defaultValue={today} required />
        </div>
        <div style={{ flex: 1, minWidth: 150 }}>
          <label htmlFor="to">Έως (κενό = μόνο μία μέρα)</label>
          <input id="to" name="to" type="date" />
        </div>
      </div>
      <label>Ημέρες (μόνο αν έβαλες «έως»)</label>
      <div className="row">
        {WEEKDAYS.map((w) => (
          <label key={w.n} className="row" style={{ color: "var(--ink)", margin: 0 }}>
            <input type="checkbox" name="wd" value={w.n} /> {w.label}
          </label>
        ))}
      </div>
      <label htmlFor="times">Ώρες έναρξης</label>
      <input id="times" name="times" type="text" placeholder="π.χ. 17:00, 18:30" required />
      <div className="row">
        <div style={{ width: 160 }}>
          <label htmlFor="duration">Διάρκεια (λεπτά)</label>
          <input id="duration" name="duration" type="text" inputMode="numeric" defaultValue="60" />
        </div>
        <div style={{ flex: 1, minWidth: 180 }}>
          <label htmlFor="location">Τόπος (προαιρετικό)</label>
          <input id="location" name="location" type="text" placeholder="π.χ. Online / Σπίτι" />
        </div>
      </div>
      {status && <p className={status.ok ? "success" : "error"}>{status.msg}</p>}
      <p><button disabled={busy}>{busy ? "Περίμενε…" : "Άνοιγμα ωρών"}</button></p>
    </form>
  );
}
