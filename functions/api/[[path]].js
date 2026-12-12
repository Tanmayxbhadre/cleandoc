/**
 * Cloudflare Pages Serverless API Router for CleanDoc
 * Natively handles /api/* routes directly with Supabase Auth & Database
 * Zero external VPS dependencies, 100% serverless uptime.
 */

const SUPABASE_URL = "https://xzhpduhbcbujziblbyhu.supabase.co";
const SUPABASE_BUCKET = "cleandoc-files";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS, PATCH",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Requested-With",
  "Access-Control-Max-Age": "86400"
};

const PLANS = {
  FREE: {
    id: "free",
    name: "CleanDoc Free",
    price: 0,
    priceDisplay: "₹0",
    documentLimit: 15,
    documentLimitDisplay: "15 documents",
    features: { ai_summary: false, ai_organization: false, advanced_search: false, remove_ads: false }
  },
  PRO_MONTHLY: {
    id: "pro_monthly",
    name: "CleanDoc Pro (1 Month)",
    price: 2900,
    priceDisplay: "₹29 / month",
    documentLimit: 50,
    documentLimitDisplay: "50 active documents",
    features: { ai_summary: true, ai_organization: true, advanced_search: true, remove_ads: true }
  },
  PRO_YEARLY: {
    id: "pro_yearly",
    name: "CleanDoc Pro (1 Year)",
    price: 19900,
    priceDisplay: "₹199 / year",
    documentLimit: 50,
    documentLimitDisplay: "50 active documents",
    features: { ai_summary: true, ai_organization: true, advanced_search: true, remove_ads: true }
  },
  PRO_LIFETIME: {
    id: "pro_lifetime",
    name: "CleanDoc Pro (Lifetime)",
    price: 49900,
    priceDisplay: "₹499 one-time",
    documentLimit: 50,
    documentLimitDisplay: "50 active documents",
    features: { ai_summary: true, ai_organization: true, advanced_search: true, remove_ads: true }
  }
};

const ALLOWED_EXTENSIONS = new Set([
  ".doc", ".docx", ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp",
  ".c", ".cpp", ".h", ".hpp", ".java", ".py", ".js", ".html", ".css", ".txt", ".zip"
]);

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

function getFileExtension(filename) {
  const idx = String(filename || "").lastIndexOf(".");
  return idx >= 0 ? String(filename).slice(idx).toLowerCase() : "";
}

function detectFileType(filename) {
  const ext = getFileExtension(filename);
  if (ext === ".pdf") return "pdf";
  if (ext === ".doc" || ext === ".docx") return "document";
  if ([".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(ext)) return "image";
  if ([".c", ".cpp", ".h", ".hpp", ".java", ".py", ".js", ".html", ".css", ".txt"].includes(ext)) return "code";
  if (ext === ".zip") return "archive";
  return "other";
}

function sanitizeBaseName(filename) {
  const ext = getFileExtension(filename);
  const base = String(filename || "file").slice(0, filename.length - ext.length);
  return base
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 80) || "study-file";
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const ACADEMIC_STOP_WORDS = new Set([
  "practical", "practicals", "prac", "assignment", "assignments", "asgn",
  "notes", "note", "lab", "experiment", "exp", "file", "files", "report",
  "reports", "doc", "docx", "pdf", "code", "submission", "manual"
]);

function detectSection(sections, fileName) {
  const normalized = normalizeText(fileName);
  let bestMatch = null;
  let bestScore = 0;

  for (const section of (sections || [])) {
    let score = 0;
    const normName = normalizeText(section.name);
    const rawTokens = normName.split(" ").filter(t => t.length > 0);
    const meaningfulTokens = rawTokens.filter(t => !ACADEMIC_STOP_WORDS.has(t) && t.length >= 2);
    const nameTokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;

    for (const token of nameTokens) {
      const pattern = new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (pattern.test(normalized)) score = Math.max(score, token.length);
    }

    for (const alias of (Array.isArray(section.aliases) ? section.aliases : [])) {
      const normAlias = normalizeText(alias);
      if (!normAlias) continue;
      const pattern = new RegExp(`\\b${normAlias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (pattern.test(normalized)) score = Math.max(score, normAlias.length + 5);
    }

    if (score > bestScore) { bestScore = score; bestMatch = section; }
  }

  return bestMatch && bestScore >= 2
    ? { sectionId: bestMatch.id, sectionName: bestMatch.name }
    : { sectionId: null, sectionName: "Unsorted" };
}

function getPlanConfig(planId) {
  const id = String(planId || "free").toLowerCase();
  if (id === "pro_monthly" || id === "pro" || id === "monthly") return PLANS.PRO_MONTHLY;
  if (id === "pro_yearly" || id === "yearly") return PLANS.PRO_YEARLY;
  if (id === "pro_lifetime" || id === "lifetime") return PLANS.PRO_LIFETIME;
  return PLANS.FREE;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS
    }
  });
}

function errorResponse(message, status = 400) {
  return jsonResponse({ status: "error", message }, status);
}

function extractName(user, fallback = "") {
  if (!user) return fallback || "User";
  if (user.user_metadata?.name) return user.user_metadata.name;
  if (user.user_metadata?.full_name) return user.user_metadata.full_name;
  if (user.user_metadata?.display_name) return user.user_metadata.display_name;
  if (user.name) return user.name;
  if (fallback) return fallback;
  if (user.email) return user.email.split("@")[0];
  return "User";
}

function getSupabaseUrl(env) {
  return env?.SUPABASE_URL || SUPABASE_URL;
}

function getSupabaseKey(env) {
  return env?.SUPABASE_SECRET_KEY?.trim() || env?.SUPABASE_SERVICE_ROLE_KEY?.trim() || "";
}


// Browser-auth operations must use the public app key when the database uses an opaque server secret.
function getSupabaseAuthKey(env) {
  return env?.SUPABASE_PUBLISHABLE_KEY?.trim() || env?.SUPABASE_ANON_KEY?.trim() ||
    env?.SUPABASE_SERVICE_ROLE_KEY?.trim() || getSupabaseKey(env);
}

// Legacy service-role JWTs must also be sent as Bearer tokens for REST/storage.
// Opaque Supabase secret keys belong only in apikey. User-session auth is separate.
function getSupabaseServerHeaders(key) {
  const headers = { apikey: key };
  if (/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(key)) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function getRazorpayKeyId(env) {
  return env?.RAZORPAY_KEY_ID?.trim() || env?.PAYMENT_KEY_ID?.trim() || "";
}

function getRazorpayKeySecret(env) {
  return env?.RAZORPAY_KEY_SECRET?.trim() || env?.PAYMENT_KEY_SECRET?.trim() || "";
}

function getRazorpayWebhookSecret(env) {
  return env?.RAZORPAY_WEBHOOK_SECRET?.trim() || env?.PAYMENT_WEBHOOK_SECRET?.trim() || "";
}

const razorpayOrderId = /^order_[A-Za-z0-9]+$/;
const razorpayPaymentId = /^pay_[A-Za-z0-9]+$/;
const cleanDocOwnerId = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const maxRazorpayWebhookBytes = 128 * 1024;
const confirmationPending = "We could not confirm your payment yet. If you were charged, do not pay again. Contact support with your order reference.";
const razorpayAuthHeader = (keyId, keySecret) => "Basic " + btoa(`${keyId}:${keySecret}`);

async function verifyRazorpayHmac(data, signature, secret) {
  if (!secret || typeof signature !== "string" || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g), pair => parseInt(pair, 16));
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]
  );
  return crypto.subtle.verify("HMAC", key, bytes, data);
}

async function readRazorpayWebhookBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxRazorpayWebhookBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

async function readRazorpayResource(kind, id, authHeader) {
  const response = await fetch(`https://api.razorpay.com/v1/${kind}/${encodeURIComponent(id)}`, {
    headers: { Authorization: authHeader },
    signal: AbortSignal.timeout(7000)
  });
  if (!response.ok) throw new Error("Razorpay verification unavailable");
  return response.json();
}

async function billingDatabaseReady(supabaseUrl, supabaseKey) {
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/cleandoc_payment_ready`, {
      headers: getSupabaseServerHeaders(supabaseKey),
      signal: AbortSignal.timeout(4000)
    });
    return res.ok && await res.json() === true;
  } catch {
    return false;
  }
}

async function settleRazorpayPayment({ orderId, paymentId, expectedUserId, env, supabaseUrl, supabaseKey }) {
  const keyId = getRazorpayKeyId(env);
  const keySecret = getRazorpayKeySecret(env);
  if (!keyId || !keySecret || !supabaseKey) return { status: "unavailable" };
  const authHeader = razorpayAuthHeader(keyId, keySecret);

  try {
    const order = await readRazorpayResource("orders", orderId, authHeader);
    if (order?.id !== orderId || typeof order.receipt !== "string" || !order.receipt.startsWith("cd_rcpt_")) {
      return { status: "not_cleandoc" };
    }

    const owner = order.notes?.userId;
    const plan = getPlanConfig(order.notes?.planId);
    if (typeof owner !== "string" || !cleanDocOwnerId.test(owner) ||
        (expectedUserId && owner !== expectedUserId) ||
        plan.id === "free" || order.notes?.planId !== plan.id ||
        order.currency !== "INR" || order.amount !== plan.price) {
      return { status: "invalid" };
    }

    const payment = await readRazorpayResource("payments", paymentId, authHeader);
    if (payment?.id !== paymentId || payment.order_id !== orderId ||
        payment.currency !== "INR" || payment.amount !== plan.price) {
      return { status: "invalid" };
    }
    if (payment.status === "refunded" || (Number.isInteger(payment.amount_refunded) && payment.amount_refunded > 0)) {
      return { status: "invalid" };
    }
    if (payment.status !== "captured" || payment.captured !== true ||
        order.status !== "paid" || order.amount_paid !== plan.price || order.amount_due !== 0) {
      return { status: "pending" };
    }

    const response = await fetch(`${supabaseUrl}/rest/v1/rpc/cleandoc_settle_razorpay_payment`, {
      method: "POST",
      headers: { ...getSupabaseServerHeaders(supabaseKey), "Content-Type": "application/json" },
      body: JSON.stringify({
        p_user_id: owner,
        p_order_id: orderId,
        p_payment_id: paymentId,
        p_plan: plan.id,
        p_amount: plan.price
      }),
      signal: AbortSignal.timeout(7000)
    });
    if (!response.ok) return { status: "unavailable" };
    const result = await response.json();
    if (result?.status === "conflict") return { status: "invalid" };
    if (result?.status !== "confirmed" || typeof result.plan !== "string") return { status: "unavailable" };
    return result;
  } catch {
    return { status: "unavailable" };
  }
}

async function ensureUserInPublicUsers(user, supabaseUrl, supabaseKey) {
  if (!user || !user.id) return null;
  try {
    const res = await fetch(`${supabaseUrl}/rest/v1/users?id=eq.${encodeURIComponent(user.id)}&select=id,plan,subscription_status,subscription_end,document_limit`, {
      headers: { ...getSupabaseServerHeaders(supabaseKey) }
    });
    const users = await res.json().catch(() => []);
    if (Array.isArray(users) && users.length > 0) {
      return users[0];
    }

    // Insert user into public.users so foreign key constraints on uploaded_documents/sections never fail
    const insertRes = await fetch(`${supabaseUrl}/rest/v1/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...getSupabaseServerHeaders(supabaseKey),
        "Prefer": "return=representation"
      },
      body: JSON.stringify({
        id: user.id,
        name: user.name || "User",
        email: user.email || "",
        password: "SUPABASE_AUTH_MANAGED",
        plan: "free",
        subscription_status: "inactive",
        document_limit: 15
      })
    });
    const inserted = await insertRes.json().catch(() => null);
    return Array.isArray(inserted) ? inserted[0] : inserted;
  } catch (err) {
    console.error("ensureUserInPublicUsers error:", err);
    return null;
  }
}

async function getUserQuotaInfo(userId, supabaseUrl, supabaseKey) {
  // 1. Fetch user record
  const userRes = await fetch(`${supabaseUrl}/rest/v1/users?id=eq.${encodeURIComponent(userId)}&select=plan,subscription_status,subscription_start,subscription_end,document_limit`, {
    headers: { ...getSupabaseServerHeaders(supabaseKey) }
  });
  const userDataArr = await userRes.json().catch(() => []);
  const userRecord = Array.isArray(userDataArr) ? userDataArr[0] : null;

  // 2. Fetch latest subscription record
  const subRes = await fetch(`${supabaseUrl}/rest/v1/subscriptions?user_id=eq.${encodeURIComponent(userId)}&order=created_at.desc&limit=1`, {
    headers: { ...getSupabaseServerHeaders(supabaseKey) }
  });
  const subDataArr = await subRes.json().catch(() => []);
  const latestSub = Array.isArray(subDataArr) ? subDataArr[0] : null;

  let planId = "free";
  let status = userRecord?.subscription_status || "inactive";
  let subscriptionEnd = userRecord?.subscription_end || null;
  let subscriptionStart = userRecord?.subscription_start || null;

  if (latestSub) {
    planId = latestSub.plan || "pro";
    status = latestSub.status || "active";
    subscriptionEnd = latestSub.expires_at || subscriptionEnd;
    subscriptionStart = latestSub.started_at || subscriptionStart;
  } else if (userRecord?.plan) {
    planId = userRecord.plan.toLowerCase();
  }

  // Grace period check (5 days)
  const GRACE_PERIOD_DAYS = 5;
  const now = new Date();
  if (subscriptionEnd && planId !== "free" && planId !== "pro_lifetime") {
    const endDate = new Date(subscriptionEnd);
    if (now > endDate) {
      const daysPassed = Math.floor((now - endDate) / (1000 * 60 * 60 * 24));
      if (daysPassed < GRACE_PERIOD_DAYS) {
        status = "grace_period";
      } else {
        planId = "free";
        status = "expired";
      }
    }
  }

  const isPro = (planId.startsWith("pro") || planId === "pro") &&
    (status === "active" || status === "grace_period" || status === "cancelled");
  const docLimit = isPro ? 50 : (userRecord?.document_limit || 15);

  // 3. Exact count of current documents
  const countRes = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?user_id=eq.${encodeURIComponent(userId)}&select=id`, {
    headers: { ...getSupabaseServerHeaders(supabaseKey), "Prefer": "count=exact" }
  });
  const countHeader = countRes.headers.get("content-range") || "";
  let existingCount = 0;
  if (countHeader.includes("/")) {
    existingCount = parseInt(countHeader.split("/")[1], 10) || 0;
  } else {
    const items = await countRes.json().catch(() => []);
    existingCount = Array.isArray(items) ? items.length : 0;
  }

  return { planId, isPro, docLimit, existingCount };
}

async function getAuthenticatedUser(request, env) {
  const authHeader = request.headers.get("Authorization") || "";
  const token = /^Bearer\s+/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, "").trim() : "";

  if (!token) return null;

  const supabaseUrl = getSupabaseUrl(env);
  const supabaseKey = getSupabaseKey(env);

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        "apikey": getSupabaseAuthKey(env),
        "Authorization": `Bearer ${token}`
      }
    });

    if (!res.ok) return null;
    const user = await res.json();
    const name = extractName(user);
    // Ensure user row exists in public.users to satisfy database foreign keys
    await ensureUserInPublicUsers({ id: user.id, name, email: user.email || "" }, supabaseUrl, supabaseKey);

    return {
      id: user.id,
      name,
      email: user.email || "",
      token
    };
  } catch (err) {
    return null;
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const pathname = url.pathname.replace(/\/+$/, "");

  // Handle CORS preflight
  if (method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: CORS_HEADERS
    });
  }

  const supabaseUrl = getSupabaseUrl(env);
  const supabaseKey = getSupabaseKey(env);

  try {
    /* ── 1. Health Check ─────────────────────────────────────────── */
    if (pathname === "/api/health" || pathname === "/health") {
      return jsonResponse({
        status: "ok",
        service: "CleanDoc Serverless API",
        timestamp: new Date().toISOString()
      });
    }

    if (pathname === "/api/subscription/plans" && method === "GET") {
      const ready = Boolean(getRazorpayKeyId(env) && getRazorpayKeySecret(env) && supabaseKey);
      return jsonResponse({
        status: "success",
        plans: PLANS,
        paymentConfig: { provider: "razorpay", ready }
      });
    }

    if (!supabaseKey && pathname.startsWith("/api/")) {
      return errorResponse("Service temporarily unavailable", 503);
    }

    /* ── 2. POST /api/signup ─────────────────────────────────────── */
    if (pathname === "/api/signup" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || "").trim();
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");

      if (!name || !email || !password) {
        return errorResponse("Name, email, and password are required", 400);
      }

      if (password.length < 6) {
        return errorResponse("Password must be at least 6 characters long", 400);
      }

      // Create user via Supabase Admin API (auto-confirmed)
      const createRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey)
        },
        body: JSON.stringify({
          email,
          password,
          email_confirm: true,
          user_metadata: { name }
        })
      });

      const createData = await createRes.json();

      if (!createRes.ok || !createData?.id) {
        const errMsg = createData?.message || createData?.msg || "Failed to create account";
        const isExists = errMsg.toLowerCase().includes("already registered") ||
                         errMsg.toLowerCase().includes("already exists");
        return errorResponse(isExists ? "An account with this email already exists. Please log in instead." : errMsg, isExists ? 409 : 400);
      }

      const userId = createData.id;

      // Upsert into public.users table for relational integrity
      await fetch(`${supabaseUrl}/rest/v1/users`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey),
          "Prefer": "resolution=merge-duplicates"
        },
        body: JSON.stringify({
          id: userId,
          name: name,
          email: email,
          password: "SUPABASE_AUTH_MANAGED"
        })
      }).catch(() => {});

      // Sign in immediately to generate session token
      const tokenRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": getSupabaseAuthKey(env)
        },
        body: JSON.stringify({ email, password })
      });

      const tokenData = await tokenRes.json();

      return jsonResponse({
        status: "success",
        message: "Signup successful",
        user: {
          id: String(userId),
          name,
          email
        },
        token: tokenData.access_token || null,
        session: tokenData.access_token ? tokenData : null
      }, 201);
    }

    /* ── 3. POST /api/login ──────────────────────────────────────── */
    if (pathname === "/api/login" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");

      if (!email || !password) {
        return errorResponse("Email and password are required", 400);
      }

      let tokenRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": getSupabaseAuthKey(env)
        },
        body: JSON.stringify({ email, password })
      });

      let tokenData = await tokenRes.json();

      // Handle unconfirmed email auto-fix
      if (!tokenRes.ok && tokenData?.error_description?.toLowerCase().includes("email not confirmed")) {
        // Find user and auto-confirm
        const listRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
          headers: { ...getSupabaseServerHeaders(supabaseKey) }
        });
        const listData = await listRes.json();
        const unconfirmed = listData?.users?.find(u => u.email === email);
        if (unconfirmed) {
          await fetch(`${supabaseUrl}/auth/v1/admin/users/${unconfirmed.id}`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              ...getSupabaseServerHeaders(supabaseKey)
            },
            body: JSON.stringify({ email_confirm: true })
          });
          // Retry login
          tokenRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "apikey": getSupabaseAuthKey(env) },
            body: JSON.stringify({ email, password })
          });
          tokenData = await tokenRes.json();
        }
      }

      if (!tokenRes.ok || !tokenData.access_token) {
        return errorResponse(tokenData.error_description || tokenData.message || "Invalid email or password", 401);
      }

      const user = tokenData.user;
      const userName = extractName(user);

      // Ensure user exists in public.users
      await fetch(`${supabaseUrl}/rest/v1/users`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey),
          "Prefer": "resolution=merge-duplicates"
        },
        body: JSON.stringify({
          id: user.id,
          name: userName,
          email: (user.email || "").toLowerCase(),
          password: "SUPABASE_AUTH_MANAGED"
        })
      }).catch(() => {});

      return jsonResponse({
        status: "success",
        message: "Login successful",
        user: {
          id: String(user.id),
          name: userName,
          email: user.email || ""
        },
        token: tokenData.access_token,
        session: tokenData
      });
    }

    /* ── 4. GET /api/auth/me ─────────────────────────────────────── */
    if (pathname === "/api/auth/me" && method === "GET") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) {
        return errorResponse("Unauthorized", 401);
      }
      return jsonResponse({
        status: "success",
        user: {
          id: user.id,
          name: user.name,
          email: user.email
        }
      });
    }

    /* ── 5. POST /api/forgot-password ────────────────────────────── */
    if (pathname === "/api/forgot-password" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      const email = String(body.email || "").trim().toLowerCase();

      if (!email) {
        return errorResponse("Please enter a valid email address", 400);
      }

      const origin = url.origin || "https://cleandoc.tech";
      const redirectTo = `${origin}/reset-password.html`;

      await fetch(`${supabaseUrl}/auth/v1/recover`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": getSupabaseAuthKey(env)
        },
        body: JSON.stringify({ email, redirect_to: redirectTo })
      }).catch(() => {});

      return jsonResponse({
        status: "success",
        message: "If an account exists with this email, we've sent you a password reset link."
      });
    }

    /* ── 6. POST /api/reset-password ─────────────────────────────── */
    if (pathname === "/api/reset-password" && method === "POST") {
      const body = await request.json().catch(() => ({}));
      const token = String(body.token || body.access_token || "").trim();
      const password = String(body.password || "");

      if (!password || password.length < 6) {
        return errorResponse("Password must be at least 6 characters long", 400);
      }

      if (!token) {
        return errorResponse("This password reset link is invalid or has expired.", 400);
      }

      // Verify token
      let userId = null;
      const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: { "apikey": getSupabaseAuthKey(env), "Authorization": `Bearer ${token}` }
      });
      if (userRes.ok) {
        const u = await userRes.json();
        userId = u.id;
      }

      if (!userId) {
        return errorResponse("This password reset link is invalid or has expired.", 400);
      }

      const updateRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${userId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey)
        },
        body: JSON.stringify({ password })
      });

      if (!updateRes.ok) {
        const updateData = await updateRes.json().catch(() => ({}));
        return errorResponse(updateData.message || "Failed to update password", 500);
      }

      return jsonResponse({
        status: "success",
        message: "Password updated successfully! You can now log in with your new password."
      });
    }

    /* ── 7. POST /api/auth/change-password ───────────────────────── */
    if ((pathname === "/api/auth/change-password" || pathname === "/api/change-password") && method === "POST") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const body = await request.json().catch(() => ({}));
      const password = String(body.password || "").trim();
      if (!password || password.length < 6) {
        return errorResponse("New password must be at least 6 characters long", 400);
      }

      const updateRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${user.id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey)
        },
        body: JSON.stringify({ password })
      });

      if (!updateRes.ok) return errorResponse("Failed to change password", 500);

      return jsonResponse({ status: "success", message: "Password changed successfully!" });
    }

    /* ── 8. GET /api/auth/google ─────────────────────────────────── */
    if (pathname === "/api/auth/google" && method === "GET") {
      const origin = url.origin || "https://cleandoc.tech";
      const redirectTo = `${origin}/dashboard.html`;
      const googleAuthUrl = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
      return Response.redirect(googleAuthUrl, 302);
    }

    /* ── 9. Sections Routes ──────────────────────────────────────── */
    if (pathname === "/api/sections" && method === "GET") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      // Attempt ordered by position, falling back to created_at
      let res = await fetch(`${supabaseUrl}/rest/v1/sections?user_id=eq.${user.id}&order=position.asc,created_at.asc`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      if (!res.ok) {
        res = await fetch(`${supabaseUrl}/rest/v1/sections?user_id=eq.${user.id}&order=created_at.asc`, {
          headers: { ...getSupabaseServerHeaders(supabaseKey) }
        });
      }
      const data = await res.json();
      const sections = (Array.isArray(data) ? data : []).map(s => ({
        _id: String(s.id),
        id: String(s.id),
        userId: String(s.user_id),
        name: s.name,
        aliases: s.aliases || [],
        position: typeof s.position === "number" ? s.position : 0,
        createdAt: s.created_at,
        updatedAt: s.updated_at
      }));

      return jsonResponse({ status: "success", sections });
    }

    if (pathname === "/api/sections" && method === "POST") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const body = await request.json().catch(() => ({}));
      const name = String(body.name || "").trim();
      if (!name) return errorResponse("Section name is required", 400);

      const rawAliases = Array.isArray(body.aliases) ? body.aliases : [];
      const aliases = rawAliases.map(a => String(a || "").trim()).filter(Boolean);

      const res = await fetch(`${supabaseUrl}/rest/v1/sections`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey),
          "Prefer": "return=representation"
        },
        body: JSON.stringify({ user_id: user.id, name, aliases })
      });

      const data = await res.json();
      if (!res.ok) return errorResponse(data.message || "Failed to create section", 500);

      const section = Array.isArray(data) ? data[0] : data;
      return jsonResponse({
        status: "success",
        section: {
          _id: String(section.id),
          id: String(section.id),
          userId: String(section.user_id),
          name: section.name,
          aliases: section.aliases || [],
          position: typeof section.position === "number" ? section.position : 0,
          createdAt: section.created_at,
          updatedAt: section.updated_at
        }
      }, 201);
    }

    if (pathname === "/api/sections/reorder" && method === "PUT") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const body = await request.json().catch(() => ({}));
      const order = Array.isArray(body.order) ? body.order : [];
      if (!order.length) return errorResponse("Order array of section IDs is required", 400);

      try {
        await Promise.all(
          order.map((secId, idx) =>
            fetch(`${supabaseUrl}/rest/v1/sections?id=eq.${secId}&user_id=eq.${user.id}`, {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                ...getSupabaseServerHeaders(supabaseKey)
              },
              body: JSON.stringify({ position: idx, updated_at: new Date().toISOString() })
            })
          )
        );
      } catch (err) {
        console.warn("Could not persist section position to DB:", err.message);
      }

      return jsonResponse({ status: "success", reordered: true });
    }

    if (pathname.startsWith("/api/sections/") && method === "PUT") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const sectionId = pathname.replace("/api/sections/", "").trim();
      const body = await request.json().catch(() => ({}));
      const name = String(body.name || "").trim();
      const aliases = Array.isArray(body.aliases) ? body.aliases : undefined;

      const updatePayload = {};
      if (name) updatePayload.name = name;
      if (aliases !== undefined) updatePayload.aliases = aliases;
      updatePayload.updated_at = new Date().toISOString();

      const res = await fetch(`${supabaseUrl}/rest/v1/sections?id=eq.${sectionId}&user_id=eq.${user.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey),
          "Prefer": "return=representation"
        },
        body: JSON.stringify(updatePayload)
      });

      const data = await res.json();
      const section = Array.isArray(data) ? data[0] : data;
      return jsonResponse({ status: "success", section });
    }

    if (pathname.startsWith("/api/sections/") && method === "DELETE") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const sectionId = pathname.replace("/api/sections/", "").trim();

      // Unlink documents from this section
      await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?section_id=eq.${sectionId}&user_id=eq.${user.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey)
        },
        body: JSON.stringify({ section_id: null, section_name: "Unsorted" })
      }).catch(() => {});

      // Delete section
      await fetch(`${supabaseUrl}/rest/v1/sections?id=eq.${sectionId}&user_id=eq.${user.id}`, {
        method: "DELETE",
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });

      return jsonResponse({ status: "success", message: "Section deleted successfully" });
    }

    /* ── 10. Dropbox / Files Routes ──────────────────────────────── */
    if (pathname === "/api/dropbox/files" && method === "GET") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const sectionId = url.searchParams.get("section_id");
      let queryUrl = `${supabaseUrl}/rest/v1/uploaded_documents?user_id=eq.${user.id}&order=created_at.desc`;

      if (sectionId) {
        if (sectionId === "unsorted" || sectionId === "null") {
          queryUrl += `&section_id=is.null`;
        } else {
          queryUrl += `&section_id=eq.${encodeURIComponent(sectionId)}`;
        }
      }

      const res = await fetch(queryUrl, {
        headers: {
          ...getSupabaseServerHeaders(supabaseKey),
          "Prefer": "count=exact"
        }
      });

      const documents = await res.json();
      const formattedFiles = (Array.isArray(documents) ? documents : []).map(doc => ({
        _id: String(doc.id),
        id: String(doc.id),
        userId: String(doc.user_id),
        originalName: doc.original_name,
        displayName: doc.display_name || doc.original_name,
        sectionId: doc.section_id ? String(doc.section_id) : null,
        sectionName: doc.section_name || "Unsorted",
        fileType: doc.file_type || "other",
        fileSize: Number(doc.file_size || 0),
        uploadedAt: doc.created_at || new Date().toISOString(),
        viewUrl: `/api/dropbox/files/${doc.id}/view`,
        downloadUrl: `/api/dropbox/files/${doc.id}/download`
      }));

      return jsonResponse({ status: "success", files: formattedFiles, total: formattedFiles.length });
    }

    if (pathname === "/api/dropbox/storage-usage" && method === "GET") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      // Get user plan
      const userPlanRes = await fetch(`${supabaseUrl}/rest/v1/users?id=eq.${user.id}&select=plan,subscription_status,subscription_end`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      const userPlanArr = await userPlanRes.json().catch(() => []);
      const userPlanRecord = Array.isArray(userPlanArr) ? userPlanArr[0] : null;
      const storagePlanId = userPlanRecord?.plan || "free";
      const storageStatus = userPlanRecord?.subscription_status || "inactive";
      const storageSubEnd = userPlanRecord?.subscription_end ? new Date(userPlanRecord.subscription_end) : null;
      const storageIsPro = (storagePlanId.startsWith("pro") || storagePlanId === "pro") &&
        (storageStatus === "active" || storageStatus === "cancelled") &&
        (!storageSubEnd || new Date() <= storageSubEnd || (new Date() - storageSubEnd) / 86400000 < 5);
      const activeStoragePlan = storageIsPro ? getPlanConfig(storagePlanId) : PLANS.FREE;

      // Get count of uploaded docs
      const countRes = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?user_id=eq.${user.id}&select=id`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey), "Prefer": "count=exact" }
      });
      const countHeader = countRes.headers.get("content-range") || "";
      let count = 0;
      if (countHeader.includes("/")) {
        count = parseInt(countHeader.split("/")[1], 10) || 0;
      } else {
        const items = await countRes.json().catch(() => []);
        count = Array.isArray(items) ? items.length : 0;
      }

      return jsonResponse({
        status: "success",
        usage: {
          plan: activeStoragePlan,
          planId: activeStoragePlan.id,
          status: storageStatus,
          documentCount: count,
          documentLimit: activeStoragePlan.documentLimit,
          documentLimitDisplay: activeStoragePlan.documentLimitDisplay,
          documentPercent: Math.min(100, Math.round((count / activeStoragePlan.documentLimit) * 100)),
          isPro: storageIsPro,
          inGracePeriod: false,
          graceDaysRemaining: 0
        }
      });
    }

    /* ── GET /api/dropbox/files/:id/view (Preview document) ────────── */
    if (pathname.startsWith("/api/dropbox/files/") && pathname.endsWith("/view") && method === "GET") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const fileId = decodeURIComponent(pathname.replace("/api/dropbox/files/", "").replace(/\/view$/, "").trim());
      if (!fileId) return errorResponse("File ID required", 400);

      const res = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${encodeURIComponent(fileId)}&select=*`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      const data = await res.json().catch(() => null);
      const doc = Array.isArray(data) ? data[0] : data;
      if (!doc || !doc.storage_path) return errorResponse("File not found", 404);

      if (!doc.user_id || !user.id || String(doc.user_id) !== String(user.id)) {
        return errorResponse("Access denied", 403);
      }

      const bucket = env?.SUPABASE_BUCKET || SUPABASE_BUCKET;
      const ext = getFileExtension(doc.original_name || doc.display_name || "");
      let contentType = "application/octet-stream";
      if (ext === ".pdf") contentType = "application/pdf";
      else if (ext === ".docx") contentType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
      else if (ext === ".doc") contentType = "application/msword";
      else if (ext === ".png") contentType = "image/png";
      else if (ext === ".jpg" || ext === ".jpeg") contentType = "image/jpeg";
      else if (ext === ".webp") contentType = "image/webp";
      else if (ext === ".gif") contentType = "image/gif";
      else if ([".txt", ".c", ".cpp", ".h", ".hpp", ".java", ".py", ".js", ".html", ".css", ".json", ".md"].includes(ext)) {
        contentType = "text/plain; charset=utf-8";
      }

      const safeFilename = encodeURIComponent(doc.display_name || doc.original_name || "document");

      // Attempt direct download stream from Supabase Storage for seamless same-origin preview
      try {
        const storageFetchRes = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${doc.storage_path}`, {
          headers: {
            ...getSupabaseServerHeaders(supabaseKey)
          }
        });

        if (storageFetchRes.ok) {
          return new Response(storageFetchRes.body, {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              "Content-Type": contentType,
              "Content-Disposition": `inline; filename="${safeFilename}"; filename*=UTF-8''${safeFilename}`,
              "Cache-Control": "private, no-store",
              "X-Content-Type-Options": "nosniff"
            }
          });
        }
      } catch (streamErr) {
        console.error("Direct storage stream error:", streamErr);
      }

      // Fallback: Generate signed URL from Supabase Storage
      const storageRes = await fetch(`${supabaseUrl}/storage/v1/object/sign/${bucket}/${doc.storage_path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey)
        },
        body: JSON.stringify({ expiresIn: 3600 })
      });
      const storageData = await storageRes.json().catch(() => ({}));
      const signedPath = storageData?.signedURL || storageData?.signedUrl || storageData?.url;
      if (signedPath) {
        let signedUrl = signedPath;
        if (!signedPath.startsWith("http://") && !signedPath.startsWith("https://")) {
          if (signedPath.startsWith("/storage/v1")) {
            signedUrl = `${supabaseUrl}${signedPath}`;
          } else {
            signedUrl = `${supabaseUrl}/storage/v1${signedPath.startsWith("/") ? "" : "/"}${signedPath}`;
          }
        }
        if (new URL(signedUrl).origin !== new URL(supabaseUrl).origin) {
          return errorResponse("Unable to load the file", 502);
        }
        const signedStream = await fetch(signedUrl, { redirect: "error" });
        if (signedStream.ok) {
          return new Response(signedStream.body, {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              "Content-Type": contentType,
              "Content-Disposition": `inline; filename="${safeFilename}"; filename*=UTF-8''${safeFilename}`,
              "Cache-Control": "private, no-store",
              "X-Content-Type-Options": "nosniff"
            }
          });
        }
      }
      return errorResponse("Unable to generate preview link", 500);
    }

    /* ── GET /api/dropbox/files/:id/download (Download document) ──── */
    if (pathname.startsWith("/api/dropbox/files/") && pathname.endsWith("/download") && method === "GET") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const fileId = decodeURIComponent(pathname.replace("/api/dropbox/files/", "").replace(/\/download$/, "").trim());
      if (!fileId) return errorResponse("File ID required", 400);

      const res = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${encodeURIComponent(fileId)}&select=*`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      const data = await res.json().catch(() => null);
      const doc = Array.isArray(data) ? data[0] : data;
      if (!doc || !doc.storage_path) return errorResponse("File not found", 404);

      if (!doc.user_id || !user.id || String(doc.user_id) !== String(user.id)) {
        return errorResponse("Access denied", 403);
      }

      const bucket = env?.SUPABASE_BUCKET || SUPABASE_BUCKET;
      const safeFilename = encodeURIComponent(doc.display_name || doc.original_name || "download");
      let contentType = doc.mime_type || "application/octet-stream";

      try {
        const storageFetchRes = await fetch(`${supabaseUrl}/storage/v1/object/${bucket}/${doc.storage_path}`, {
          headers: {
            ...getSupabaseServerHeaders(supabaseKey)
          }
        });

        if (storageFetchRes.ok) {
          return new Response(storageFetchRes.body, {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              "Content-Type": contentType,
              "Content-Disposition": `attachment; filename="${safeFilename}"; filename*=UTF-8''${safeFilename}`,
              "Cache-Control": "private, no-store",
              "X-Content-Type-Options": "nosniff"
            }
          });
        }
      } catch (dlErr) {
        console.error("Direct storage download error:", dlErr);
      }

      // Fallback: Generate signed URL
      const storageRes = await fetch(`${supabaseUrl}/storage/v1/object/sign/${bucket}/${doc.storage_path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey)
        },
        body: JSON.stringify({ expiresIn: 3600 })
      });
      const storageData = await storageRes.json().catch(() => ({}));
      const signedPath = storageData?.signedURL || storageData?.signedUrl || storageData?.url;
      if (signedPath) {
        let signedUrl = signedPath;
        if (!signedPath.startsWith("http://") && !signedPath.startsWith("https://")) {
          if (signedPath.startsWith("/storage/v1")) {
            signedUrl = `${supabaseUrl}${signedPath}`;
          } else {
            signedUrl = `${supabaseUrl}/storage/v1${signedPath.startsWith("/") ? "" : "/"}${signedPath}`;
          }
        }
        if (new URL(signedUrl).origin !== new URL(supabaseUrl).origin) {
          return errorResponse("Unable to load the file", 502);
        }
        const signedStream = await fetch(signedUrl, { redirect: "error" });
        if (signedStream.ok) {
          return new Response(signedStream.body, {
            status: 200,
            headers: {
              ...CORS_HEADERS,
              "Content-Type": contentType,
              "Content-Disposition": `attachment; filename="${safeFilename}"; filename*=UTF-8''${safeFilename}`,
              "Cache-Control": "private, no-store",
              "X-Content-Type-Options": "nosniff"
            }
          });
        }
      }
      return errorResponse("Unable to generate download link", 500);
    }

    /* ── GET /api/dropbox/files/:id (Fetch document metadata) ─────── */
    if (pathname.startsWith("/api/dropbox/files/") && method === "GET") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const fileId = decodeURIComponent(pathname.replace("/api/dropbox/files/", "").trim());
      if (!fileId) return errorResponse("File ID required", 400);

      const res = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${encodeURIComponent(fileId)}&select=*`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      const data = await res.json().catch(() => null);
      const doc = Array.isArray(data) ? data[0] : data;
      if (!doc || !doc.id) return errorResponse("File not found", 404);

      if (!doc.user_id || !user.id || String(doc.user_id) !== String(user.id)) {
        return errorResponse("Access denied", 403);
      }

      const safeFileType = doc.file_type || detectFileType(doc.original_name || doc.display_name || "");
      return jsonResponse({
        status: "success",
        file: {
          id: String(doc.id),
          _id: String(doc.id),
          userId: String(doc.user_id),
          originalName: doc.original_name,
          displayName: doc.display_name || doc.original_name,
          sectionId: doc.section_id ? String(doc.section_id) : null,
          sectionName: doc.section_name || "Unsorted",
          fileType: safeFileType,
          fileSize: Number(doc.file_size || 0),
          uploadedAt: doc.created_at || new Date().toISOString(),
          viewUrl: `/api/dropbox/files/${doc.id}/view`,
          downloadUrl: `/api/dropbox/files/${doc.id}/download`
        }
      });
    }

    if (pathname.startsWith("/api/dropbox/files/") && method === "DELETE") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const fileId = decodeURIComponent(pathname.replace("/api/dropbox/files/", "").trim());
      const bucket = env?.SUPABASE_BUCKET || SUPABASE_BUCKET;
      // Get document storage path
      const res = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${encodeURIComponent(fileId)}&user_id=eq.${user.id}`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      const data = await res.json().catch(() => null);
      const doc = Array.isArray(data) ? data[0] : data;

      if (doc && doc.storage_path) {
        await fetch(`${supabaseUrl}/storage/v1/object/${bucket}`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            ...getSupabaseServerHeaders(supabaseKey)
          },
          body: JSON.stringify({ prefixes: [doc.storage_path] })
        }).catch(() => {});
      }

      await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${encodeURIComponent(fileId)}&user_id=eq.${user.id}`, {
        method: "DELETE",
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });

      return jsonResponse({ status: "success", message: "File deleted successfully" });
    }

    if (pathname.startsWith("/api/dropbox/files/") && method === "PUT") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const fileId = decodeURIComponent(pathname.replace("/api/dropbox/files/", "").trim());
      const body = await request.json().catch(() => ({}));

      const updateData = {};
      if (body.displayName) updateData.display_name = String(body.displayName).trim();
      if (body.sectionId !== undefined) updateData.section_id = body.sectionId || null;
      if (body.sectionName) updateData.section_name = String(body.sectionName).trim();

      const res = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${encodeURIComponent(fileId)}&user_id=eq.${user.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey),
          "Prefer": "return=representation"
        },
        body: JSON.stringify(updateData)
      });

      const updated = await res.json().catch(() => null);
      return jsonResponse({ status: "success", file: updated });
    }

    /* ── 11. Subscription Routes ─────────────────────────────────── */
    if (pathname === "/api/subscription/me" && method === "GET") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      // Fetch user's plan from DB
      const userRes = await fetch(`${supabaseUrl}/rest/v1/users?id=eq.${user.id}&select=plan,subscription_status,subscription_start,subscription_end,document_limit`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      const userDataArr = await userRes.json().catch(() => []);
      const userRecord = Array.isArray(userDataArr) ? userDataArr[0] : null;

      // Fetch latest subscription record
      const subRes = await fetch(`${supabaseUrl}/rest/v1/subscriptions?user_id=eq.${user.id}&order=created_at.desc&limit=1`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      const subDataArr = await subRes.json().catch(() => []);
      const latestSub = Array.isArray(subDataArr) ? subDataArr[0] : null;

      // Determine plan
      let planId = "free";
      let status = userRecord?.subscription_status || "inactive";
      let subscriptionEnd = userRecord?.subscription_end || null;
      let subscriptionStart = userRecord?.subscription_start || null;

      if (latestSub) {
        planId = latestSub.plan || "pro";
        status = latestSub.status || "active";
        subscriptionEnd = latestSub.expires_at || subscriptionEnd;
        subscriptionStart = latestSub.started_at || subscriptionStart;
      } else if (userRecord?.plan) {
        planId = userRecord.plan.toLowerCase();
      }

      // Grace period check
      let inGracePeriod = false;
      let graceDaysRemaining = 0;
      const GRACE_PERIOD_DAYS = 5;
      const now = new Date();

      if (subscriptionEnd && planId !== "free" && planId !== "pro_lifetime") {
        const endDate = new Date(subscriptionEnd);
        if (now > endDate) {
          const daysPassed = Math.floor((now - endDate) / (1000 * 60 * 60 * 24));
          if (daysPassed < GRACE_PERIOD_DAYS) {
            inGracePeriod = true;
            graceDaysRemaining = Math.max(1, GRACE_PERIOD_DAYS - daysPassed);
            status = "grace_period";
          } else {
            planId = "free";
            status = "expired";
          }
        }
      }

      const planConfig = getPlanConfig(planId);
      const isPro = (planId.startsWith("pro") || planId === "pro") &&
        (status === "active" || status === "grace_period" || status === "cancelled");
      const activeConfig = isPro ? planConfig : PLANS.FREE;

      // Count docs
      const countRes = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?user_id=eq.${user.id}&select=id`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey), "Prefer": "count=exact" }
      });
      const countHeader = countRes.headers.get("content-range") || "";
      let count = 0;
      if (countHeader.includes("/")) {
        count = parseInt(countHeader.split("/")[1], 10) || 0;
      } else {
        const items = await countRes.json().catch(() => []);
        count = Array.isArray(items) ? items.length : 0;
      }

      return jsonResponse({
        status: "success",
        subscription: {
          plan: activeConfig,
          planId: activeConfig.id,
          status,
          isPro,
          inGracePeriod,
          graceDaysRemaining,
          documentCount: count,
          documentLimit: activeConfig.documentLimit,
          documentLimitDisplay: activeConfig.documentLimitDisplay,
          documentPercent: Math.min(100, Math.round((count / activeConfig.documentLimit) * 100)),
          subscriptionStart,
          subscriptionEnd
        }
      });
    }

    /* ── 12. POST /api/subscription/checkout ─────────────────────── */
    if (pathname === "/api/subscription/checkout" && method === "POST") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized. Please log in first.", 401);

      const body = await request.json().catch(() => ({}));
      const plan = getPlanConfig(body?.planId || "pro_monthly");
      if (plan.id === "free") return errorResponse("Choose a valid paid plan", 400);

      const keyId = getRazorpayKeyId(env);
      const keySecret = getRazorpayKeySecret(env);
      if (!keyId || !keySecret || !(await billingDatabaseReady(supabaseUrl, supabaseKey))) {
        return errorResponse("Payment checkout temporarily unavailable", 503);
      }

      try {
        const receipt = `cd_rcpt_${crypto.randomUUID().replace(/-/g, "")}`;
        const orderRes = await fetch("https://api.razorpay.com/v1/orders", {
          method: "POST",
          headers: {
            Authorization: razorpayAuthHeader(keyId, keySecret),
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            amount: plan.price,
            currency: "INR",
            receipt,
            notes: { userId: user.id, planId: plan.id }
          }),
          signal: AbortSignal.timeout(7000)
        });
        const orderData = await orderRes.json().catch(() => ({}));
        if (!orderRes.ok || typeof orderData.id !== "string" || !razorpayOrderId.test(orderData.id) ||
            orderData.amount !== plan.price || orderData.currency !== "INR") {
          return errorResponse("Could not create a payment order. Please try again later.", 502);
        }

        return jsonResponse({
          status: "success",
          checkout: {
            provider: "razorpay",
            orderId: orderData.id,
            amount: orderData.amount,
            currency: orderData.currency,
            keyId,
            plan,
            customer: { name: user.name || "Student", email: user.email || "" }
          }
        });
      } catch {
        return errorResponse("Could not create a payment order. Please try again later.", 502);
      }
    }

    /* ── 13. POST /api/subscription/verify ───────────────────────── */
    if (pathname === "/api/subscription/verify" && method === "POST") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized. Please log in first.", 401);

      const { orderId, paymentId, signature } = await request.json().catch(() => ({})) || {};
      if (typeof orderId !== "string" || !razorpayOrderId.test(orderId) ||
          typeof paymentId !== "string" || !razorpayPaymentId.test(paymentId)) {
        return errorResponse("Invalid payment confirmation parameters", 400);
      }
      const keySecret = getRazorpayKeySecret(env);
      if (!getRazorpayKeyId(env) || !keySecret) return errorResponse(confirmationPending, 503);
      const message = new TextEncoder().encode(`${orderId}|${paymentId}`);
      if (!(await verifyRazorpayHmac(message, signature, keySecret))) {
        return errorResponse("Could not verify the payment confirmation", 400);
      }

      const result = await settleRazorpayPayment({
        orderId, paymentId, expectedUserId: user.id, env, supabaseUrl, supabaseKey
      });
      if (result.status !== "confirmed") {
        if (result.status === "invalid" || result.status === "not_cleandoc") {
          return errorResponse("The payment does not match your CleanDoc order. If you were charged, contact support.", 409);
        }
        return errorResponse(confirmationPending, result.status === "pending" ? 409 : 503);
      }

      return jsonResponse({
        status: "success",
        message: "Your payment has been recorded.",
        plan: result.plan,
        expiresAt: result.expiresAt ?? null
      });
    }

    /* ── 14. Razorpay webhook ──────────────────────────────────── */
    if ((pathname === "/api/subscription/webhook" || pathname === "/api/webhooks/payment") && method === "POST") {
      const secret = getRazorpayWebhookSecret(env);
      if (!secret) return errorResponse("Webhook temporarily unavailable", 503);
      const signature = request.headers.get("X-Razorpay-Signature");
      if (!signature) return errorResponse("Missing webhook signature", 400);
      const rawBody = await readRazorpayWebhookBody(request);
      if (!rawBody) return errorResponse("Missing or oversized webhook body", 400);
      if (!(await verifyRazorpayHmac(rawBody, signature, secret))) {
        return errorResponse("Invalid webhook signature", 400);
      }

      let event;
      try {
        event = JSON.parse(new TextDecoder().decode(rawBody));
      } catch {
        return errorResponse("Invalid webhook", 400);
      }
      if (event?.event !== "payment.captured") return jsonResponse({ status: "ignored" });

      const orderId = event.payload?.payment?.entity?.order_id;
      const paymentId = event.payload?.payment?.entity?.id;
      if (orderId == null) return jsonResponse({ status: "ignored" });
      if (typeof orderId !== "string" || !razorpayOrderId.test(orderId) ||
          typeof paymentId !== "string" || !razorpayPaymentId.test(paymentId)) {
        return errorResponse("Invalid captured payment event", 400);
      }
      const result = await settleRazorpayPayment({ orderId, paymentId, env, supabaseUrl, supabaseKey });
      if (result.status === "not_cleandoc") return jsonResponse({ status: "ignored" });
      if (result.status !== "confirmed") {
        return errorResponse("Captured payment not yet recorded", result.status === "invalid" ? 409 : 503);
      }
      return jsonResponse({ status: "success", received: true });
    }

    /* ── 15. POST /api/subscription/cancel ───────────────────────── */
    if (pathname === "/api/subscription/cancel" && method === "POST") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const now = new Date().toISOString();

      // Cancel active subscription record
      await fetch(`${supabaseUrl}/rest/v1/subscriptions?user_id=eq.${user.id}&status=eq.active`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey)
        },
        body: JSON.stringify({ status: "cancelled", cancelled_at: now, updated_at: now })
      }).catch(() => {});

      // Update users table
      await fetch(`${supabaseUrl}/rest/v1/users?id=eq.${user.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...getSupabaseServerHeaders(supabaseKey)
        },
        body: JSON.stringify({ subscription_status: "cancelled", updated_at: now })
      }).catch(() => {});

      return jsonResponse({
        status: "success",
        message: "Your subscription has been cancelled. You will retain Pro access until the end of your billing period."
      });
    }

    /* ── 16. POST /api/dropbox/upload (Global Auto-sort) ───────── */
    if (pathname === "/api/dropbox/upload" && method === "POST") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      let formData;
      try {
        formData = await request.formData();
      } catch (e) {
        return errorResponse("Invalid form data", 400);
      }

      const fileEntries = formData.getAll("files");
      if (!fileEntries || fileEntries.length === 0) {
        return errorResponse("Please choose at least one file", 400);
      }

      // Quota check with user subscription state
      const { isPro, docLimit, existingCount } = await getUserQuotaInfo(user.id, supabaseUrl, supabaseKey);

      if (existingCount + fileEntries.length > docLimit) {
        return jsonResponse({
          status: "error",
          code: "DOCUMENT_LIMIT_EXCEEDED",
          message: isPro
            ? `You've reached your maximum limit of ${docLimit} documents.`
            : `You've reached the Free plan limit of 15 documents. Upgrade to CleanDoc Pro to upload up to 50 documents.`
        }, 403);
      }

      // Fetch user sections for auto-sort
      const sectionsRes = await fetch(`${supabaseUrl}/rest/v1/sections?user_id=eq.${user.id}&order=created_at.asc`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      const userSections = await sectionsRes.json().catch(() => []);

      const bucketName = env?.SUPABASE_BUCKET || SUPABASE_BUCKET;
      const uploadedDocs = [];
      const errors = [];

      for (const fileEntry of fileEntries) {
        if (!fileEntry || typeof fileEntry !== "object" || typeof fileEntry.arrayBuffer !== "function") continue;

        const filename = fileEntry.name || "upload";
        const ext = getFileExtension(filename);

        if (!ALLOWED_EXTENSIONS.has(ext)) {
          errors.push(`${filename}: unsupported file type`);
          continue;
        }

        if (fileEntry.size > MAX_FILE_SIZE) {
          errors.push(`${filename}: file too large (max 25 MB)`);
          continue;
        }

        // Upload to Supabase Storage
        const uniqueSuffix = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
        const storedName = `${sanitizeBaseName(filename)}-${uniqueSuffix}${ext}`;
        const storagePath = `user_${user.id}/${storedName}`;

        const fileBuffer = await fileEntry.arrayBuffer();

        const storageUploadRes = await fetch(
          `${supabaseUrl}/storage/v1/object/${bucketName}/${storagePath}`,
          {
            method: "POST",
            headers: {
              "Content-Type": fileEntry.type || "application/octet-stream",
              ...getSupabaseServerHeaders(supabaseKey),
              "x-upsert": "true"
            },
            body: fileBuffer
          }
        );

        if (!storageUploadRes.ok) {
          const errData = await storageUploadRes.json().catch(() => ({}));
          errors.push(`${filename}: storage upload failed — ${errData.message || storageUploadRes.status}`);
          continue;
        }

        // Auto-detect section
        const { sectionId, sectionName } = detectSection(userSections, filename);

        // Insert record in DB
        const insertRes = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getSupabaseServerHeaders(supabaseKey),
            "Prefer": "return=representation"
          },
          body: JSON.stringify({
            user_id: user.id,
            section_id: sectionId || null,
            section_name: sectionName,
            original_name: filename,
            display_name: filename,
            stored_name: storedName,
            storage_path: storagePath,
            file_type: detectFileType(filename),
            mime_type: fileEntry.type || "application/octet-stream",
            file_size: fileEntry.size
          })
        });

        const insertData = await insertRes.json().catch(() => null);
        const doc = Array.isArray(insertData) ? insertData[0] : insertData;

        if (!insertRes.ok || !doc) {
          const errMsg = (insertData && (insertData.message || insertData.error)) || "database insert failed";
          errors.push(`${filename}: ${errMsg}`);
          continue;
        }

        uploadedDocs.push({
          id: String(doc.id),
          _id: String(doc.id),
          userId: String(doc.user_id),
          originalName: doc.original_name,
          displayName: doc.display_name || doc.original_name,
          sectionId: doc.section_id ? String(doc.section_id) : null,
          sectionName: doc.section_name || "Unsorted",
          fileType: doc.file_type || "other",
          fileSize: Number(doc.file_size || 0),
          uploadedAt: doc.created_at || new Date().toISOString(),
          viewUrl: `/api/dropbox/files/${doc.id}/view`,
          downloadUrl: `/api/dropbox/files/${doc.id}/download`
        });
      }

      if (uploadedDocs.length === 0 && errors.length > 0) {
        return errorResponse(errors.join("; "), 400);
      }

      return jsonResponse({
        status: "success",
        message: `${uploadedDocs.length} file${uploadedDocs.length === 1 ? "" : "s"} uploaded`,
        files: uploadedDocs,
        errors: errors.length > 0 ? errors : undefined
      }, 201);
    }

    /* ── 16b. POST /api/dropbox/section-upload/:sectionId ────────────── */
    if (pathname.startsWith("/api/dropbox/section-upload/") && method === "POST") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const rawSectionId = pathname.slice("/api/dropbox/section-upload/".length).trim();
      let targetSectionId = null;
      let targetSectionName = "Unsorted";

      if (rawSectionId && rawSectionId !== "unsorted") {
        const secRes = await fetch(`${supabaseUrl}/rest/v1/sections?id=eq.${encodeURIComponent(rawSectionId)}&user_id=eq.${encodeURIComponent(user.id)}&select=id,name`, {
          headers: { ...getSupabaseServerHeaders(supabaseKey) }
        });
        const secData = await secRes.json().catch(() => []);
        const foundSec = Array.isArray(secData) ? secData[0] : null;
        if (foundSec) {
          targetSectionId = String(foundSec.id);
          targetSectionName = foundSec.name;
        }
      }

      let formData;
      try {
        formData = await request.formData();
      } catch (e) {
        return errorResponse("Invalid form data", 400);
      }

      const fileEntries = formData.getAll("files");
      if (!fileEntries || fileEntries.length === 0) {
        return errorResponse("Please choose at least one file", 400);
      }

      const { isPro, docLimit, existingCount } = await getUserQuotaInfo(user.id, supabaseUrl, supabaseKey);

      if (existingCount + fileEntries.length > docLimit) {
        return jsonResponse({
          status: "error",
          code: "DOCUMENT_LIMIT_EXCEEDED",
          message: isPro
            ? `You've reached your maximum limit of ${docLimit} documents.`
            : `You've reached the Free plan limit of 15 documents. Upgrade to CleanDoc Pro to upload up to 50 documents.`
        }, 403);
      }

      const bucketName = env?.SUPABASE_BUCKET || SUPABASE_BUCKET;
      const uploadedDocs = [];
      const errors = [];

      for (const fileEntry of fileEntries) {
        if (!fileEntry || typeof fileEntry !== "object" || typeof fileEntry.arrayBuffer !== "function") continue;

        const filename = fileEntry.name || "upload";
        const ext = getFileExtension(filename);

        if (!ALLOWED_EXTENSIONS.has(ext)) {
          errors.push(`${filename}: unsupported file type`);
          continue;
        }

        if (fileEntry.size > MAX_FILE_SIZE) {
          errors.push(`${filename}: file too large (max 25 MB)`);
          continue;
        }

        const uniqueSuffix = `${Date.now()}-${Math.floor(Math.random() * 1e9)}`;
        const storedName = `${sanitizeBaseName(filename)}-${uniqueSuffix}${ext}`;
        const storagePath = `user_${user.id}/${storedName}`;

        const fileBuffer = await fileEntry.arrayBuffer();

        const storageUploadRes = await fetch(
          `${supabaseUrl}/storage/v1/object/${bucketName}/${storagePath}`,
          {
            method: "POST",
            headers: {
              "Content-Type": fileEntry.type || "application/octet-stream",
              ...getSupabaseServerHeaders(supabaseKey),
              "x-upsert": "true"
            },
            body: fileBuffer
          }
        );

        if (!storageUploadRes.ok) {
          const errData = await storageUploadRes.json().catch(() => ({}));
          errors.push(`${filename}: storage upload failed — ${errData.message || storageUploadRes.status}`);
          continue;
        }

        const insertRes = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...getSupabaseServerHeaders(supabaseKey),
            "Prefer": "return=representation"
          },
          body: JSON.stringify({
            user_id: user.id,
            section_id: targetSectionId,
            section_name: targetSectionName,
            original_name: filename,
            display_name: filename,
            stored_name: storedName,
            storage_path: storagePath,
            file_type: detectFileType(filename),
            mime_type: fileEntry.type || "application/octet-stream",
            file_size: fileEntry.size
          })
        });

        const insertData = await insertRes.json().catch(() => null);
        const doc = Array.isArray(insertData) ? insertData[0] : insertData;

        if (!insertRes.ok || !doc) {
          const errMsg = (insertData && (insertData.message || insertData.error)) || "database insert failed";
          errors.push(`${filename}: ${errMsg}`);
          continue;
        }

        uploadedDocs.push({
          id: String(doc.id),
          _id: String(doc.id),
          userId: String(doc.user_id),
          originalName: doc.original_name,
          displayName: doc.display_name || doc.original_name,
          sectionId: doc.section_id ? String(doc.section_id) : null,
          sectionName: doc.section_name || "Unsorted",
          fileType: doc.file_type || "other",
          fileSize: Number(doc.file_size || 0),
          uploadedAt: doc.created_at || new Date().toISOString(),
          viewUrl: `/api/dropbox/files/${doc.id}/view`,
          downloadUrl: `/api/dropbox/files/${doc.id}/download`
        });
      }

      if (uploadedDocs.length === 0 && errors.length > 0) {
        return errorResponse(errors.join("; "), 400);
      }

      return jsonResponse({
        status: "success",
        message: `${uploadedDocs.length} file${uploadedDocs.length === 1 ? "" : "s"} uploaded to ${targetSectionName}`,
        files: uploadedDocs,
        errors: errors.length > 0 ? errors : undefined
      }, 201);
    }

    /* ── 17. DELETE /api/dropbox/files (bulk delete all) ─────────── */
    if (pathname === "/api/dropbox/files" && method === "DELETE") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      // Get all doc storage paths
      const listRes = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?user_id=eq.${user.id}&select=id,storage_path`, {
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });
      const docs = await listRes.json().catch(() => []);
      const storagePaths = (Array.isArray(docs) ? docs : [])
        .map(d => d.storage_path)
        .filter(Boolean);

      // Delete from Supabase Storage in batches
      if (storagePaths.length > 0) {
        await fetch(`${supabaseUrl}/storage/v1/object/${SUPABASE_BUCKET}`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            ...getSupabaseServerHeaders(supabaseKey)
          },
          body: JSON.stringify({ prefixes: storagePaths })
        }).catch(() => {});
      }

      // Delete all DB records
      await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?user_id=eq.${user.id}`, {
        method: "DELETE",
        headers: { ...getSupabaseServerHeaders(supabaseKey) }
      });

      return jsonResponse({
        status: "success",
        message: "All files deleted successfully",
        deletedCount: storagePaths.length
      });
    }

    /* ── Default Fallback ────────────────────────────────────────── */
    return jsonResponse({
      status: "ok",
      service: "CleanDoc Serverless API"
    });
  } catch (error) {
    return jsonResponse({
      status: "error",
      message: error?.message || "Internal server error"
    }, 500);
  }
}
