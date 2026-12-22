"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { studentConsent } from "../../consent/actions";

export default function StudentConsent() {
  const router = useRouter();
  const [checked, setChecked] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const res = await studentConsent(checked);
        setBusy(false);
        if (res.error) setErr(res.error);
        else router.push("/me");
      }}
    >
      <label className="row" style={{ color: "var(--ink)", alignItems: "flex-start" }}>
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} style={{ marginTop: 4 }} />
        <span>Διάβασα την ενημέρωση, είμαι 15 ετών ή μεγαλύτερος/-η και αποδέχομαι τη χρήση της πλατφόρμας με αυτούς τους όρους.</span>
      </label>
      {err && <p className="error">{err}</p>}
      <p><button disabled={busy}>{busy ? "Περίμενε…" : "Αποδέχομαι"}</button></p>
    </form>
  );
}
