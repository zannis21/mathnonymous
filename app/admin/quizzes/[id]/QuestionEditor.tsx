"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveQuestions } from "../actions";

const EXAMPLE = `Q: Ποια είναι η παράγωγος της $x^2$;
- $x$
* $2x$
- $x^2/2$
E: Κανόνας δύναμης: $(x^n)' = nx^{n-1}$.

Q: Κάθε παραγωγίσιμη συνάρτηση είναι συνεχής.
* Σωστό
- Λάθος`;

export default function QuestionEditor({ quizId, current }: { quizId: string; current: string }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [status, setStatus] = useState<{ msg: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(mode: "append" | "replace") {
    if (mode === "replace" && !confirm("Αντικατάσταση ΟΛΩΝ των ερωτήσεων; Τα στατιστικά ανά ερώτηση των παλιών θα χαθούν.")) return;
    setBusy(true);
    const res = await saveQuestions(quizId, text, mode);
    setBusy(false);
    if (res.error) return setStatus({ msg: res.error });
    setStatus({ msg: `Αποθηκεύτηκαν ${res.count} ερωτήσεις ✓`, ok: true });
    setText("");
    router.refresh();
  }

  return (
    <div className="card">
      <p className="muted" style={{ marginTop: 0 }}>
        Κάθε ερώτηση ξεκινά με <code>Q:</code>. Οι επιλογές με <code>-</code>, η σωστή με <code>*</code>. Προαιρετική εξήγηση με <code>E:</code>.
        Μαθηματικά με <code>$...$</code>.
      </p>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={12}
        placeholder={EXAMPLE}
        style={{ width: "100%", padding: 10, fontSize: 15, fontFamily: "ui-monospace, monospace", borderRadius: 8, border: "1px solid var(--line)" }}
      />
      {status && <p className={status.ok ? "success" : "error"} style={{ whiteSpace: "pre-wrap" }}>{status.msg}</p>}
      <p className="row">
        <button type="button" disabled={busy || !text.trim()} onClick={() => save("append")}>Προσθήκη ερωτήσεων</button>
        {current && (
          <>
            <button type="button" className="secondary" disabled={busy} onClick={() => { setText(current); setStatus(null); }}>
              Φόρτωσε τις υπάρχουσες για επεξεργασία
            </button>
            <button type="button" className="danger" disabled={busy || !text.trim()} onClick={() => save("replace")}>Αντικατάσταση όλων</button>
          </>
        )}
      </p>
    </div>
  );
}
