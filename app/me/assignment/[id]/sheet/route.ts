import { NextResponse, type NextRequest } from "next/server";
import { BUCKET, db } from "@/lib/supabase";
import { currentStudentId, isAdmin } from "@/lib/session";
import { isActiveStudent, isAssigned } from "@/lib/assignments";

// Exercise sheet of an assignment — only for assigned students (or admin).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: a } = await db().from("assignments").select("pdf_path").eq("id", id).maybeSingle();
  if (!a?.pdf_path) return new NextResponse("Not found", { status: 404 });

  if (!(await isAdmin())) {
    const sid = await currentStudentId();
    if (!sid) return NextResponse.redirect(new URL("/", req.url));
    if (!(await isActiveStudent(sid)) || !(await isAssigned(id, sid))) return new NextResponse("Forbidden", { status: 403 });
  }
  const { data, error } = await db().storage.from(BUCKET).createSignedUrl(a.pdf_path, 300);
  if (error || !data) return new NextResponse("File unavailable", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
