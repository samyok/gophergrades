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

  if (result.status === 400) {
    return result.isApi
      ? NextResponse.json(
          { success: false, error: "Bad request" },
          { status: 400 }
        )
      : NextResponse.rewrite(new URL("/404", request.url), { status: 404 });
  }

  const url = nextUrl.clone();
  url.pathname = result.pathname;
  url.search = result.search;
  return NextResponse.redirect(url, 308);
}

// Vercel serves a dynamic route under any letter case of its fixed segments
// (`/Class/csci1133` renders the class page) but matches these patterns
// case-sensitively, so those segments spell out both cases. The other routes
// 404 unless spelled exactly. The values must stay literals: Next.js reads
// them at build time.
export const config = {
  matcher: [
    "/([cC][lL][aA][sS][sS])/:path*",
    "/([dD][eE][pP][tT])/:path*",
    "/([iI][nN][sS][tT])/:path*",
    "/([aA][pP][iI])/([cC][lL][aA][sS][sS])/:path*",
    "/([aA][pP][iI])/([dD][eE][pP][tT])/:path*",
    "/([aA][pP][iI])/([pP][rR][oO][fF])/:path*",
    "/([aA][pP][iI])/([iI][mM][aA][gG][eE])/:path*",
    "/api/search",
    "/api/contributors",
    "/api/report",
    "/sitemap.xml",
  ],
};
