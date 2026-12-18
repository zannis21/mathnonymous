"use client";

import { useActionState } from "react";
import { regenerateKey } from "./actions";
import KeyCard from "./KeyCard";

export default function RegenerateKey({ id }: { id: string }) {
  const [state, action, pending] = useActionState(regenerateKey, undefined);
  return (
    <>
      <form
        action={action}
        onSubmit={(e) => {
          if (!confirm("Νέο κλειδί; Το παλιό κλειδί και το παλιό QR θα σταματήσουν να δουλεύουν.")) e.preventDefault();
        }}
      >
        <input type="hidden" name="id" value={id} />
        <button className="secondary" disabled={pending}>Νέο κλειδί/QR</button>
      </form>
      {state?.error && <p className="error">{state.error}</p>}
      <KeyCard state={state} />
    </>
  );
}
