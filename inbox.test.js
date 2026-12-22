import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "./server/index.js";
import { chunks } from "./server/rag.js";
test("overlap", () => {
  const [a, b] = chunks("a".repeat(1199) + "bc");
  assert.equal(a.slice(-160), b.slice(0, 160));
  assert.ok(b.endsWith("bc"));
});
test("validation, persistence, search and mocked AI", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "folio-"));
  const local = global.fetch;
  function start(ai) {
    const s = createApp(dir, ai).listen(0);
    t.after(() => s.close());
    return (path, body) =>
      local(
        "http://127.0.0.1:" + s.address().port + "/" + path,
        body
          ? {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(body),
            }
          : {},
      );
  }
  t.after(() => rmSync(dir, { recursive: true }));
  let call = start(false);
  assert.equal((await call("query", { question: "hello" })).status, 409);
  assert.equal(
    (await call("ingest", { type: "note", content: " " })).status,
    400,
  );
  assert.equal(
    (await call("ingest", { type: "url", content: "http://127.0.0.1" })).status,
    422,
  );
  for (const content of ["Flight Tuesday", "Budget review"])
    assert.equal((await call("ingest", { type: "note", content })).status, 201);
  call = start(false);
  assert.equal((await (await call("items")).json()).items.length, 2);
  const query = async (question) => (await call("query", { question })).json();
  assert.equal((await query("flight")).sources[0].text, "Flight Tuesday");
  t.mock.method(global, "fetch", async (url, options) => {
    const body = JSON.parse(options.body);
    if (body.input)
      return Response.json({
        data: [
          {
            index: 0,
            embedding: body.input[0].includes("Budget") ? [0, 1] : [1, 0],
          },
        ],
      });
    assert.match(body.messages[1].content, /Flight Tuesday/);
    return Response.json({
      choices: [{ message: { content: "Tuesday [1]" } }],
    });
  });
  call = start(true);
  const result = await query("When do we depart?");
  assert.equal(result.answer, "Tuesday [1]");
  assert.equal(result.sources[0].title, "Flight Tuesday");
});
