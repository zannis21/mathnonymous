"use client";

import { useActionState } from "react";
import { createStudent } from "./actions";
import KeyCard from "./KeyCard";

type Course = { id: string; name: string };

export default function NewStudentForm({ courses }: { courses: Course[] }) {
  const [state, action, pending] = useActionState(createStudent, undefined);
  return (
    <>
      <form action={action} className="card">
        <label htmlFor="alias">Ψευδώνυμο (όχι πραγματικό όνομα)</label>
        <input id="alias" name="alias" type="text" placeholder="π.χ. Pythagoras-07" required />
        <label>Μαθήματα</label>
        <div className="checks">
          {courses.map((c) => (
            <label key={c.id}><input type="checkbox" name="courses" value={c.id} /> {c.name}</label>
          ))}
        </div>
        {state?.error && <p className="error">{state.error}</p>}
        <p><button disabled={pending}>{pending ? "Δημιουργία…" : "Δημιουργία μαθητή + κλειδιού"}</button></p>
      </form>
      <KeyCard state={state} />
    </>
  );
}
