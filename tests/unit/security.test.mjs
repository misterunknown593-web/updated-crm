import test from "node:test";
import assert from "node:assert/strict";
import { readJsonBody } from "../../lib/request.ts";
import { createSession, validSession } from "../../lib/session.ts";
test("streamed body limits apply even when Content-Length is missing", async () => {
  const request = new Request("http://example.invalid", {
    method: "POST",
    body: "x".repeat(100),
    duplex: "half",
  });
  await assert.rejects(
    readJsonBody(request, 50),
    (error) => error.status === 413,
  );
  const malformed = new Request("http://example.invalid", {
    method: "POST",
    body: "{",
  });
  await assert.rejects(
    readJsonBody(malformed),
    (error) => error.status === 400,
  );
  const valid = new Request("http://example.invalid", {
    method: "POST",
    body: JSON.stringify({ safe: true }),
  });
  assert.deepEqual(await readJsonBody(valid), { safe: true });
});
test("signed sessions fail closed for tampering, expiry, missing secrets and secret rotation", async () => {
  const original = process.env.SESSION_SECRET;
  try {
    process.env.SESSION_SECRET = "a".repeat(32);
    const token = await createSession();
    assert.equal(await validSession(token), true);
    assert.equal(await validSession(token + "x"), false);
    assert.equal(await validSession("1.nonce.signature"), false);
    assert.equal(await validSession("9".repeat(300)), false);
    process.env.SESSION_SECRET = "b".repeat(32);
    assert.equal(await validSession(token), false);
    delete process.env.SESSION_SECRET;
    assert.equal(await validSession(token), false);
    await assert.rejects(createSession());
  } finally {
    if (original === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = original;
  }
});
