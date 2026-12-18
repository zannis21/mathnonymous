import { NextResponse, type NextRequest } from "next/server";
import { STUDENT_COOKIE } from "@/lib/session";

// Clears a stale student session (e.g. deactivated student) and returns to the login page.
export async function GET(req: NextRequest) {
  const res = NextResponse.redirect(new URL("/", req.url));
  res.cookies.delete(STUDENT_COOKIE);
  return res;
}
