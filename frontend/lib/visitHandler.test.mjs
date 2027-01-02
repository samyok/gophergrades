import assert from "node:assert/strict";
import test from "node:test";
import { createVisitHandler } from "./visitHandler.mjs";

const visit = {
  name: "search",
  visitor: "123456789.1798700000",
  session: "1798700000",
  location: "https://umn.lol/?q=csci+1133",
  title: "csci 1133 - Search | Gopher Grades",
  referrer: "https://www.google.com/",
  engagement: 5500,
  search_term: "csci 1133",
};

const headers = {
  "user-agent": "Mozilla/5.0 Chrome/156.0",
  "x-vercel-ip-country": "US",
  "x-vercel-ip-country-region": "MN",
  "x-vercel-ip-city": "Saint%20Paul",
  "x-forwarded-for": "203.0.113.7",
};

const post = async (body, { headers: sentHeaders, ...options } = {}) => {
  const sent = [];
  const handler = createVisitHandler({
    measurementId: "G-ABC123",
    apiSecret: "secret",
    fetch: async (url, init) => {
      sent.push({ url, body: JSON.parse(init.body) });
      return { ok: true };
    },
    ...options,
  });
  let status;
  const res = {
    status: (code) => {
      status = code;
      return res;
    },
    end: () => {},
  };
  await handler({ body, headers: { ...headers, ...sentHeaders } }, res);
  return { status, sent };
};

test("a search is passed to Google Analytics without the visitor's address", async () => {
  const { status, sent } = await post(visit);

  assert.equal(status, 204);
  assert.deepEqual(sent, [
    {
      url: "https://www.google-analytics.com/mp/collect?measurement_id=G-ABC123&api_secret=secret",
      body: {
        client_id: "123456789.1798700000",
        user_agent: "Mozilla/5.0 Chrome/156.0",
        user_location: {
          country_id: "US",
          region_id: "US-MN",
          city: "Saint Paul",
        },
        events: [
          {
            name: "search",
            params: {
              session_id: "1798700000",
              engagement_time_msec: 5500,
              page_location: "https://umn.lol/?q=csci+1133",
              page_title: "csci 1133 - Search | Gopher Grades",
              page_referrer: "https://www.google.com/",
              search_term: "csci 1133",
            },
          },
        ],
      },
    },
  ]);
});

test("time left untold when a page is left is passed on as its own event", async () => {
  const { status, sent } = await post({
    ...visit,
    name: "engagement",
    search_term: undefined,
  });

  assert.equal(status, 204);
  const [{ name, params }] = sent[0].body.events;
  assert.equal(name, "engagement");
  assert.equal(params.engagement_time_msec, 5500);
  assert.equal(params.search_term, undefined);
});

test("a body the site did not write is refused and not passed on", async () => {
  const bodies = [
    undefined,
    { ...visit, name: "purchase" },
    { ...visit, visitor: "someone@example.com" },
    { ...visit, session: 5 },
    { ...visit, location: "" },
    { ...visit, search_term: undefined },
    { ...visit, engagement: -1 },
    { ...visit, engagement: "5500" },
  ];
  // eslint-disable-next-line no-restricted-syntax
  for (const body of bodies) {
    // eslint-disable-next-line no-await-in-loop
    assert.deepEqual(await post(body), { status: 400, sent: [] });
  }
});

test("a crawler that ran the page's JavaScript is not counted", async () => {
  const crawlers = [
    "Mozilla/5.0 (compatible; ExaSearchBot/1.0; +https://crawler.exa.ai/)",
    "Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36 (compatible; GoogleOther)",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36 (compatible; Google-Read-Aloud; +https://support.google.com/webmasters/answer/1061943)",
    "Mozilla/5.0 (compatible; Yahoo! Slurp; http://help.yahoo.com/help/us/ysearch/slurp)",
    "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)",
    "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot",
    "python-requests/2.32.3",
    "curl/8.5.0",
  ];
  // eslint-disable-next-line no-restricted-syntax
  for (const crawler of crawlers) {
    assert.deepEqual(
      // eslint-disable-next-line no-await-in-loop
      await post(visit, { headers: { "user-agent": crawler } }),
      { status: 204, sent: [] },
      crawler
    );
  }
});

test("people's browsers are counted", async () => {
  const browsers = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36 Edg/156.0.0.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.2 Safari/605.1.15",
    "Mozilla/5.0 (X11; Linux x86_64; rv:146.0) Gecko/20100101 Firefox/146.0",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 19_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/398.0.1 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 16; Pixel 10 Build/BP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/156.0.0.0 Mobile Safari/537.36 Instagram 410.0.0.0",
  ];
  // eslint-disable-next-line no-restricted-syntax
  for (const browser of browsers) {
    // eslint-disable-next-line no-await-in-loop
    const { status, sent } = await post(visit, {
      headers: { "user-agent": browser },
    });
    assert.equal(status, 204, browser);
    assert.equal(sent[0].body.user_agent, browser);
  }
});

test("a long search term is cut to what Google Analytics keeps", async () => {
  const { sent } = await post({ ...visit, search_term: "a".repeat(5000) });
  assert.equal(sent[0].body.events[0].params.search_term.length, 100);
});

test("a search typed with other spacing or capitals is the same search term", async () => {
  const typed = ["ENGL", " engl", "Engl ", "\tengl", "\tDorian  Smith "];
  const terms = await Promise.all(
    typed.map(async (term) => {
      const { sent } = await post({ ...visit, search_term: term });
      return sent[0].body.events[0].params.search_term;
    })
  );
  assert.deepEqual(terms, ["engl", "engl", "engl", "engl", "dorian smith"]);
});

test("a search of only spaces is not passed on", async () => {
  const { status, sent } = await post({ ...visit, search_term: " \t " });
  assert.equal(status, 400);
  assert.deepEqual(sent, []);
});

test("a long title is cut to what Google Analytics keeps", async () => {
  const { sent } = await post({ ...visit, title: "a".repeat(1000) });
  assert.equal(sent[0].body.events[0].params.page_title.length, 300);
});

test("a visitor not yet engaged is still counted as active", async () => {
  const { sent } = await post({ ...visit, engagement: 0 });
  assert.equal(sent[0].body.events[0].params.engagement_time_msec, 1);
});

test("no visit claims more engagement than a session allows", async () => {
  const { sent } = await post({ ...visit, engagement: 86_400_000 });
  assert.equal(
    sent[0].body.events[0].params.engagement_time_msec,
    30 * 60 * 1000
  );
});

test("a deployment without the secret sends nothing", async () => {
  assert.deepEqual(await post(visit, { apiSecret: undefined }), {
    status: 503,
    sent: [],
  });
});

test("a visit Google Analytics did not take is reported as a failure", async () => {
  const refused = await post(visit, { fetch: async () => ({ ok: false }) });
  assert.equal(refused.status, 502);
  const unreachable = await post(visit, {
    fetch: async () => {
      throw new Error("network");
    },
  });
  assert.equal(unreachable.status, 502);
});
