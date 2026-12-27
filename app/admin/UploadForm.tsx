"use client";

import { useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { createMaterial, getUploadUrl } from "./actions";
import { KIND_LABELS } from "@/lib/labels";

type Course = { id: string; name: string };
type Student = { id: string; alias: string; courseIds: string[] };

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://missing.supabase.co",
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "missing"
);

async function upload(file: File): Promise<string> {
  const { path, token } = await getUploadUrl(file.name);
  const { error } = await supabase.storage.from("materials").uploadToSignedUrl(path, token, file, {
    contentType: file.type || "application/octet-stream",
  });
  if (error) throw new Error(error.message);
  return path;
}

export default function UploadForm({ courses, students }: { courses: Course[]; students: Student[] }) {
  const [courseId, setCourseId] = useState("");
  const [status, setStatus] = useState<{ msg: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const visibleStudents = courseId ? students.filter((s) => s.courseIds.includes(courseId)) : students;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const f = new FormData(formEl);
    const pdf = f.get("pdf") as File | null;
    const tex = f.get("tex") as File | null;
    if (!pdf || pdf.size === 0) return setStatus({ msg: "Διάλεξε αρχείο PDF." });
    if (f.get("library") !== "on" && f.getAll("students").length === 0)
      return setStatus({ msg: "Τσέκαρε «Στη βιβλιοθήκη» ή τουλάχιστον έναν μαθητή, αλλιώς δεν θα το βλέπει κανείς." });

    setBusy(true);
    try {
      setStatus({ msg: "Ανέβασμα PDF…" });
      const pdfPath = await upload(pdf);
      let texPath: string | null = null;
      if (tex && tex.size > 0) {
        setStatus({ msg: "Ανέβασμα .tex…" });
        texPath = await upload(tex);
      }
      setStatus({ msg: "Αποθήκευση…" });
      const res = await createMaterial({
        title: String(f.get("title") ?? ""),
        kind: String(f.get("kind")),
        courseId: courseId || null,
        pdfPath,
        texPath,
        library: f.get("library") === "on",
        studentIds: f.getAll("students").map(String),
        lessonDate: String(f.get("lessonDate") || new Date().toISOString().slice(0, 10)),
      });
      if (res?.error) throw new Error(res.error);
      formEl.reset();
      setCourseId("");
      setStatus({ msg: "Ανέβηκε ✓", ok: true });
    } catch (err) {
      setStatus({ msg: `Σφάλμα: ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="card">
      <label htmlFor="title">Τίτλος</label>
      <input id="title" name="title" type="text" placeholder="π.χ. Παράγωγοι — Μάθημα 3" required />

      <div className="row">
        <div style={{ flex: 1, minWidth: 200 }}>
          <label htmlFor="kind">Είδος</label>
          <select id="kind" name="kind" defaultValue="lesson">
            {Object.entries(KIND_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div style={{ flex: 2, minWidth: 240 }}>
          <label htmlFor="course">Μάθημα</label>
          <select id="course" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
            <option value="">— Χωρίς μάθημα —</option>
            {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>

      <label htmlFor="pdf">Αρχείο PDF</label>
      <input id="pdf" name="pdf" type="file" accept="application/pdf" required />
      <label htmlFor="tex">Αρχείο .tex (προαιρετικό)</label>
      <input id="tex" name="tex" type="file" accept=".tex,text/x-tex" />

      <label className="row" style={{ color: "var(--ink)" }}>
        <input type="checkbox" name="library" /> Στη βιβλιοθήκη (το βλέπουν όλοι όσοι κάνουν αυτό το μάθημα)
      </label>

      <label>Ή/και σε συγκεκριμένους μαθητές («Τα μαθήματά μου»)</label>
      {visibleStudents.length ? (
        <div className="checks">
          {visibleStudents.map((s) => (
            <label key={s.id}><input type="checkbox" name="students" value={s.id} /> {s.alias}</label>
          ))}
        </div>
      ) : (
        <p className="muted">Κανένας μαθητής σε αυτό το μάθημα.</p>
      )}
      <label htmlFor="lessonDate">Ημερομηνία μαθήματος</label>
      <input id="lessonDate" name="lessonDate" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />

      {status && <p className={status.ok ? "success" : "error"}>{status.msg}</p>}
      <p><button disabled={busy}>{busy ? "Περίμενε…" : "Ανέβασμα"}</button></p>
    </form>
  );
}
