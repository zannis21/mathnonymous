import { notFound, redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { isAdmin, boardChannelToken } from "@/lib/session";
import { listPages, strokesOf } from "@/lib/board";
import Board from "../../../board/Board";

export const dynamic = "force-dynamic";

export default async function TeacherBoard({ params }: { params: Promise<{ studentId: string }> }) {
  if (!(await isAdmin())) redirect("/admin");
  const { studentId } = await params;
  const { data: st, error } = await db().from("students").select("alias").eq("id", studentId).maybeSingle();
  if (error) return <p className="error">Σφάλμα βάσης: {error.message}</p>;
  if (!st) notFound();
  const pages = await listPages(studentId);
  const strokes = pages[0] ? await strokesOf(pages[0].id) : [];
  return (
    <>
      <p><a href="/admin">← Διαχείριση</a></p>
      <h1>Πίνακας · {st.alias}</h1>
      <Board studentId={studentId} token={boardChannelToken(studentId)} role="teacher" alias={st.alias} initialPages={pages} initialStrokes={strokes} />
    </>
  );
}
