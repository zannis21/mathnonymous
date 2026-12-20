"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { uploadFile } from "@/lib/browserUpload";
import { createAssignment, getUploadUrl } from "./actions";

type Course = { id: string; name: string };
type Student = { id: string; alias: string; courseIds: string[] };

export default function NewAssignmentForm({ courses, students }: { courses: Course[]; students: Student[] }) {
  const router = useRouter();
  const [courseId, setCourseId] = useState("");
  const [status, setStatus] = useState<{ msg: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const visible = courseId ? students.filter((s) => s.courseIds.includes(courseId)) : students;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const f = new FormData(formEl);
    const pdf = f.get("pdf") as File | null;
    setBusy(true);
    try {
      let pdfPath: string | null = null;
      if (pdf && pdf.size > 0) {
        setStatus({ msg: "Ανέβασμα φυλλαδίου…" });
        pdfPath = await uploadFile(getUploadUrl, pdf);
      }
      setStatus({ msg: "Αποθήκευση…" });
      const res = await createAssignment({
        title: String(f.get("title") ?? ""),
        courseId: courseId || null,
        instructions: String(f.get("instructions") ?? ""),
        pdfPath,
        dueDate: String(f.get("due") || "") || null,
        maxScore: Number(f.get("max") || 100),
        studentIds: f.getAll("students").map(String),
      });
      if (res?.error) throw new Error(res.error);
      formEl.reset();
      setCourseId("");
      setStatus({ msg: "Η άσκηση στάλθηκε στους μαθητές ✓", ok: true });
      router.refresh();
    } catch (err) {
      setStatus({ msg: `Σφάλμα: ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card">
      <label htmlFor="a-title">Τίτλος</label>
      <input id="a-title" name="title" type="text" placeholder="π.χ. Φυλλάδιο 4 — Παράγωγοι" required />

      <label htmlFor="a-course">Μάθημα</label>
      <select id="a-course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
        <option value="">— Χωρίς μάθημα —</option>
        {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>

      <label htmlFor="a-instr">Οδηγίες / εκφώνηση (προαιρετικό)</label>
      <textarea id="a-instr" name="instructions" rows={3} style={{ width: "100%", padding: 10, fontSize: 16, borderRadius: 8, border: "1px solid var(--line)" }} placeholder="π.χ. Λύσε τις ασκήσεις 1–5. Δείξε όλα τα βήματα." />

      <label htmlFor="a-pdf">Φυλλάδιο PDF (προαιρετικό)</label>
      <input id="a-pdf" name="pdf" type="file" accept="application/pdf" />

      <div className="row">
        <div style={{ flex: 1, minWidth: 160 }}>
          <label htmlFor="a-due">Προθεσμία (προαιρετικό)</label>
          <input id="a-due" name="due" type="date" />
        </div>
        <div style={{ flex: 1, minWidth: 120 }}>
          <label htmlFor="a-max">Μέγιστος βαθμός</label>
          <input id="a-max" name="max" type="text" inputMode="numeric" defaultValue="20" />
        </div>
      </div>

      <label>Μαθητές</label>
      {visible.length ? (
        <div className="checks">
          {visible.map((s) => <label key={s.id}><input type="checkbox" name="students" value={s.id} /> {s.alias}</label>)}
        </div>
      ) : (
        <p className="muted">Κανένας μαθητής σε αυτό το μάθημα.</p>
      )}

      {status && <p className={status.ok ? "success" : "error"}>{status.msg}</p>}
      <p><button disabled={busy}>{busy ? "Περίμενε…" : "Αποστολή άσκησης"}</button></p>
    </form>
  );
}
