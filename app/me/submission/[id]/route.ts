import { NextResponse, type NextRequest } from "next/server";
import { BUCKET, db } from "@/lib/supabase";
import { currentStudentId, isAdmin } from "@/lib/session";

// /me/submission/<id>?i=0  → the student's uploaded file #0
// /me/submission/<id>?corrected=1 → your corrected PDF
// Only the student who submitted it (or admin) can open these.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: sub } = await db()
    .from("submissions")
    .select("student_id, files, corrected_path")
    .eq("id", id)
    .maybeSingle();
  if (!sub) return new NextResponse("Not found", { status: 404 });

  if (!(await isAdmin())) {
    const sid = await currentStudentId();
    if (!sid) return NextResponse.redirect(new URL("/", req.url));
    if (sid !== sub.student_id) return new NextResponse("Forbidden", { status: 403 });
  }

  const q = req.nextUrl.searchParams;
  const path = q.get("corrected") ? sub.corrected_path : (sub.files as string[])[Number(q.get("i") ?? 0)];
  if (!path) return new NextResponse("Not found", { status: 404 });

  const { data, error } = await db().storage.from(BUCKET).createSignedUrl(path, 300);
  if (error || !data) return new NextResponse("File unavailable", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
