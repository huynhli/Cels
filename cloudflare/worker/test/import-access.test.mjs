import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { onRequest } from "../../../functions/admin/_middleware.js";

function environment(authenticated) {
  const database = {
    prepare() {
      return { bind: () => ({ first: async () => authenticated ? { email: "admin@example.test" } : null }) };
    },
  };
  return { DB: database };
}

function request(path, cookie = "") {
  return new Request(`https://portfolio.example.test${path}`, { headers: { cookie } });
}

test("import authorization rejects visitors and accepts an existing admin session", async () => {
  const denied = await worker.fetch(request("/api/admin/import-access"), environment(false));
  assert.equal(denied.status, 403);

  const invalid = await worker.fetch(request("/api/admin/import-access", "__Host-portfolio_session=invalid"), environment(false));
  assert.equal(invalid.status, 403);

  const allowed = await worker.fetch(request("/api/admin/import-access", "__Host-portfolio_session=example"), environment(true));
  assert.equal(allowed.status, 200);
  assert.deepEqual(await allowed.json(), { authorized: true });
});

test("Pages protects the import page and forwards the admin cookie", async () => {
  for (const authenticated of [false, true]) {
    let served = false;
    const incoming = request("/admin/import/", authenticated ? "__Host-portfolio_session=example" : "");
    const response = await onRequest({
      request: incoming,
      env: { CMS_API: { fetch: (check) => worker.fetch(check, environment(authenticated)) } },
      next: () => { served = true; return new Response("import page"); },
    });
    assert.equal(response.status, authenticated ? 200 : 403);
    assert.equal(served, authenticated);
  }
});

test("Pages fails closed when the authorization service is unavailable", async () => {
  let served = false;
  const response = await onRequest({
    request: request("/admin/import/"),
    env: { CMS_API: { fetch: () => { throw new Error("unavailable"); } } },
    next: () => { served = true; return new Response("import page"); },
  });
  assert.equal(response.status, 503);
  assert.equal(served, false);
});
