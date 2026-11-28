import { NextResponse, type NextRequest } from "next/server";
import { signInRedirectUrl } from "./lib/sign-in-redirect";

// Check the actual server session before Next can stream the application shell.
// An arbitrary/non-empty cookie is not proof of authentication or admin access.
export async function middleware(request: NextRequest) {
  const deniedHeaders = { "Cache-Control": "private, no-store" };
  const signIn = () => {
    const url = signInRedirectUrl(
      request.url,
      request.nextUrl.pathname + request.nextUrl.search,
      request.headers,
    );
    const response = NextResponse.redirect(url);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  };
  if (!request.cookies.get("uk_session")?.value) return signIn();
  try {
    const response = await fetch(`${process.env.API_URL ?? "http://127.0.0.1:4000"}/me`, {
      headers: { cookie: request.headers.get("cookie") ?? "" },
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 401) return signIn();
    if (!response.ok) throw new Error("Authentication service unavailable");
    const body = (await response.json()) as {
      ok?: boolean;
      data?: { user?: { admin?: boolean } | null };
    };
    if (body.ok !== true || !body.data || !("user" in body.data))
      throw new Error("Invalid authentication response");
    if (!body.data.user) return signIn();
    if (request.nextUrl.pathname.startsWith("/admin") && body.data.user.admin !== true)
      return new NextResponse("Administrator access is required.", {
        status: 403,
        headers: deniedHeaders,
      });
    const allowed = NextResponse.next();
    allowed.headers.set("Cache-Control", "private, no-store");
    return allowed;
  } catch {
    return new NextResponse(
      "Sign-in services are temporarily unavailable. Please try again shortly.",
      { status: 503, headers: deniedHeaders },
    );
  }
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/you/:path*",
    "/checkout/:path*",
    "/settings/:path*",
    "/notifications/:path*",
    "/workspace/:path*",
    "/organisations/new",
  ],
};
