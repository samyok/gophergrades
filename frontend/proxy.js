import { NextResponse } from "next/server";
import { canonicalRequest } from "./lib/canonicalRequest.mjs";

export function proxy(request) {
  const { nextUrl } = request;
  const result = canonicalRequest(
    request.method,
    nextUrl.pathname,
    nextUrl.searchParams,
    // Next.js marks its own /_next/data requests, already normalized to the page path.
    request.headers.get("x-nextjs-data") === "1"
  );

  if (!result) return NextResponse.next();

  if (result.status === 405) {
    return new NextResponse("Method Not Allowed", {
      status: 405,
      headers: { Allow: result.allow.join(", ") },
    });
  }

  const url = nextUrl.clone();
  url.pathname = result.pathname;
  url.search = result.search;
  return NextResponse.redirect(url, 308);
}

export const config = {
  matcher: [
    "/class/:path*",
    "/dept/:path*",
    "/inst/:path*",
    "/api/class/:path*",
    "/api/dept/:path*",
    "/api/prof/:path*",
    "/api/image/:path*",
    "/api/search",
    "/api/contributors",
    "/api/report",
    "/sitemap.xml",
  ],
};
