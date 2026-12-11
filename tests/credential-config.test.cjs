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
