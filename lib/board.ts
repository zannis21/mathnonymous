import { BUCKET, db } from "./supabase";
import type { BoardPage, Stroke } from "./boardTypes";

export async function signedImage(path: string | null): Promise<string | null> {
  if (!path) return null;
  const { data } = await db().storage.from(BUCKET).createSignedUrl(path, 3 * 3600);
  return data?.signedUrl ?? null;
}

export async function listPages(studentId: string): Promise<BoardPage[]> {
  const { data } = await db()
    .from("board_pages")
    .select("id, title, image_path, created_at")
    .eq("student_id", studentId)
    .order("created_at", { ascending: false })
    .limit(60);
  return Promise.all(
    ((data ?? []) as { id: string; title: string | null; image_path: string | null; created_at: string }[]).map(async (p) => ({
      id: p.id,
      title: p.title,
      imageUrl: await signedImage(p.image_path),
      createdAt: p.created_at,
    }))
  );
}

export async function strokesOf(pageId: string): Promise<Stroke[]> {
  const { data } = await db()
    .from("board_strokes")
    .select("id, author, color, width, points")
    .eq("page_id", pageId)
    .order("created_at");
  return (data ?? []) as Stroke[];
}
