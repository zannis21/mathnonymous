import { NextResponse, type NextRequest } from "next/server";
import { findActiveStudentByKey } from "@/lib/keys";
import { STUDENT_COOKIE, STUDENT_DAYS, cookieOptions, makeToken } from "@/lib/session";

// QR entry point: /k/ABCD-EFGH-JKLM → logs the student in and opens their space.
export async function GET(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const id = await findActiveStudentByKey(decodeURIComponent(key));
  if (!id) return NextResponse.redirect(new URL("/?error=key", req.url));
  const res = NextResponse.redirect(new URL("/me", req.url));
  res.cookies.set(STUDENT_COOKIE, makeToken(id, STUDENT_DAYS), cookieOptions(STUDENT_DAYS));
  return res;
}
