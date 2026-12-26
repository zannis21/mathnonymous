"use client";

import { useActionState, useState } from "react";
import { regenerateKey, showKey } from "./actions";
import KeyCard from "./KeyCard";

// Permanent key/QR per student: "Κλειδί / QR" only shows it; replacing it is a separate, confirmed action.
export default function RegenerateKey({ id }: { id: string }) {
  const [shown, showAction, showing] = useActionState(showKey, undefined);
  const [replaced, replaceAction, replacing] = useActionState(regenerateKey, undefined);
  const [open, setOpen] = useState(false);
  const legacy = shown?.error === "LEGACY" && !replaced?.ok;
  const state = replaced?.ok ? replaced : shown;

  return (
    <>
      <form action={showAction} onSubmit={() => setOpen(true)}>
        <input type="hidden" name="id" value={id} />
        <button className="secondary" disabled={showing}>Κλειδί / QR</button>
      </form>
      {open && (
        <div style={{ flexBasis: "100%" }}>
          {legacy && (
            <div className="card">
              <p style={{ marginTop: 0 }}>
                Αυτός ο μαθητής έχει παλιό κλειδί, που δεν μπορεί να ξαναεμφανιστεί. Φτιάξε μόνιμο κλειδί μία φορά
                και δώσε στον μαθητή το νέο QR. Από εκεί και πέρα δεν θα αλλάζει.
              </p>
              <ReplaceForm id={id} action={replaceAction} pending={replacing} label="Φτιάξε μόνιμο κλειδί"
                message="Το παλιό κλειδί/QR θα σταματήσει να δουλεύει και ο μαθητής θα πάρει το νέο, μόνιμο. Συνέχεια;" />
            </div>
          )}
          {shown?.error && shown.error !== "LEGACY" && <p className="error">{shown.error}</p>}
          {replaced?.error && <p className="error">{replaced.error}</p>}
          {!legacy && <KeyCard state={state} />}
          {!legacy && state?.ok && (
            <p className="noprint">
              <ReplaceForm id={id} action={replaceAction} pending={replacing} label="Αλλαγή κλειδιού (μόνο αν χάθηκε)"
                message="Νέο κλειδί; Το τωρινό κλειδί και QR θα σταματήσουν να δουλεύουν." small />
            </p>
          )}
          <p className="noprint"><button type="button" className="secondary" onClick={() => setOpen(false)}>Κλείσιμο</button></p>
        </div>
      )}
    </>
  );
}

function ReplaceForm({ id, action, pending, label, message, small }: {
  id: string; action: (f: FormData) => void; pending: boolean; label: string; message: string; small?: boolean;
}) {
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(message)) e.preventDefault(); }} style={{ display: "inline" }}>
      <input type="hidden" name="id" value={id} />
      <button className={small ? "secondary" : ""} disabled={pending} style={small ? { fontSize: 13 } : undefined}>{label}</button>
    </form>
  );
}
