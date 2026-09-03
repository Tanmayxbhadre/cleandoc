const { createClient, supabaseUrl, supabaseKey, supabase } = require("../utils/supabase");

// Use an isolated auth client so getUser(token) never mutates the singleton database client
const authClient = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false
  }
});

function extractUserName(user) {
  if (user.user_metadata && user.user_metadata.name) return user.user_metadata.name;
  if (user.user_metadata && user.user_metadata.full_name) return user.user_metadata.full_name;
  if (user.user_metadata && user.user_metadata.display_name) return user.user_metadata.display_name;
  if (user.name) return user.name;
  if (user.email) return user.email.split("@")[0];
  return "User";
}

function sanitizeUser(user) {
  return {
    id: String(user.id),
    name: extractUserName(user),
    email: user.email || ""
  };
}

const syncedUserIds = new Set();

async function ensureUserInPublicUsers(user) {
  if (!user || !user.id) return;
  const userId = String(user.id);
  if (syncedUserIds.has(userId)) return;

  try {
    const name = extractUserName(user);
    const email = (user.email || "").trim().toLowerCase();
    const { error } = await supabase
      .from("users")
      .upsert({
        id: userId,
        name: name,
        email: email,
        password: "SUPABASE_AUTH_MANAGED"
      }, { onConflict: "id" });

    if (!error) {
      syncedUserIds.add(userId);
    } else {
      console.error("[ENSURE USER ERROR]", error);
    }
  } catch (err) {
    console.error("[ENSURE USER EXCEPTION]", err);
  }
}

function getBearerToken(req) {
  const authorizationHeader = req.header("authorization") || "";

  if (authorizationHeader.toLowerCase().startsWith("bearer ")) {
    return authorizationHeader.slice(7).trim();
  }

  if (req.query && req.query.token) {
    return String(req.query.token).trim();
  }

  return "";
}

async function requireAuthenticatedUser(req, res, next) {
  try {
    const token = getBearerToken(req);

    if (!token) {
      return res.status(401).json({
        status: "error",
        message: "Missing session token"
      });
    }

    const { data, error } = await authClient.auth.getUser(token);

    if (error || !data?.user) {
      return res.status(401).json({
        status: "error",
        message: "Invalid or expired session. Please log in again."
      });
    }

    req.authUser = sanitizeUser(data.user);
    req.user = req.authUser;

    // Ensure user row exists in public.users so foreign keys (sections, uploaded_documents) are satisfied
    await ensureUserInPublicUsers(data.user);

    return next();
  } catch (error) {
    console.error("Authentication middleware error:", error);
    return res.status(500).json({
      status: "error",
      message: "Failed to validate the current user"
    });
  }
}

module.exports = requireAuthenticatedUser;


