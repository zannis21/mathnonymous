import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { isAdmin } from "@/lib/session";
import { listPages, strokesOf } from "@/lib/board";
import Board from "../../../board/Board";

export const dynamic = "force-dynamic";

export default async function TeacherBoard({ params }: { params: Promise<{ studentId: string }> }) {
  if (!(await isAdmin())) redirect("/admin");
  const { studentId } = await params;
  const { data: st, error } = await db().from("students").select("alias, board_token").eq("id", studentId).maybeSingle();
  if (error) return <p className="error">Σφάλμα βάσης: {error.message} (έτρεξες το migration-006.sql;)</p>;
  if (!st) notFound();
  const pages = await listPages(studentId);
  const strokes = pages[0] ? await strokesOf(pages[0].id) : [];
  return (
    <>
      <p><a href="/admin">← Διαχείριση</a></p>
      <h1>Πίνακας · {st.alias}</h1>
      <Board studentId={studentId} token={st.board_token} role="teacher" alias={st.alias} initialPages={pages} initialStrokes={strokes} />
    </>
  );
}
