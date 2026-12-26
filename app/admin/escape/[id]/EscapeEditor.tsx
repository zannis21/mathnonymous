"use client";

import { useActionState, useTransition } from "react";
import { updateRoom, type SaveState } from "../actions";

type Props = {
  id: string;
  title: string;
  courseId: string | null;
  published: boolean;
  timeLimit: number;
  source: string;
  courses: { id: string; name: string }[];
};

const HELP = `Κείμενο πριν από το πρώτο «==» = εισαγωγή (η ιστορία).
ΤΕΛΟΣ: …                  = τι βλέπει όταν δραπετεύσει

== Τίτλος δωματίου        = νέο δωμάτιο
Ιστορία (προαιρετικά)
Q: ο γρίφος, με μαθηματικά $...$
και ένα από τα τρία:
  ΚΩΔΙΚΟΣ: 45             (δεκτά και 45,0 ή 90/2 · πολλές σωστές με |)
  - λάθος / * σωστή       (πολλαπλή επιλογή)
  Σ: σωστή πρόταση / Λ: λάθος πρόταση
E: εξήγηση (προαιρετικά, φαίνεται όταν ανοίξει η πόρτα)`;

export default function EscapeEditor(p: Props) {
  const [state, action, saving] = useActionState<SaveState, FormData>(updateRoom, undefined);
  const [submitting, startTransition] = useTransition();
  const pending = saving || submitting;
  return (
    // Submitted by hand so the form keeps what the teacher typed (no automatic reset after saving or on errors).
    <form
      className="card"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      <input type="hidden" name="id" value={p.id} />
      <label htmlFor="title">Τίτλος</label>
      <input id="title" name="title" type="text" defaultValue={p.title} />
      <div className="row">
        <div style={{ flex: 3, minWidth: 220 }}>
          <label htmlFor="course">Μάθημα (το βλέπουν όσοι είναι γραμμένοι σε αυτό)</label>
          <select id="course" name="course" defaultValue={p.courseId ?? ""}>
            <option value="">— Χωρίς μάθημα —</option>
            {p.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div style={{ flex: 1, minWidth: 140 }}>
          <label htmlFor="time_limit">Χρόνος (λεπτά, 0 = χωρίς)</label>
          <input id="time_limit" name="time_limit" type="number" min={0} max={240} defaultValue={p.timeLimit} />
        </div>
      </div>
      <label htmlFor="source">Δωμάτια και γρίφοι</label>
      <textarea id="source" name="source" rows={22} defaultValue={p.source} style={{ width: "100%", boxSizing: "border-box", fontFamily: "ui-monospace, monospace", fontSize: 14 }} />
      <details>
        <summary className="muted">Πώς γράφω τους γρίφους</summary>
        <pre className="muted" style={{ whiteSpace: "pre-wrap" }}>{HELP}</pre>
      </details>
      <label className="row" style={{ marginTop: 10 }}>
        <input type="checkbox" name="published" defaultChecked={p.published} /> Δημοσιευμένο (το βλέπουν οι μαθητές)
      </label>
      {state?.error && <p className="error" style={{ whiteSpace: "pre-wrap" }}>{state.error}</p>}
      {state?.ok && <p className="success">Αποθηκεύτηκε ✓ ({state.stages} δωμάτια)</p>}
      <p><button disabled={pending}>Αποθήκευση</button></p>
    </form>
  );
}
