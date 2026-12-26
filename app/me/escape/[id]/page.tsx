import { notFound, redirect } from "next/navigation";
import { currentStudentId } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { requireConsent } from "@/lib/consent";
import { canPlay, getProgress, getRoom } from "@/lib/escape";
import { buildView } from "./view";
import EscapeRunner from "./EscapeRunner";

export const dynamic = "force-dynamic";

export default async function EscapePage({ params }: { params: Promise<{ id: string }> }) {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) redirect("/logout");
  await requireConsent(sid);
  const { id } = await params;
  const room = await getRoom(id);
  if (!room || !(await canPlay(room, sid))) notFound();
  const view = buildView(room, await getProgress(id, sid));
  return (
    <>
      <p><a href="/me">← Ο χώρος μου</a></p>
      <h1>🔐 {room.title}</h1>
      <EscapeRunner roomId={id} initial={view} />
    </>
  );
}
