import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

const cookieName = "ori_session";

export async function middleware(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") || crypto.randomUUID();
  const { pathname } = request.nextUrl;
  const assetBase = process.env.NEXT_PUBLIC_ASSET_BASE;
  if (assetBase && ["/images/", "/videos/", "/music/", "/icons/"].some((prefix) => pathname.startsWith(prefix))) {
    return NextResponse.redirect(new URL(`${assetBase.replace(/\/$/, "")}${pathname}${request.nextUrl.search}`, request.url), 307);
  }
  const postMatch = pathname.match(/^\/posts\/([^/]+)\/?$/);
  if (postMatch) {
    try {
      const slug = decodeURIComponent(postMatch[1]);
      const endpoint = new URL(`/api/v1/post-redirects/${encodeURIComponent(slug)}`, request.url);
      const response = await fetch(endpoint, {
        headers: { "x-request-id": requestId, "x-post-redirect-check": "1" },
        cache: "no-store",
      });
      if (response.ok) {
        const payload = await response.json() as { data?: { slug?: string | null } };
        const target = payload.data?.slug;
        if (target && target !== slug) {
          const redirect = NextResponse.redirect(new URL(`/posts/${encodeURIComponent(target)}${request.nextUrl.search}`, request.url), 301);
          redirect.headers.set("Cache-Control", "no-store");
          return redirect;
        }
      }
    } catch {
      // A redirect lookup failure must not block the current article from rendering.
    }
  }
  if (pathname.startsWith("/admin") && pathname !== "/admin/login") {
    const token = request.cookies.get(cookieName)?.value;
    let valid = false;
    if (token) {
      try {
        const secret = new TextEncoder().encode(process.env.AUTH_SECRET || "ori-development-secret-change-in-production");
        const { payload } = await jwtVerify(token, secret);
        valid = typeof payload.sub === "string" && payload.status === "active" && (payload.role === "admin" || payload.role === "editor");
      } catch { valid = false; }
    }
    if (!valid) {
      const login = new URL("/admin/login", request.url);
      login.searchParams.set("next", pathname);
      const response = NextResponse.redirect(login);
      response.cookies.set(cookieName, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
      return response;
    }
  }
  const response = NextResponse.next({ request: { headers: new Headers({ ...Object.fromEntries(request.headers), "x-request-id": requestId }) } });
  response.headers.set("x-request-id", requestId);
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|sw.js).*)"] };
