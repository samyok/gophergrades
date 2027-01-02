import assert from "node:assert/strict";
import { test } from "node:test";
import { canonicalRequest } from "./canonicalRequest.mjs";

const check = (method, url, isDataRequest = false) => {
  const { pathname, searchParams } = new URL(url, "https://umn.lol");
  return canonicalRequest(method, pathname, searchParams, isDataRequest);
};

test("canonical read requests pass through", () => {
  [
    "/class/CSCI1133",
    "/class/CSCI1133?static=all",
    "/dept/PUBH",
    "/inst/1000",
    "/api/class/CSCI1133",
    "/api/dept/PUBH",
    "/api/prof/1000",
    "/api/image/class/CSCI1133",
    "/api/image/dept/PUBH",
    "/api/image/prof/1000",
    "/api/search?q=csci",
    "/sitemap.xml",
  ].forEach((url) => {
    assert.equal(check("GET", url), null, url);
    assert.equal(check("HEAD", url), null, url);
  });
});

test("other methods are refused on every read route", () => {
  [
    "/class/CSCI1133",
    "/dept/PUBH/public-health",
    "/inst/1000",
    "/api/dept/PUBH",
    "/api/prof/1000",
    "/api/image/class/CSCI1133",
    "/api/search?q=csci",
    "/sitemap.xml",
  ].forEach((url) => {
    ["POST", "PUT", "DELETE", "PATCH", "OPTIONS"].forEach((method) => {
      assert.deepEqual(
        check(method, url),
        { status: 405, allow: ["GET", "HEAD"] },
        `${method} ${url}`
      );
    });
  });
});

test("the write routes take only a POST", () => {
  ["/api/report", "/api/visit"].forEach((path) => {
    assert.equal(check("POST", path), null);
    ["GET", "HEAD", "PUT", "DELETE"].forEach((method) => {
      assert.deepEqual(
        check(method, path),
        { status: 405, allow: ["POST"] },
        `${method} ${path}`
      );
    });
  });
});

test("unused query keys are dropped", () => {
  assert.deepEqual(check("GET", "/dept/PUBH?nonce=1"), {
    status: 308,
    pathname: "/dept/PUBH",
    search: "",
  });
  assert.deepEqual(check("GET", "/api/dept/PUBH?x=1&y=2"), {
    status: 308,
    pathname: "/api/dept/PUBH",
    search: "",
  });
  assert.deepEqual(check("GET", "/sitemap.xml?a"), {
    status: 308,
    pathname: "/sitemap.xml",
    search: "",
  });
  assert.deepEqual(check("GET", "/api/search?q=csci&nonce=3"), {
    status: 308,
    pathname: "/api/search",
    search: "?q=csci",
  });
  assert.deepEqual(check("GET", "/class/CSCI1133?static=all&nonce=4"), {
    status: 308,
    pathname: "/class/CSCI1133",
    search: "?static=all",
  });
});

test("repeated and empty query values collapse to one spelling", () => {
  assert.deepEqual(check("GET", "/api/search?q=a&q=b"), {
    status: 308,
    pathname: "/api/search",
    search: "?q=a",
  });
  assert.deepEqual(check("GET", "/class/CSCI1133?static="), {
    status: 308,
    pathname: "/class/CSCI1133",
    search: "",
  });
});

test("page slugs redirect to the bare page", () => {
  assert.deepEqual(check("GET", "/inst/7810/devin-cache-test"), {
    status: 308,
    pathname: "/inst/7810",
    search: "",
  });
  assert.deepEqual(check("GET", "/class/CSCI1133/a/b?static=all"), {
    status: 308,
    pathname: "/class/CSCI1133",
    search: "?static=all",
  });
  assert.deepEqual(check("GET", "/dept/PUBH/public-health"), {
    status: 308,
    pathname: "/dept/PUBH",
    search: "",
  });
});

test("identifier aliases redirect to the stored spelling", () => {
  [
    ["/class/csci1133", "/class/CSCI1133"],
    ["/class/CSCI%201133", "/class/CSCI1133"],
    ["/class/%20CSCI1133%09", "/class/CSCI1133"],
    ["/class/%43SCI1133", "/class/CSCI1133"],
    ["/dept/pubh", "/dept/PUBH"],
    ["/inst/01000", "/inst/1000"],
    ["/inst/%201000", "/inst/1000"],
    ["/api/class/csci%201133", "/api/class/CSCI1133"],
    ["/api/dept/pubh", "/api/dept/PUBH"],
    ["/api/prof/001000", "/api/prof/1000"],
    ["/api/image/dept/pubh", "/api/image/dept/PUBH"],
  ].forEach(([from, to]) => {
    assert.deepEqual(
      check("GET", from),
      { status: 308, pathname: to, search: "" },
      from
    );
  });
});

test("a class page asked for by a translated heading redirects to its code", () => {
  // what the published extension asks for on a Schedule Builder page the
  // browser translated to Chinese: the heading, its colon now full-width
  [
    "/class/MATH8402：数学建模与应用数学方法首选?static=all",
    "/class/MATH8402:Mathematical%20Modeling?static=all",
  ].forEach((from) => {
    assert.deepEqual(
      check("GET", from),
      { status: 308, pathname: "/class/MATH8402", search: "?static=all" },
      from
    );
  });
});

test("identifiers with no canonical spelling are left to the page", () => {
  assert.equal(check("GET", "/inst/1e3"), null);
});

test("identifiers with broken percent-encoding are refused", () => {
  [
    "/class/%E0",
    "/dept/%E0",
    "/inst/%E0",
    "/class/%E0%A4%A",
    "/inst/%",
    "/inst/%E0/some-slug",
  ].forEach((url) => assert.deepEqual(check("GET", url), { status: 404 }, url));
  [
    "/api/class/%E0",
    "/api/dept/%E0",
    "/api/prof/%E0",
    "/api/image/class/%E0",
    "/api/image/dept/%E0",
    "/api/image/prof/%E0",
    "/api/image/%E0",
    "/api/class/%E0/extra",
    "/api/class/CSCI1133/%E0",
    "/api/%E0",
    "/api/nope/%E0",
  ].forEach((url) => assert.deepEqual(check("GET", url), { status: 400 }, url));
});

test("a wrong method is refused before broken percent-encoding", () => {
  ["/api/class/%E0", "/api/image/class/%E0", "/inst/%E0"].forEach((url) =>
    assert.deepEqual(
      check("POST", url),
      { status: 405, allow: ["GET", "HEAD"] },
      url
    )
  );
});

test("redirect targets stay on the site", () => {
  const result = check("GET", "/class/%2F%2Fevil.example");
  assert.equal(result.status, 308);
  assert.equal(result.pathname, "/class/%2F%2FEVIL.EXAMPLE");
  assert.equal(new URL(result.pathname, "https://umn.lol").host, "umn.lol");
});

test("extra API path segments are left to 404", () => {
  assert.equal(check("GET", "/api/dept/PUBH/extra"), null);
});

test("a data request keeps the page identifier Next.js adds to its query", () => {
  assert.equal(check("GET", "/class/CSCI1133?classCode=CSCI1133", true), null);
  assert.equal(check("GET", "/inst/1000?profCode=1000", true), null);
  assert.deepEqual(check("GET", "/dept/PUBH?deptCode=PUBH&nonce=1", true), {
    status: 308,
    pathname: "/dept/PUBH",
    search: "?deptCode=PUBH",
  });
  assert.deepEqual(check("GET", "/dept/PUBH?deptCode=OTHER", true), {
    status: 308,
    pathname: "/dept/PUBH",
    search: "",
  });
  assert.deepEqual(check("GET", "/dept/PUBH?deptCode=PUBH"), {
    status: 308,
    pathname: "/dept/PUBH",
    search: "",
  });
});

test("routes not handled here pass through", () => {
  assert.equal(check("GET", "/?q=csci&x=1"), null);
  assert.equal(check("GET", "/class"), null);
});

test("a co-taught section's frame keeps its list of instructors", () => {
  assert.equal(
    check(
      "GET",
      "/class/BIOL1003?static=Hammarlund&instructors=Prescott,Hammarlund"
    ),
    null
  );
});

test("route names in another letter case redirect to lower case", () => {
  [
    ["/Class/csci1133?junk=1", "/class/CSCI1133", ""],
    ["/CLASS/CSCI1133?static=all", "/class/CSCI1133", "?static=all"],
    ["/Dept/pubh", "/dept/PUBH", ""],
    ["/Inst/04357", "/inst/4357", ""],
    ["/INST/4357/some-slug", "/inst/4357", ""],
    ["/Api/class/CSCI1133?junk=1", "/api/class/CSCI1133", ""],
    ["/api/Dept/PUBH", "/api/dept/PUBH", ""],
    ["/API/prof/1000", "/api/prof/1000", ""],
    ["/Api/Image/Class/csci1133", "/api/image/class/CSCI1133", ""],
  ].forEach(([url, pathname, search]) => {
    assert.deepEqual(check("GET", url), { status: 308, pathname, search }, url);
  });
});

test("methods are refused under any letter case of the route name", () => {
  ["/Class/CSCI1133", "/Api/Prof/1000"].forEach((url) => {
    assert.deepEqual(
      check("POST", url),
      { status: 405, allow: ["GET", "HEAD"] },
      url
    );
  });
});

test("routes Vercel serves in one spelling only are left to 404", () => {
  [
    "/Api/Search?q=csci&junk=1",
    "/api/Contributors",
    "/Api/Report",
    "/Sitemap.XML",
  ].forEach((url) => assert.equal(check("GET", url), null, url));
});
