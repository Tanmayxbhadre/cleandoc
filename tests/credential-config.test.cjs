const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { test } = require("node:test");

const env = {
  SUPABASE_URL: "https://database.invalid",
  SUPABASE_SECRET_KEY: "sb_secret_mock_fixture"
};
const request = (path, init) => new Request("https://app.invalid" + path, init);
const loadPages = async () => {
  const source = await readFile("functions/api/[[path]].js", "utf8");
  return import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
};

test("Pages health and pricing stay available without secrets", async () => {
  const { onRequest } = await loadPages();
  const health = await onRequest({ request: request("/api/health"), env: {} });
  assert.equal(health.status, 200);
  const plans = await onRequest({ request: request("/api/subscription/plans"), env: {} });
  assert.equal((await plans.json()).paymentConfig.ready, false);
});

test("Pages database requests require server-side configuration", async (t) => {
  const { onRequest } = await loadPages();
  const network = t.mock.method(globalThis, "fetch", () => { throw new Error("No network expected"); });
  const res = await onRequest({ request: request("/api/auth/me"), env: {} });
  assert.equal(res.status, 503);
  assert.equal(network.mock.callCount(), 0);
});

test("Pages keeps public pricing and reports unavailable checkout with no payment keys", async (t) => {
  const { onRequest } = await loadPages();
  const plans = await onRequest({ request: request("/api/subscription/plans"), env });
  assert.equal(plans.status, 200);
  assert.equal((await plans.json()).paymentConfig.ready, false);
  const network = t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url).pathname;
    assert.equal(init.headers.apikey, env.SUPABASE_SECRET_KEY);
    if (path === "/auth/v1/user") {
      assert.equal(init.headers.Authorization, "Bearer fixture-token");
      return Response.json({ id: "mock-user", email: "student@example.invalid" });
    }
    if (path === "/rest/v1/users") {
      assert.equal(init.headers.Authorization, undefined);
      return Response.json([{ id: "mock-user" }]);
    }
    throw new Error("Unexpected mock request");
  });
  const res = await onRequest({ request: request("/api/subscription/checkout", {
    method: "POST",
    headers: { Authorization: "Bearer fixture-token", "Content-Type": "application/json" },
    body: JSON.stringify({ planId: "pro_monthly" })
  }), env });
  assert.equal(res.status, 503);
  assert.equal(network.mock.callCount(), 2);
});

test("Pages exposes readiness but not credential data", async () => {
  const { onRequest } = await loadPages();
  const plans = await onRequest({ request: request("/api/subscription/plans"), env: {
    ...env, RAZORPAY_KEY_ID: "mock-key-id", RAZORPAY_KEY_SECRET: "mock-key-secret"
  } });
  assert.deepEqual((await plans.json()).paymentConfig, { provider: "razorpay", ready: true });
});

test("Express Razorpay does not simulate payments when credentials are missing", async (t) => {
  for (const name of ["PAYMENT_KEY_ID", "PAYMENT_KEY_SECRET", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"]) {
    const previous = process.env[name];
    delete process.env[name];
    t.after(() => { if (previous !== undefined) process.env[name] = previous; });
  }
  const { RazorpayProvider } = require("../services/paymentService");
  const provider = new RazorpayProvider({});
  await assert.rejects(provider.createCheckout({ user: { id: "test-student" }, planId: "pro_monthly" }), /temporarily unavailable/);
});

for (const configuration of [
  { name: "legacy JWT", binding: "SUPABASE_SERVICE_ROLE_KEY", value: "eyJmaXh0dXJl.Zml4dHVyZQ.Zml4dHVyZQ", legacy: true },
  { name: "opaque secret", binding: "SUPABASE_SECRET_KEY", value: "sb_secret_mock_fixture", legacy: false }
]) {
  test(`Pages loads the paid plan and files with ${configuration.name}`, async (t) => {
    const { onRequest } = await loadPages();
    const mockEnv = {
      SUPABASE_URL: "https://database.invalid",
      [configuration.binding]: configuration.value,
      ...(configuration.legacy ? {} : { SUPABASE_PUBLISHABLE_KEY: "sb_publishable_mock_fixture" })
    };
    t.mock.method(globalThis, "fetch", async (url, init) => {
      const path = new URL(url).pathname;
      if (path === "/auth/v1/user") {
        assert.equal(init.headers.apikey, mockEnv.SUPABASE_PUBLISHABLE_KEY || configuration.value);
        assert.equal(init.headers.Authorization, "Bearer fixture-token");
        return Response.json({ id: "mock-user", email: "student@example.invalid" });
      }
      assert.equal(init.headers.apikey, configuration.value);
      assert.equal(init.headers.Authorization, configuration.legacy ? `Bearer ${configuration.value}` : undefined);
      if (path === "/rest/v1/users") {
        return Response.json([{ id: "mock-user", plan: "pro_lifetime", subscription_status: "active" }]);
      }
      if (path === "/rest/v1/subscriptions") return Response.json([]);
      if (path === "/rest/v1/uploaded_documents") {
        const rows = [1, 2, 3].map(id => ({ id, display_name: "Practice file " + id }));
        return Response.json(rows);
      }
      throw new Error("Unexpected fixture request");
    });
    const options = { headers: { Authorization: "Bearer fixture-token" } };
    const plan = await onRequest({ request: request("/api/subscription/me", options), env: mockEnv });
    assert.equal(plan.status, 200);
    const { subscription } = await plan.json();
    assert.equal(subscription.planId, "pro_lifetime");
    assert.equal(subscription.isPro, true);
    assert.equal(subscription.documentLimit, 50);
    assert.equal(subscription.documentCount, 3);

    const files = await onRequest({ request: request("/api/dropbox/files", options), env: mockEnv });
    assert.equal(files.status, 200);
    assert.equal((await files.json()).files.length, 3);
  });
}

test("Pages returns a private document stream on its own origin when storage needs the signed fallback", async (t) => {
  const { onRequest } = await loadPages();
  const paths = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const path = new URL(url).pathname;
    paths.push(path);
    if (path === "/auth/v1/user") return Response.json({ id: "mock-user", email: "fixture@example.invalid" });
    if (path === "/rest/v1/users") return Response.json([{ id: "mock-user" }]);
    if (path === "/rest/v1/uploaded_documents") {
      return Response.json([{ id: "sample", user_id: "mock-user", storage_path: "sample.pdf", original_name: "Sample.pdf" }]);
    }
    if (path === "/storage/v1/object/cleandoc-files/sample.pdf") return new Response(null, { status: 503 });
    if (path === "/storage/v1/object/sign/cleandoc-files/sample.pdf") {
      return Response.json({ signedURL: "/object/fixture-signed/sample.pdf" });
    }
    if (path === "/storage/v1/object/fixture-signed/sample.pdf") {
      assert.deepEqual(init, { redirect: "error" });
      return new Response("synthetic fixture");
    }
    throw new Error("Unexpected fixture request");
  });
  const result = await onRequest({ request: request("/api/dropbox/files/sample/view", {
    headers: { Authorization: "Bearer local-fixture" }
  }), env });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("location"), null);
  assert.equal(result.headers.get("content-type"), "application/pdf");
  assert.equal(result.headers.get("cache-control"), "private, no-store");
  assert.equal(await result.text(), "synthetic fixture");
  assert.equal(paths.length, 6);
});
