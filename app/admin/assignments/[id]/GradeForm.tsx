"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { uploadFile } from "@/lib/browserUpload";
import { getUploadUrl, gradeSubmission } from "../../actions";

export default function GradeForm(props: {
  submissionId: string;
  assignmentId: string;
  maxScore: number;
  score: number | null;
  feedback: string | null;
  graded: boolean;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<{ msg: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const file = f.get("corrected") as File | null;
    const raw = String(f.get("score") ?? "").replace(",", ".").trim();
    setBusy(true);
    try {
      let correctedPath: string | null = null;
      if (file && file.size > 0) {
        setStatus({ msg: "Ανέβασμα διόρθωσης…" });
        correctedPath = await uploadFile(getUploadUrl, file);
      }
      const res = await gradeSubmission({
        submissionId: props.submissionId,
        assignmentId: props.assignmentId,
        score: raw === "" ? null : Math.round(Number(raw)),
        feedback: String(f.get("feedback") ?? ""),
        correctedPath,
      });
      if (res?.error) throw new Error(res.error);
      setStatus({ msg: "Αποθηκεύτηκε, ο μαθητής βλέπει τη διόρθωση ✓", ok: true });
      router.refresh();
    } catch (err) {
      setStatus({ msg: `Σφάλμα: ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <div className="row">
        <div style={{ width: 140 }}>
          <label>Βαθμός (/{props.maxScore})</label>
          <input name="score" type="text" inputMode="numeric" defaultValue={props.score ?? ""} />
        </div>
        <div style={{ flex: 1, minWidth: 220 }}>
          <label>Διορθωμένο PDF (προαιρετικό)</label>
          <input name="corrected" type="file" accept="application/pdf,image/*" />
        </div>
      </div>
      <label>Σχόλια</label>
      <textarea
        name="feedback"
        rows={3}
        defaultValue={props.feedback ?? ""}
        style={{ width: "100%", padding: 10, fontSize: 16, borderRadius: 8, border: "1px solid var(--line)" }}
        placeholder="π.χ. Πολύ καλά! Στη 2 πρόσεξε το πεδίο ορισμού."
      />
      {status && <p className={status.ok ? "success" : "error"}>{status.msg}</p>}
      <p><button disabled={busy}>{busy ? "Περίμενε…" : props.graded ? "Ενημέρωση διόρθωσης" : "Αποθήκευση διόρθωσης"}</button></p>
    </form>
  );
}
