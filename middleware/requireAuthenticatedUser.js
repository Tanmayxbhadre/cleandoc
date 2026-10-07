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

function sanitizeUser(user, dbUser = {}) {
  const plan = dbUser.plan || user.user_metadata?.plan || "free";
  const subscriptionStatus = dbUser.subscription_status || "inactive";
  return {
    id: String(user.id),
    name: extractUserName(user),
    email: user.email || "",
    plan: plan.toLowerCase(),
    isPro: plan.toLowerCase() === "pro" && (subscriptionStatus === "active" || subscriptionStatus === "cancelled"),
    subscriptionStatus: subscriptionStatus
  };
}

const syncedUserIds = new Set();

async function ensureUserInPublicUsers(user) {
  if (!user || !user.id) return null;
  const userId = String(user.id);

  try {
    const name = extractUserName(user);
    const email = (user.email || "").trim().toLowerCase();
    
    // Check if user already exists
    const { data: existingUser } = await supabase
      .from("users")
      .select("id, plan, subscription_status, document_limit")
      .eq("id", userId)
      .maybeSingle();

    if (existingUser) {
      syncedUserIds.add(userId);
      return existingUser;
    }

    const { data: newUser, error } = await supabase
      .from("users")
      .upsert({
        id: userId,
        name: name,
        email: email,
        password: "SUPABASE_AUTH_MANAGED",
        plan: "free",
        subscription_status: "inactive",
        document_limit: 15
      }, { onConflict: "id" })
      .select()
      .maybeSingle();

    if (!error) {
      syncedUserIds.add(userId);
      return newUser;
    } else {
      console.error("[ENSURE USER ERROR]", error);
    }
  } catch (err) {
    console.error("[ENSURE USER EXCEPTION]", err);
  }
  return null;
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

    // Ensure user row exists in public.users so foreign keys (sections, uploaded_documents) are satisfied
    const dbUser = await ensureUserInPublicUsers(data.user);

    req.authUser = sanitizeUser(data.user, dbUser || {});
    req.user = req.authUser;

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


