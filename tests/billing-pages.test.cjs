const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { createHmac } = require("node:crypto");
const { test } = require("node:test");

const env = {
  SUPABASE_URL: "https://database.invalid",
  SUPABASE_SECRET_KEY: "fixture-database-key",
  RAZORPAY_KEY_ID: "fixture-gateway-id",
  RAZORPAY_KEY_SECRET: "fixture-gateway-signing-secret",
  RAZORPAY_WEBHOOK_SECRET: "fixture-independent-webhook-secret"
};
const user = { id: "00000000-0000-4000-8000-000000000001", email: "student@example.invalid" };
const order = {
  id: "order_Fixture0001", amount: 19900, currency: "INR", status: "paid",
  amount_due: 0, amount_paid: 19900, receipt: "cd_rcpt_fixture",
  notes: { userId: user.id, planId: "pro_yearly" }
};
const payment = {
  id: "pay_Fixture0001", order_id: order.id, amount: 19900, currency: "INR",
  status: "captured", captured: true
};
const confirmed = { status: "confirmed", plan: "pro_yearly", expiresAt: "2027-12-12T00:00:00Z" };
const route = (endpoint, body, headers = {}) => new Request("https://app.invalid" + endpoint, {
  method: "POST", headers: { "Content-Type": "application/json", ...headers },
  body: typeof body === "string" ? body : JSON.stringify(body)
});
const signature = (value, secret) => createHmac("sha256", secret).update(value).digest("hex");
const checkoutCallback = () => route("/api/subscription/verify", {
  orderId: order.id, paymentId: payment.id,
  signature: signature(`${order.id}|${payment.id}`, env.RAZORPAY_KEY_SECRET)
}, { Authorization: "Bearer student-session-fixture" });
const webhookEvent = () => JSON.stringify({
  event: "payment.captured",
  payload: { payment: { entity: { id: payment.id, order_id: order.id } } }
}, null, 2);
const webhook = () => {
  const body = webhookEvent();
  return route("/api/subscription/webhook", body, {
    "X-Razorpay-Signature": signature(body, env.RAZORPAY_WEBHOOK_SECRET)
  });
};

async function pages() {
  const source = await readFile("functions/api/[[path]].js", "utf8");
  return (await import("data:text/javascript;base64," + Buffer.from(source).toString("base64"))).onRequest;
}
function fixtureFetch(t, { ready = true, providerPayment = payment, persist = () => Response.json(confirmed) } = {}) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const loc = new URL(url);
    calls.push({ endpoint: loc.pathname, method: init.method || "GET" });
    if (loc.hostname === "database.invalid") {
      assert.equal(init.headers.apikey, env.SUPABASE_SECRET_KEY);
      if (loc.pathname === "/auth/v1/user") {
        assert.equal(init.headers.Authorization, "Bearer student-session-fixture");
        return Response.json(user);
      }
      if (loc.pathname === "/rest/v1/users") return Response.json([{ id: user.id }]);
      if (loc.pathname === "/rest/v1/rpc/cleandoc_payment_ready") return Response.json(ready);
      if (loc.pathname === "/rest/v1/rpc/cleandoc_settle_razorpay_payment") {
        assert.deepEqual(JSON.parse(init.body), {
          p_user_id: user.id, p_order_id: order.id, p_payment_id: payment.id,
          p_plan: "pro_yearly", p_amount: 19900
        });
        return persist();
      }
    }
    if (loc.hostname === "api.razorpay.com") {
      assert.equal(init.headers.Authorization, "Basic " + Buffer.from("fixture-gateway-id:fixture-gateway-signing-secret").toString("base64"));
      if (loc.pathname === "/v1/orders" && init.method === "POST") {
        const payload = JSON.parse(init.body);
        assert.equal(payload.amount, 19900);
        assert.deepEqual(payload.notes, order.notes);
        assert.match(payload.receipt, /^cd_rcpt_[a-f0-9]{32}$/);
        return Response.json(order);
      }
      if (loc.pathname === "/v1/orders/" + order.id) return Response.json(order);
      if (loc.pathname === "/v1/payments/" + payment.id) return Response.json(providerPayment);
    }
    throw new Error("Unexpected fixture request");
  });
  return calls;
}
function rpcCalls(calls) {
  return calls.filter(({ endpoint }) => endpoint.endsWith("/cleandoc_settle_razorpay_payment")).length;
}

test("checkout waits for transactional persistence to be available before creating an order", async (t) => {
  const onRequest = await pages();
  const calls = fixtureFetch(t, { ready: false });
  const res = await onRequest({ request: route("/api/subscription/checkout", { planId: "pro_yearly" }, {
    Authorization: "Bearer student-session-fixture"
  }), env });
  assert.equal(res.status, 503);
  assert.ok(calls.some(c => c.endpoint.endsWith("/cleandoc_payment_ready")));
  assert.ok(!calls.some(c => c.endpoint.startsWith("/v1/")));
});

test("checkout attaches the server-selected amount, owner and plan", async (t) => {
  const onRequest = await pages();
  fixtureFetch(t);
  const res = await onRequest({ request: route("/api/subscription/checkout", { planId: "pro_yearly" }, {
    Authorization: "Bearer student-session-fixture"
  }), env });
  assert.equal(res.status, 200);
  const { checkout } = await res.json();
  assert.equal(checkout.plan.id, "pro_yearly");
  assert.equal(checkout.amount, 19900);
  assert.equal(checkout.orderId, order.id);
});

test("an ordinary captured payment loads the provider order and confirms settlement", async (t) => {
  const onRequest = await pages();
  const calls = fixtureFetch(t);
  const res = await onRequest({ request: checkoutCallback(), env });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).plan, "pro_yearly");
  assert.equal(rpcCalls(calls), 1);
  assert.ok(calls.some(c => c.endpoint.endsWith(order.id)));
  assert.ok(calls.some(c => c.endpoint.endsWith(payment.id)));
});

test("authorized payment awaits capture without touching the settlement RPC", async (t) => {
  const onRequest = await pages();
  const calls = fixtureFetch(t, { providerPayment: { ...payment, status: "authorized", captured: false } });
  const res = await onRequest({ request: checkoutCallback(), env });
  assert.equal(res.status, 409);
  assert.equal(rpcCalls(calls), 0);
});

test("database persistence failure does not report payment success", async (t) => {
  const onRequest = await pages();
  fixtureFetch(t, { persist: () => Response.json({ fixtureError: true }, { status: 503 }) });
  const res = await onRequest({ request: checkoutCallback(), env });
  assert.equal(res.status, 503);
  const body = await res.json();
  assert.equal(body.status, "error");
  assert.match(body.message, /do not pay again/);
});

test("valid captured webhook uses the confirmed settlement and accepts a recorded replay", async (t) => {
  const onRequest = await pages();
  let settlements = 0;
  const calls = fixtureFetch(t, { persist: () => Response.json({ ...confirmed, replayed: settlements++ > 0 }) });
  for (let i = 0; i < 2; i++) {
    const res = await onRequest({ request: webhook(), env });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { status: "success", received: true });
  }
  assert.equal(rpcCalls(calls), 2);
});

test("missing webhook configuration reports retryable failure without contacting providers", async (t) => {
  const onRequest = await pages();
  const calls = fixtureFetch(t);
  const res = await onRequest({ request: webhook(), env: { ...env, RAZORPAY_WEBHOOK_SECRET: "" } });
  assert.equal(res.status, 503);
  assert.equal(calls.length, 0);
});
