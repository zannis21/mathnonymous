"use client";

import type { ActionState } from "@/lib/labels";

// Shows a student's permanent key with its QR (re-derived on demand; never stored in readable form).
export default function KeyCard({ state }: { state: ActionState }) {
  if (!state?.ok || !state.key) return null;
  return (
    <div className="card" style={{ borderColor: "var(--ok)" }}>
      <p className="success" style={{ marginTop: 0 }}>Μόνιμο κλειδί για <b>{state.alias}</b>. Δεν αλλάζει, μπορείς να το ξαναδείς όποτε θέλεις.</p>
      <div className="row" style={{ alignItems: "flex-start", gap: 20 }}>
        <div className="qr" dangerouslySetInnerHTML={{ __html: state.qr ?? "" }} />
        <div>
          <div className="keybox">{state.key}</div>
          <p className="muted" style={{ wordBreak: "break-all" }}>{state.url}</p>
          <p className="noprint row">
            <button type="button" className="secondary" onClick={() => navigator.clipboard.writeText(state.key!)}>Αντιγραφή κλειδιού</button>
            <button type="button" className="secondary" onClick={() => window.print()}>Εκτύπωση</button>
          </p>
        </div>
      </div>
    </div>
  );
}
