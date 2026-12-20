"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { uploadFile } from "@/lib/browserUpload";
import { getSubmissionUploadUrl, submitAssignment } from "./actions";

export default function SubmitForm({ assignmentId, resubmit }: { assignmentId: string; resubmit: boolean }) {
  const router = useRouter();
  const [status, setStatus] = useState<{ msg: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const f = new FormData(formEl);
    const files = (f.getAll("files") as File[]).filter((x) => x.size > 0);
    if (!files.length) return setStatus({ msg: "Διάλεξε φωτογραφίες ή PDF με τις λύσεις σου." });
    if (resubmit && !confirm("Η νέα παράδοση θα αντικαταστήσει την προηγούμενη. Συνέχεια;")) return;

    setBusy(true);
    try {
      const paths: string[] = [];
      for (let i = 0; i < files.length; i++) {
        setStatus({ msg: `Ανέβασμα ${i + 1} από ${files.length}…` });
        paths.push(await uploadFile((name) => getSubmissionUploadUrl(assignmentId, name), files[i]));
      }
      const res = await submitAssignment(assignmentId, paths, String(f.get("note") ?? ""));
      if (res.error) throw new Error(res.error);
      formEl.reset();
      setStatus({ msg: "Παραδόθηκε ✓", ok: true });
      router.refresh();
    } catch (err) {
      setStatus({ msg: `Σφάλμα: ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} style={{ marginTop: 10 }}>
      <label htmlFor={`files-${assignmentId}`}>Οι λύσεις σου (φωτογραφίες ή PDF, μπορείς πολλά μαζί)</label>
      <input id={`files-${assignmentId}`} name="files" type="file" accept="image/*,application/pdf" multiple />
      <label htmlFor={`note-${assignmentId}`}>Σχόλιο προς τον καθηγητή (προαιρετικό)</label>
      <input id={`note-${assignmentId}`} name="note" type="text" placeholder="π.χ. Στην 3 δεν ήμουν σίγουρος" />
      {status && <p className={status.ok ? "success" : "error"}>{status.msg}</p>}
      <p><button disabled={busy}>{busy ? "Περίμενε…" : resubmit ? "Νέα παράδοση" : "Παράδοση"}</button></p>
    </form>
  );
}
