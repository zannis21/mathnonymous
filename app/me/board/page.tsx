import { redirect } from "next/navigation";
import { db } from "@/lib/supabase";
import { currentStudentId, boardChannelToken } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { listPages, strokesOf } from "@/lib/board";
import Board from "../../board/Board";
import { requireConsent } from "@/lib/consent";

export const dynamic = "force-dynamic";

export default async function MyBoard() {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) redirect("/logout");
  await requireConsent(sid);
  const { data: st, error } = await db().from("students").select("alias").eq("id", sid).single();
  if (error || !st) {
    return <p className="card muted">Ο πίνακας δεν είναι ακόμα διαθέσιμος.</p>;
  }
  const pages = await listPages(sid);
  const strokes = pages[0] ? await strokesOf(pages[0].id) : [];
  return (
    <>
      <p><a href="/me">← Ο χώρος μου</a></p>
      <h1>Πίνακας μαθήματος</h1>
      <Board studentId={sid} token={boardChannelToken(sid)} role="student" alias={st.alias} initialPages={pages} initialStrokes={strokes} />
    </>
  );
}
