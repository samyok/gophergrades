import assert from "node:assert/strict";
import { createServer } from "node:http";
import { afterEach, test } from "node:test";

const report = { url: "/nope", email: "goldy", source: "website" };
const configuredWebhook = process.env.DISCORD_WEBHOOK;

/** Loads the route the way Next does on its first request. */
const loadHandler = async () =>
  (await import("../pages/api/report.js")).default;

/** Calls the route with a JSON body and collects what it answered. */
const post = async (handler, body, method = "POST") => {
  const answer = { headers: {} };
  const res = {
    setHeader(name, value) {
      answer.headers[name] = value;
    },
    status(code) {
      answer.status = code;
      return res;
    },
    json(payload) {
      answer.body = payload;
    },
    end() {},
  };
  await handler({ method, body }, res);
  return answer;
};

/**
 * A local stand-in for Discord that records the webhook calls it gets and
 * answers them with `status` (Discord's own answer to a webhook is 204).
 */
const listen = (status = 204) =>
  new Promise((resolve) => {
    const received = [];
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", () => {
        received.push(JSON.parse(body));
        res.writeHead(status).end();
      });
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, received }));
  });

afterEach(() => {
  if (configuredWebhook === undefined) delete process.env.DISCORD_WEBHOOK;
  else process.env.DISCORD_WEBHOOK = configuredWebhook;
});

test("a report gets a JSON error when no webhook is configured", async () => {
  delete process.env.DISCORD_WEBHOOK;

  const answer = await post(await loadHandler(), report);

  assert.equal(answer.status, 503);
  assert.deepEqual(answer.body, { message: "Reports are not set up" });
});

test("a body that is not a report is still rejected without a webhook", async () => {
  delete process.env.DISCORD_WEBHOOK;

  const answer = await post(await loadHandler(), {});

  assert.equal(answer.status, 400);
});

test("a report is sent to the configured webhook", async () => {
  const { server, received } = await listen();
  process.env.DISCORD_WEBHOOK = `http://127.0.0.1:${server.address().port}/`;

  try {
    const answer = await post(await loadHandler(), report);

    assert.equal(answer.status, 200);
    assert.deepEqual(answer.body, { message: "Success" });
    assert.equal(received.length, 1);
    assert.equal(
      received[0].embeds[0].title,
      "Missing URL: https://umn.lol/nope"
    );
    assert.equal(
      received[0].embeds[0].description,
      "Reported by goldy@umn.edu on the website"
    );
  } finally {
    server.close();
  }
});

test("a request that is not a POST is refused and told to POST", async () => {
  const { server, received } = await listen();
  process.env.DISCORD_WEBHOOK = `http://127.0.0.1:${server.address().port}/`;

  try {
    const handler = await loadHandler();
    const answers = [await post(handler, report, "GET")];
    answers.push(await post(handler, report, "PUT"));

    answers.forEach((answer) => {
      assert.equal(answer.status, 405);
      assert.equal(answer.headers.Allow, "POST");
      assert.deepEqual(answer.body, { message: "Method Not Allowed" });
    });
    assert.equal(received.length, 0);
  } finally {
    server.close();
  }
});

test("a report gets a JSON error when Discord does not take it", async () => {
  const { server } = await listen(500);
  process.env.DISCORD_WEBHOOK = `http://127.0.0.1:${server.address().port}/`;

  try {
    const answer = await post(await loadHandler(), report);

    assert.equal(answer.status, 502);
    assert.deepEqual(answer.body, { message: "Report could not be sent" });
  } finally {
    server.close();
  }
});
