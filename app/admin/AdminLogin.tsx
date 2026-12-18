"use client";

import { useActionState } from "react";
import { adminLogin } from "./actions";

export default function AdminLogin() {
  const [state, action, pending] = useActionState(adminLogin, undefined);
  return (
    <form action={action} className="card">
      <label htmlFor="password">Κωδικός διαχειριστή</label>
      <input id="password" name="password" type="password" required />
      {state?.error && <p className="error">{state.error}</p>}
      <p><button disabled={pending}>{pending ? "…" : "Είσοδος"}</button></p>
    </form>
  );
}
