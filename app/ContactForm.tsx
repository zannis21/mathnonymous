"use client";

import { useActionState } from "react";
import { sendContact } from "./contactAction";

export default function ContactForm() {
  const [state, action, pending] = useActionState(sendContact, undefined);
  if (state?.ok) return <p className="card" style={{ color: "var(--ok)" }}>Ευχαριστώ! Το μήνυμα στάλθηκε, θα σου απαντήσω σύντομα. ✓</p>;
  return (
    <form action={action} className="card">
      <div className="grid2">
        <div>
          <label htmlFor="c-name">Όνομα</label>
          <input id="c-name" name="name" required maxLength={80} placeholder="π.χ. Μαρία (μητέρα του Νίκου)" />
        </div>
        <div>
          <label htmlFor="c-reach">Τηλέφωνο ή email</label>
          <input id="c-reach" name="reach" required maxLength={120} />
        </div>
      </div>
      <label htmlFor="c-level">Τάξη / μάθημα</label>
      <input id="c-level" name="level" maxLength={80} placeholder="π.χ. Β΄ Λυκείου, Άλγεβρα" />
      <label htmlFor="c-msg">Μήνυμα (προαιρετικό)</label>
      <textarea id="c-msg" name="message" rows={4} maxLength={1500} style={{ width: "100%", padding: 10 }} />
      <input type="text" name="website" tabIndex={-1} autoComplete="off" style={{ position: "absolute", left: -9999 }} aria-hidden="true" />
      <label className="row" style={{ marginTop: 10 }}>
        <input type="checkbox" name="agree" required /> Συμφωνώ να χρησιμοποιηθούν αυτά τα στοιχεία μόνο για να μου απαντήσετε.
      </label>
      {state?.error && <p className="error">{state.error}</p>}
      <p><button disabled={pending}>{pending ? "Αποστολή…" : "Στείλε μήνυμα"}</button></p>
    </form>
  );
}
