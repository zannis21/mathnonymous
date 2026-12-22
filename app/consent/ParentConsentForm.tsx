"use client";

import { useState } from "react";
import { parentConsent } from "./actions";

export default function ParentConsentForm({ token, alias, after }: { token: string; alias: string; after?: string }) {
  const [name, setName] = useState("");
  const [checked, setChecked] = useState(false);
  const [state, setState] = useState<{ error?: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  if (state?.ok) {
    return (
      <div className="card" style={{ borderColor: "var(--ok)" }}>
        <p className="success" style={{ marginTop: 0 }}><b>Ευχαριστούμε! Η συγκατάθεση καταχωρίστηκε.</b></p>
        <p className="muted" style={{ marginBottom: 0 }}>Μπορείτε να την ανακαλέσετε όποτε θέλετε, ενημερώνοντας τον καθηγητή.</p>
        {after && <p><a className="btn" href={after}>Συνέχεια</a></p>}
      </div>
    );
  }

  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setState(await parentConsent(token, name, checked));
        setBusy(false);
      }}
    >
      <label htmlFor="pname">Ονοματεπώνυμο γονέα ή κηδεμόνα</label>
      <input id="pname" type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required />
      <label className="row" style={{ color: "var(--ink)", alignItems: "flex-start", marginTop: 14 }}>
        <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} style={{ marginTop: 4 }} />
        <span>
          Δηλώνω ότι είμαι γονέας ή κηδεμόνας του μαθητή με ψευδώνυμο <b>{alias}</b>, ότι διάβασα την παραπάνω ενημέρωση και ότι
          συναινώ στη χρήση της πλατφόρμας Mathnonymous με αυτούς τους όρους.
        </span>
      </label>
      {state?.error && <p className="error">{state.error}</p>}
      <p><button disabled={busy}>{busy ? "Περίμενε…" : "Συναινώ"}</button></p>
    </form>
  );
}
