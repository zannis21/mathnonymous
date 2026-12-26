import { BUCKET, db, ensureBucket } from "./supabase";
import type { Stage } from "./escapeFormat";

// Escape rooms live as small JSON files in the private Storage bucket (no extra database tables needed).
//   escape/rooms/<roomId>.json
//   escape/progress/<roomId>/<studentId>.json

export type EscapeRoom = {
  id: string;
  title: string;
  course_id: string | null;
  published: boolean;
  time_limit: number; // minutes, 0 = no timer
  source: string; // the text the teacher wrote
  intro: string;
  ending: string;
  stages: Stage[];
  created_at: string;
  updated_at: string;
};

export type EscapeProgress = {
  started_at: string;
  stage: number; // index of the room the student is in now
  wrong: number;
  attempts: number;
  finished_at: string | null;
  best_ms: number | null; // fastest escape so far
};

const roomPath = (id: string) => `escape/rooms/${id}.json`;
const progressDir = (roomId: string) => `escape/progress/${roomId}`;
const progressPath = (roomId: string, sid: string) => `${progressDir(roomId)}/${sid}.json`;
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

async function readJson<T>(path: string): Promise<T | null> {
  const { data, error } = await db().storage.from(BUCKET).download(path);
  if (error || !data) return null;
  try {
    return JSON.parse(await data.text()) as T;
  } catch {
    return null;
  }
}

async function writeJson(path: string, value: unknown) {
  await ensureBucket();
  const { error } = await db()
    .storage.from(BUCKET)
    .upload(path, Buffer.from(JSON.stringify(value)), { upsert: true, contentType: "application/json", cacheControl: "0" });
  if (error) throw new Error(error.message);
}

export async function listRooms(): Promise<EscapeRoom[]> {
  const { data } = await db().storage.from(BUCKET).list("escape/rooms", { limit: 1000 });
  const ids = (data ?? []).map((f) => f.name.replace(/\.json$/, "")).filter(isId);
  const rooms = await Promise.all(ids.map((id) => readJson<EscapeRoom>(roomPath(id))));
  return rooms.filter((r): r is EscapeRoom => !!r).sort((a, b) => a.title.localeCompare(b.title, "el"));
}

export async function getRoom(id: string): Promise<EscapeRoom | null> {
  return isId(id) ? readJson<EscapeRoom>(roomPath(id)) : null;
}

export async function saveRoom(room: EscapeRoom) {
  await writeJson(roomPath(room.id), { ...room, updated_at: new Date().toISOString() });
}

export async function deleteRoom(id: string) {
  if (!isId(id)) return;
  const s = db().storage.from(BUCKET);
  const { data } = await s.list(progressDir(id), { limit: 1000 });
  const paths = [roomPath(id), ...(data ?? []).map((f) => `${progressDir(id)}/${f.name}`)];
  await s.remove(paths);
}

export async function getProgress(roomId: string, sid: string): Promise<EscapeProgress | null> {
  return readJson<EscapeProgress>(progressPath(roomId, sid));
}

export async function saveProgress(roomId: string, sid: string, p: EscapeProgress) {
  await writeJson(progressPath(roomId, sid), p);
}

export async function listProgress(roomId: string): Promise<{ studentId: string; progress: EscapeProgress }[]> {
  const { data } = await db().storage.from(BUCKET).list(progressDir(roomId), { limit: 1000 });
  const ids = (data ?? []).map((f) => f.name.replace(/\.json$/, "")).filter(isId);
  const all = await Promise.all(ids.map(async (sid) => ({ studentId: sid, progress: await getProgress(roomId, sid) })));
  return all.filter((x): x is { studentId: string; progress: EscapeProgress } => !!x.progress);
}

/** Removes a student's escape-room progress everywhere (used when a student is deleted). */
export async function deleteStudentProgress(sid: string) {
  const { data } = await db().storage.from(BUCKET).list("escape/progress", { limit: 1000 });
  const paths = (data ?? []).map((f) => progressPath(f.name, sid));
  if (paths.length) await db().storage.from(BUCKET).remove(paths);
}

/** A student may play a room if it is published and in one of their courses. */
export async function canPlay(room: EscapeRoom | null, sid: string): Promise<boolean> {
  if (!room?.published || !room.course_id || !room.stages.length) return false;
  const { data } = await db().from("enrollments").select("course_id").eq("student_id", sid).eq("course_id", room.course_id).maybeSingle();
  return !!data;
}

export function timeIsUp(room: EscapeRoom, p: EscapeProgress, now = Date.now()): boolean {
  return !p.finished_at && room.time_limit > 0 && now - Date.parse(p.started_at) > room.time_limit * 60_000;
}

export function fmtDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
