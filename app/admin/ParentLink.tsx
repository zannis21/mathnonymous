"use client";

import { useActionState } from "react";
import { parentConsentLink } from "./actions";

export default function ParentLink({ id }: { id: string }) {
  const [state, action, pending] = useActionState(parentConsentLink, undefined);
  return (
    <div>
      <form action={action}>
        <input type="hidden" name="id" value={id} />
        <button className="secondary" disabled={pending}>Σύνδεσμος για τον γονέα</button>
      </form>
      {state?.error && <p className="error">{state.error}</p>}
      {state?.ok && (
        <div className="card">
          <p className="muted" style={{ marginTop: 0 }}>Στείλε αυτόν τον σύνδεσμο στον γονέα (Viber, SMS, email) ή δείξε του το QR.</p>
          <div className="row" style={{ alignItems: "flex-start", gap: 16 }}>
            <div className="qr" dangerouslySetInnerHTML={{ __html: state.qr ?? "" }} />
            <div style={{ flex: 1, minWidth: 200 }}>
              <p style={{ wordBreak: "break-all" }}>{state.url}</p>
              <button type="button" className="secondary" onClick={() => navigator.clipboard.writeText(state.url!)}>Αντιγραφή συνδέσμου</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
