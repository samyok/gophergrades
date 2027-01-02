/**
 * The CDN caches the public read routes by their full URL, so every spelling
 * of the same resource (a trailing slug, an unused query key, `csci1133` for
 * `CSCI1133`, `01000` for `1000`) is a separate, freshly rendered cache entry.
 * `canonicalRequest` decides, before anything renders or queries, whether a
 * request is refused (anything but GET or HEAD) or sent to the one canonical
 * URL for what it asks for. The write routes, `/api/report` and `/api/visit`,
 * are refused here too unless the request is a POST, before its body is
 * parsed.
 */

const READ_METHODS = ["GET", "HEAD"];
const WRITE_ROUTES = ["/api/report", "/api/visit"];

// Class and department codes are stored in upper case with no spaces.
const toCode = (text) => text.replace(/\s/g, "").toUpperCase();

// A class page is also asked for by a Schedule Builder heading, "MATH 8402:
// Mathematical Modeling": a published extension reads the code up to the colon,
// and a page the browser translated to Chinese has a full-width one ("：")
// there, so the whole heading arrives. Either colon ends the code.
const toClassPageCode = (text) => toCode(text.split(/[:：]/)[0]);

// Instructor ids are positive integers in plain decimal.
const toInstructorId = (text) => {
  const trimmed = text.trim();
  return /^0*[1-9]\d*$/.test(trimmed) ? trimmed.replace(/^0+/, "") : trimmed;
};

/**
 * Each route: the path segments before its identifier, how to canonicalize
 * the identifier, the name Next.js gives it in a `/_next/data` query, whether
 * a trailing slug may follow it, and the query keys it reads.
 */
const ID_ROUTES = [
  {
    prefix: ["class"],
    toId: toClassPageCode,
    param: "classCode",
    slug: true,
    query: ["static", "instructors"],
  },
  { prefix: ["dept"], toId: toCode, param: "deptCode", slug: true, query: [] },
  {
    prefix: ["inst"],
    toId: toInstructorId,
    param: "profCode",
    slug: true,
    query: [],
  },
  { prefix: ["api", "class"], toId: toCode, query: [] },
  { prefix: ["api", "dept"], toId: toCode, query: [] },
  { prefix: ["api", "prof"], toId: toInstructorId, query: [] },
  { prefix: ["api", "image", "class"], toId: toCode, query: [] },
  { prefix: ["api", "image", "dept"], toId: toCode, query: [] },
  { prefix: ["api", "image", "prof"], toId: toInstructorId, query: [] },
];

const FIXED_ROUTES = {
  "/api/search": ["q"],
  "/sitemap.xml": [],
};

// Vercel serves these routes under any letter case of their fixed segments,
// so they are matched in any case and redirected to lower case.
const startsWith = (segments, prefix) =>
  prefix.every((segment, i) => segments[i]?.toLowerCase() === segment);

const safeDecode = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return undefined;
  }
};

/** The query string keeping only the first non-empty value of each key. */
const canonicalSearch = (searchParams, keys) => {
  const kept = new URLSearchParams();
  keys.forEach((key) => {
    const value = searchParams.get(key);
    if (value) kept.set(key, value);
  });
  const search = kept.toString();
  return search ? `?${search}` : "";
};

const sameSearch = (searchParams, search) =>
  new URLSearchParams(search).toString() === searchParams.toString();

/**
 * @param {string} method the request method
 * @param {string} pathname the request path, still percent-encoded
 * @param {URLSearchParams} searchParams the request query
 * @param {boolean} [isDataRequest] whether this is a `/_next/data` request,
 *   whose query also carries the page's identifier
 * @returns {{ status: 405, allow: string[] } | { status: 400 } | { status: 404 } | { status: 308, pathname: string, search: string } | null}
 *   null when the request is already canonical or is not a route handled here
 */
export const canonicalRequest = (
  method,
  pathname,
  searchParams,
  isDataRequest = false
) => {
  if (WRITE_ROUTES.includes(pathname)) {
    return method === "POST" ? null : { status: 405, allow: ["POST"] };
  }

  const fixedKeys = FIXED_ROUTES[pathname];
  const segments = pathname.split("/").slice(1);
  const route = ID_ROUTES.find(
    ({ prefix }) =>
      segments.length > prefix.length && startsWith(segments, prefix)
  );

  // Broken percent-encoding (`%E0`) can never name anything, and Vercel
  // answers 500 when it reaches a dynamic route, so it is refused here. An API
  // path is refused whichever segment is broken, since every API path ends in
  // a dynamic route (the catch-all 404 at least).
  const brokenApiPath =
    segments[0]?.toLowerCase() === "api" &&
    segments.some((segment) => safeDecode(segment) === undefined);

  if (!fixedKeys && !route) return brokenApiPath ? { status: 400 } : null;
  if (!READ_METHODS.includes(method)) {
    return { status: 405, allow: READ_METHODS };
  }
  if (brokenApiPath) return { status: 400 };

  if (fixedKeys) {
    const search = canonicalSearch(searchParams, fixedKeys);
    return sameSearch(searchParams, search)
      ? null
      : { status: 308, pathname, search };
  }

  const { prefix, toId, param, slug, query } = route;
  const rest = segments.slice(prefix.length);
  // An API identifier with more segments after it is not a route: let it 404.
  if (rest.length > 1 && !slug) return null;

  const id = safeDecode(rest[0]);
  // Only a page gets here with an id that cannot be decoded: it is missing.
  if (id === undefined) return { status: 404 };
  const canonicalId = encodeURIComponent(toId(id));
  const canonicalPath = `/${[...prefix, canonicalId].join("/")}`;

  const keys =
    isDataRequest && param && searchParams.get(param) === toId(id)
      ? [...query, param]
      : query;
  const search = canonicalSearch(searchParams, keys);

  return canonicalPath === pathname && sameSearch(searchParams, search)
    ? null
    : { status: 308, pathname: canonicalPath, search };
};
