import { notFound, redirect } from "next/navigation";
import { currentStudentId } from "@/lib/session";
import { isActiveStudent } from "@/lib/assignments";
import { requireConsent } from "@/lib/consent";
import { canPlay, getProgress, getRoom } from "@/lib/escape";
import { buildView } from "./view";
import EscapeRunner from "./EscapeRunner";
import EscapeGame from "./EscapeGame";

export const dynamic = "force-dynamic";

export default async function EscapePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string }> }) {
  const sid = await currentStudentId();
  if (!sid || !(await isActiveStudent(sid))) redirect("/logout");
  await requireConsent(sid);
  const { id } = await params;
  const room = await getRoom(id);
  if (!room || !(await canPlay(room, sid))) notFound();
  const view = buildView(room, await getProgress(id, sid));
  const classic = (await searchParams).view === "classic";
  return (
    <>
      <p><a href="/me">← Ο χώρος μου</a></p>
      {classic ? (
        <>
          <h1>🔐 {room.title}</h1>
          <EscapeRunner roomId={id} initial={view} />
          <p className="muted"><a href={`/me/escape/${id}`}>🎮 Παίξε το ως παιχνίδι</a></p>
        </>
      ) : (
        <EscapeGame roomId={id} title={room.title} initial={view} classicHref={`/me/escape/${id}?view=classic`} />
      )}
    </>
  );
}
