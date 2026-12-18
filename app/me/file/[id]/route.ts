import { NextResponse, type NextRequest } from "next/server";
import { BUCKET, db } from "@/lib/supabase";
import { currentStudentId, isAdmin } from "@/lib/session";

// Opens a PDF only if this student is allowed to see it (or you are logged in as admin).
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = db();
  const { data: m } = await s.from("materials").select("id, pdf_path, is_library, course_id").eq("id", id).maybeSingle();
  if (!m) return new NextResponse("Not found", { status: 404 });

  let allowed = await isAdmin();
  if (!allowed) {
    const studentId = await currentStudentId();
    if (!studentId) return NextResponse.redirect(new URL("/", req.url));
    const { data: st } = await s.from("students").select("active").eq("id", studentId).maybeSingle();
    if (st?.active) {
      const { data: assigned } = await s
        .from("student_materials")
        .select("material_id")
        .eq("student_id", studentId)
        .eq("material_id", id)
        .maybeSingle();
      allowed = !!assigned;
      if (!allowed && m.is_library && m.course_id) {
        const { data: enrolled } = await s
          .from("enrollments")
          .select("course_id")
          .eq("student_id", studentId)
          .eq("course_id", m.course_id)
          .maybeSingle();
        allowed = !!enrolled;
      }
    }
  }
  if (!allowed) return new NextResponse("Forbidden", { status: 403 });

  const { data, error } = await s.storage.from(BUCKET).createSignedUrl(m.pdf_path, 300);
  if (error || !data) return new NextResponse("File unavailable", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
