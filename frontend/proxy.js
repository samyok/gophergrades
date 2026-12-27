import { NextResponse } from "next/server";

// next/image is unused (images.unoptimized), but Vercel still serves its
// optimizer, which caches every spelling of `w` (e.g. `0128`) separately.
export function proxy() {
  return new NextResponse("Not Found", { status: 404 });
}

export const config = {
  matcher: "/_next/image",
};
