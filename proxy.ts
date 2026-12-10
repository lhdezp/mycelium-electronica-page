import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIES = [
  "authjs.session-token",
  "__Secure-authjs.session-token",
  "next-auth.session-token",
  "__Secure-next-auth.session-token",
];

export function proxy(request: NextRequest) {
  // This only performs a cheap cookie-presence check to redirect anonymous
  // visitors. Real session validation happens in requireUser()/getCurrentUser(),
  // which re-reads the user from the database on every protected request.
  const hasSession = SESSION_COOKIES.some((name) => Boolean(request.cookies.get(name)));
  if (!hasSession) {
    // Redirecting a POST breaks Server Actions: the body lands on /login, where
    // the action ID does not exist and Next reports a misleading "Failed to find
    // Server Action". Fail clearly instead.
    if (request.method !== "GET" && request.method !== "HEAD") {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
    const url = new URL("/login", request.url);
    url.searchParams.set("callbackUrl", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*"],
};
