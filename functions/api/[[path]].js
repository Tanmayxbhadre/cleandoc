/**
 * Cloudflare Pages Serverless API Router for CleanDoc
 * Natively handles /api/* routes directly with Supabase Auth & Database
 * Zero external VPS dependencies, 100% serverless uptime.
 */

const SUPABASE_URL = "https://xzhpduhbcbujziblbyhu.supabase.co";
const SUPABASE_SERVICE_ROLE_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh6aHBkdWhiY2J1anppYmxieWh1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4NTMzNjQxMCwiZXhwIjoyMTAwOTEyNDEwfQ.akraROI9_WAZdXpfqauwImIZYkAB8Fq9D9aupegYXis";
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
    price: 3700,
    priceDisplay: "₹37 / month",
    documentLimit: 50,
    documentLimitDisplay: "50 documents",
    features: { ai_summary: true, ai_organization: true, advanced_search: true, remove_ads: true }
  },
  PRO_YEARLY: {
    id: "pro_yearly",
    name: "CleanDoc Pro (1 Year)",
    price: 37000,
    priceDisplay: "₹370 / year",
    documentLimit: 50,
    documentLimitDisplay: "50 documents",
    features: { ai_summary: true, ai_organization: true, advanced_search: true, remove_ads: true }
  },
  PRO_LIFETIME: {
    id: "pro_lifetime",
    name: "CleanDoc Pro (Lifetime)",
    price: 55500,
    priceDisplay: "₹555 one-time",
    documentLimit: 50,
    documentLimitDisplay: "50 documents",
    features: { ai_summary: true, ai_organization: true, advanced_search: true, remove_ads: true }
  }
};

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
  return env?.SUPABASE_SERVICE_ROLE_KEY || env?.SUPABASE_KEY || SUPABASE_SERVICE_ROLE_KEY;
}

async function getAuthenticatedUser(request, env) {
  const authHeader = request.headers.get("Authorization") || "";
  let token = "";
  if (authHeader.startsWith("Bearer ")) {
    token = authHeader.substring(7).trim();
  } else {
    const url = new URL(request.url);
    token = url.searchParams.get("token") || "";
  }

  if (!token) return null;

  const supabaseUrl = getSupabaseUrl(env);
  const supabaseKey = getSupabaseKey(env);

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        "apikey": supabaseKey,
        "Authorization": `Bearer ${token}`
      }
    });

    if (!res.ok) return null;
    const user = await res.json();
    return {
      id: user.id,
      name: extractName(user),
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
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`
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
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`,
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
          "apikey": supabaseKey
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
          "apikey": supabaseKey
        },
        body: JSON.stringify({ email, password })
      });

      let tokenData = await tokenRes.json();

      // Handle unconfirmed email auto-fix
      if (!tokenRes.ok && tokenData?.error_description?.toLowerCase().includes("email not confirmed")) {
        // Find user and auto-confirm
        const listRes = await fetch(`${supabaseUrl}/auth/v1/admin/users`, {
          headers: { "apikey": supabaseKey, "Authorization": `Bearer ${supabaseKey}` }
        });
        const listData = await listRes.json();
        const unconfirmed = listData?.users?.find(u => u.email === email);
        if (unconfirmed) {
          await fetch(`${supabaseUrl}/auth/v1/admin/users/${unconfirmed.id}`, {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              "apikey": supabaseKey,
              "Authorization": `Bearer ${supabaseKey}`
            },
            body: JSON.stringify({ email_confirm: true })
          });
          // Retry login
          tokenRes = await fetch(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "apikey": supabaseKey },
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
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`,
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
          "apikey": supabaseKey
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
        headers: { "apikey": supabaseKey, "Authorization": `Bearer ${token}` }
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
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`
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
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`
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

      const res = await fetch(`${supabaseUrl}/rest/v1/sections?user_id=eq.${user.id}&order=created_at.asc`, {
        headers: { "apikey": supabaseKey, "Authorization": `Bearer ${supabaseKey}` }
      });
      const data = await res.json();
      const sections = (Array.isArray(data) ? data : []).map(s => ({
        _id: String(s.id),
        id: String(s.id),
        userId: String(s.user_id),
        name: s.name,
        aliases: s.aliases || [],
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
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`,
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
          createdAt: section.created_at,
          updatedAt: section.updated_at
        }
      }, 201);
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
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`,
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
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`
        },
        body: JSON.stringify({ section_id: null, section_name: "Unsorted" })
      }).catch(() => {});

      // Delete section
      await fetch(`${supabaseUrl}/rest/v1/sections?id=eq.${sectionId}&user_id=eq.${user.id}`, {
        method: "DELETE",
        headers: { "apikey": supabaseKey, "Authorization": `Bearer ${supabaseKey}` }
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
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`,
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

      // Get count of uploaded docs
      const countRes = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?user_id=eq.${user.id}&select=id`, {
        headers: { "apikey": supabaseKey, "Authorization": `Bearer ${supabaseKey}`, "Prefer": "count=exact" }
      });
      const countHeader = countRes.headers.get("content-range") || "";
      let count = 0;
      if (countHeader.includes("/")) {
        count = parseInt(countHeader.split("/")[1], 10) || 0;
      } else {
        const items = await countRes.json();
        count = Array.isArray(items) ? items.length : 0;
      }

      const planConfig = PLANS.FREE;

      return jsonResponse({
        status: "success",
        usage: {
          plan: planConfig,
          planId: "free",
          status: "active",
          documentCount: count,
          documentLimit: planConfig.documentLimit,
          documentLimitDisplay: planConfig.documentLimitDisplay,
          documentPercent: Math.min(100, Math.round((count / planConfig.documentLimit) * 100)),
          isPro: false,
          inGracePeriod: false,
          graceDaysRemaining: 0
        }
      });
    }

    if (pathname.startsWith("/api/dropbox/files/") && pathname.endsWith("/view") && method === "GET") {
      const fileId = pathname.replace("/api/dropbox/files/", "").replace("/view", "").trim();
      const res = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${fileId}&select=*`, {
        headers: { "apikey": supabaseKey, "Authorization": `Bearer ${supabaseKey}` }
      });
      const data = await res.json();
      const doc = Array.isArray(data) ? data[0] : data;
      if (!doc || !doc.storage_path) return errorResponse("File not found", 404);

      // Fetch signed URL or public URL from Supabase Storage
      const storageRes = await fetch(`${supabaseUrl}/storage/v1/object/sign/${SUPABASE_BUCKET}/${doc.storage_path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`
        },
        body: JSON.stringify({ expiresIn: 3600 })
      });
      const storageData = await storageRes.json();
      const signedUrl = storageData?.signedURL ? `${supabaseUrl}/storage/v1${storageData.signedURL}` : null;

      if (signedUrl) {
        return Response.redirect(signedUrl, 302);
      }
      return errorResponse("Unable to generate preview link", 500);
    }

    if (pathname.startsWith("/api/dropbox/files/") && pathname.endsWith("/download") && method === "GET") {
      const fileId = pathname.replace("/api/dropbox/files/", "").replace("/download", "").trim();
      const res = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${fileId}&select=*`, {
        headers: { "apikey": supabaseKey, "Authorization": `Bearer ${supabaseKey}` }
      });
      const data = await res.json();
      const doc = Array.isArray(data) ? data[0] : data;
      if (!doc || !doc.storage_path) return errorResponse("File not found", 404);

      const storageRes = await fetch(`${supabaseUrl}/storage/v1/object/sign/${SUPABASE_BUCKET}/${doc.storage_path}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`
        },
        body: JSON.stringify({ expiresIn: 3600 })
      });
      const storageData = await storageRes.json();
      const signedUrl = storageData?.signedURL ? `${supabaseUrl}/storage/v1${storageData.signedURL}` : null;

      if (signedUrl) {
        return Response.redirect(signedUrl, 302);
      }
      return errorResponse("Unable to generate download link", 500);
    }

    if (pathname.startsWith("/api/dropbox/files/") && method === "DELETE") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const fileId = pathname.replace("/api/dropbox/files/", "").trim();
      // Get document storage path
      const res = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${fileId}&user_id=eq.${user.id}`, {
        headers: { "apikey": supabaseKey, "Authorization": `Bearer ${supabaseKey}` }
      });
      const data = await res.json();
      const doc = Array.isArray(data) ? data[0] : data;

      if (doc && doc.storage_path) {
        await fetch(`${supabaseUrl}/storage/v1/object/${SUPABASE_BUCKET}`, {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "apikey": supabaseKey,
            "Authorization": `Bearer ${supabaseKey}`
          },
          body: JSON.stringify({ prefixes: [doc.storage_path] })
        }).catch(() => {});
      }

      await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${fileId}&user_id=eq.${user.id}`, {
        method: "DELETE",
        headers: { "apikey": supabaseKey, "Authorization": `Bearer ${supabaseKey}` }
      });

      return jsonResponse({ status: "success", message: "File deleted successfully" });
    }

    if (pathname.startsWith("/api/dropbox/files/") && method === "PUT") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const fileId = pathname.replace("/api/dropbox/files/", "").trim();
      const body = await request.json().catch(() => ({}));

      const updateData = {};
      if (body.displayName) updateData.display_name = String(body.displayName).trim();
      if (body.sectionId !== undefined) updateData.section_id = body.sectionId || null;
      if (body.sectionName) updateData.section_name = String(body.sectionName).trim();

      const res = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?id=eq.${fileId}&user_id=eq.${user.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "apikey": supabaseKey,
          "Authorization": `Bearer ${supabaseKey}`,
          "Prefer": "return=representation"
        },
        body: JSON.stringify(updateData)
      });

      const updated = await res.json();
      return jsonResponse({ status: "success", file: updated });
    }

    /* ── 11. Subscription Routes ─────────────────────────────────── */
    if (pathname === "/api/subscription/plans" && method === "GET") {
      return jsonResponse({
        status: "success",
        plans: PLANS,
        paymentConfig: {
          provider: "razorpay",
          keyId: env?.RAZORPAY_KEY_ID || "rzp_live_Tl3qEXXIwhGFjO",
          isTestMode: false
        }
      });
    }

    if (pathname === "/api/subscription/me" && method === "GET") {
      const user = await getAuthenticatedUser(request, env);
      if (!user) return errorResponse("Unauthorized", 401);

      const countRes = await fetch(`${supabaseUrl}/rest/v1/uploaded_documents?user_id=eq.${user.id}&select=id`, {
        headers: { "apikey": supabaseKey, "Authorization": `Bearer ${supabaseKey}`, "Prefer": "count=exact" }
      });
      const countHeader = countRes.headers.get("content-range") || "";
      let count = 0;
      if (countHeader.includes("/")) {
        count = parseInt(countHeader.split("/")[1], 10) || 0;
      } else {
        const items = await countRes.json();
        count = Array.isArray(items) ? items.length : 0;
      }

      return jsonResponse({
        status: "success",
        subscription: {
          plan: PLANS.FREE,
          planId: "free",
          status: "active",
          documentCount: count,
          documentLimit: PLANS.FREE.documentLimit,
          documentLimitDisplay: PLANS.FREE.documentLimitDisplay,
          documentPercent: Math.min(100, Math.round((count / PLANS.FREE.documentLimit) * 100)),
          isPro: false,
          inGracePeriod: false,
          graceDaysRemaining: 0
        }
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
