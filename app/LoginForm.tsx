"use client";

import { useActionState } from "react";
import { loginWithKey } from "./actions";

export default function LoginForm({ initialError }: { initialError?: string }) {
  const [state, action, pending] = useActionState(loginWithKey, initialError ? { error: initialError } : undefined);
  return (
    <form action={action} className="card">
      <label htmlFor="key">Το κλειδί πρόσβασής σου</label>
      <input id="key" name="key" type="text" placeholder="XXXX-XXXX-XXXX" autoComplete="off" autoCapitalize="characters" required />
      {state?.error && <p className="error">{state.error}</p>}
      <p><button type="submit" disabled={pending}>{pending ? "Έλεγχος…" : "Είσοδος"}</button></p>
      <p className="muted">Ή σκάναρε το προσωπικό σου QR με την κάμερα του κινητού.</p>
    </form>
  );
}
