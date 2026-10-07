const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
require("dotenv").config();

// Check environment variables during dev startup
if (!process.env.SUPABASE_URL) {
  console.warn("[CLEANDOC WARNING] Missing SUPABASE_URL environment variable.");
}
if (!process.env.SUPABASE_KEY && !process.env.SUPABASE_SERVICE_ROLE_KEY && !process.env.SUPABASE_ANON_KEY) {
  console.warn("[CLEANDOC WARNING] Missing SUPABASE_KEY environment variable.");
}

const { supabase, createClient, supabaseUrl, supabaseKey } = require("../utils/supabase");
const { createSessionToken } = require("../utils/sessionToken");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { sendPasswordResetEmail } = require("../utils/mailer");

const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");

// Isolated auth client for end-user auth operations (login, signup, reset)
const authClient = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false
  }
});

const app = express();
const PORT = process.env.PORT || 3001;

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
  "https://cleandoc.tech",
  "https://www.cleandoc.tech"
];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || allowedOrigins.includes(origin) || origin.includes("localhost") || origin.includes("127.0.0.1")) {
      callback(null, true);
    } else {
      callback(new Error("Origin is not allowed"));
    }
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use((req, res, next) => { res.setHeader("X-Content-Type-Options", "nosniff"); res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin"); res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()"); if (req.path.startsWith("/api/") || ["/dashboard", "/dashboard.html", "/app", "/view-document.html"].includes(req.path)) res.setHeader("Cache-Control", "no-store"); if (req.path.startsWith("/api/") || ["/dashboard", "/dashboard.html", "/app", "/view-document.html"].includes(req.path)) res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive"); next(); });
app.use(express.json());

console.log(`[CLEANDOC] Initializing server on port ${PORT}...`);
console.log("[CLEANDOC] Using Supabase Auth & Database...");

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim().toLowerCase());
}

function extractName(user, defaultFallback = "") {
  if (!user) return defaultFallback || "User";
  if (user.user_metadata && user.user_metadata.name) return user.user_metadata.name;
  if (user.user_metadata && user.user_metadata.full_name) return user.user_metadata.full_name;
  if (user.user_metadata && user.user_metadata.display_name) return user.user_metadata.display_name;
  if (user.name) return user.name;
  if (defaultFallback) return defaultFallback;
  if (user.email) return user.email.split("@")[0];
  return "User";
}

function sanitizeUser(user, fallbackName = "") {
  return {
    id: String(user.id),
    name: extractName(user, fallbackName),
    email: user.email || ""
  };
}

async function handleSignup(req, res) {
  try {
    const rawName = typeof req.body?.name === "string" ? req.body.name : "";
    const rawEmail = typeof req.body?.email === "string" ? req.body.email : "";
    const rawPassword = typeof req.body?.password === "string" ? req.body.password : "";

    const name = rawName.trim();
    const email = rawEmail.trim().toLowerCase();
    const password = rawPassword;

    if (!name || !email || !password) {
      return res.status(400).json({
        status: "error",
        message: "Name, email, and password are required"
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        status: "error",
        message: "Please enter a valid email address"
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        status: "error",
        message: "Password must be at least 6 characters long"
      });
    }

    let user = null;
    let session = null;

    // Create user with admin API to ensure email is auto-confirmed and avoids confirmation hurdles
    const { data: createData, error: createError } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { name }
    });

    if (createError) {
      console.error("Supabase Auth createUser error:", createError);
      const isAlreadyRegistered = createError.message && (
        createError.message.toLowerCase().includes("already registered") ||
        createError.message.toLowerCase().includes("already been registered") ||
        createError.message.toLowerCase().includes("user already exists")
      );

      if (isAlreadyRegistered) {
        return res.status(409).json({
          status: "error",
          message: "An account with this email already exists. Please log in instead."
        });
      }

      return res.status(400).json({
        status: "error",
        message: createError.message || "Failed to create user account"
      });
    }

    user = createData.user;

    // Ensure user exists in public.users for foreign key relationships (sections, uploaded_documents)
    await supabase.from("users").upsert({
      id: String(user.id),
      name: name || extractName(user, name),
      email: email,
      password: "SUPABASE_AUTH_MANAGED"
    }, { onConflict: "id" });

    // Sign in immediately to create valid session token for client
    const { data: loginData } = await authClient.auth.signInWithPassword({ email, password });
    session = loginData?.session || null;

    const sanitizedUser = sanitizeUser(user, name);

    return res.status(201).json({
      status: "success",
      message: "Signup successful",
      user: sanitizedUser,
      token: session ? session.access_token : null,
      session: session
    });
  } catch (error) {
    console.error("Signup route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
}

async function ensureLegacyUserInAuth(email) {
  try {
    const { data: legacyUser } = await supabase
      .from("users")
      .select("id, name, email, password")
      .ilike("email", email.trim().toLowerCase())
      .maybeSingle();

    if (legacyUser && legacyUser.id) {
      await supabase.auth.admin.createUser({
        id: legacyUser.id,
        email: legacyUser.email.trim().toLowerCase(),
        email_confirm: true,
        user_metadata: { name: legacyUser.name || "" }
      });
      return legacyUser;
    }
  } catch (err) {
    // If already in auth.users or ignore
  }
  return null;
}

async function handleLogin(req, res) {
  try {
    const rawEmail = typeof req.body?.email === "string" ? req.body.email : "";
    const rawPassword = typeof req.body?.password === "string" ? req.body.password : "";

    const email = rawEmail.trim().toLowerCase();
    const password = rawPassword;

    if (!email || !password) {
      return res.status(400).json({
        status: "error",
        message: "Email and password are required"
      });
    }

    if (!isValidEmail(email)) {
      return res.status(400).json({
        status: "error",
        message: "Please enter a valid email address"
      });
    }

    let { data, error } = await authClient.auth.signInWithPassword({
      email,
      password
    });

    // Auto-confirm if user was created without email confirmation
    if (error && error.message && error.message.toLowerCase().includes("email not confirmed")) {
      const { data: list } = await supabase.auth.admin.listUsers();
      const unconfirmedUser = list?.users?.find(u => u.email === email);
      if (unconfirmedUser) {
        await supabase.auth.admin.updateUserById(unconfirmedUser.id, { email_confirm: true });
        const retry = await authClient.auth.signInWithPassword({ email, password });
        if (retry.data?.session) {
          data = retry.data;
          error = null;
        }
      }
    }

    // Backward-compatibility check for legacy users in public.users table
    if (error || !data?.user || !data?.session) {
      const { data: legacyUser } = await supabase
        .from("users")
        .select("id, name, email, password")
        .ilike("email", email)
        .maybeSingle();

      if (legacyUser && legacyUser.password) {
        let isLegacyMatch = false;
        if (legacyUser.password.startsWith("$2a$") || legacyUser.password.startsWith("$2b$") || legacyUser.password.startsWith("$2y$")) {
          isLegacyMatch = await bcrypt.compare(password, legacyUser.password);
        } else {
          isLegacyMatch = (legacyUser.password === password);
        }

        if (isLegacyMatch) {
          try {
            await supabase.auth.admin.createUser({
              id: legacyUser.id,
              email: legacyUser.email.trim().toLowerCase(),
              password: password,
              email_confirm: true,
              user_metadata: { name: legacyUser.name || "" }
            });
          } catch (createErr) {
            await supabase.auth.admin.updateUserById(legacyUser.id, { password, email_confirm: true });
          }

          const retryLogin = await authClient.auth.signInWithPassword({ email, password });
          if (retryLogin.data?.session) {
            data = retryLogin.data;
            error = null;
          }
        }
      }
    }

    if (error || !data?.user || !data?.session) {
      console.error("Supabase Auth signInWithPassword error:", error);
      return res.status(401).json({
        status: "error",
        message: error?.message || "Invalid email or password"
      });
    }

    const sanitizedUser = sanitizeUser(data.user);

    // Sync into public.users to ensure foreign key integrity
    await supabase.from("users").upsert({
      id: String(data.user.id),
      name: sanitizedUser.name,
      email: (data.user.email || "").toLowerCase(),
      password: "SUPABASE_AUTH_MANAGED"
    }, { onConflict: "id" });

    return res.status(200).json({
      status: "success",
      message: "Login successful",
      user: sanitizedUser,
      token: data.session.access_token,
      session: data.session
    });
  } catch (error) {
    console.error("Login route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
}

async function handleForgotPassword(req, res) {
  try {
    const rawEmail = typeof req.body?.email === "string" ? req.body.email : "";
    const email = rawEmail.trim().toLowerCase();

    if (!email || !isValidEmail(email)) {
      return res.status(400).json({
        status: "error",
        message: "Please enter a valid email address"
      });
    }

    // Ensure legacy user exists in Supabase Auth so Supabase can dispatch the reset email
    await ensureLegacyUserInAuth(email);

    const forwardedHost = req.get("x-forwarded-host");
    const forwardedProto = req.get("x-forwarded-proto") || req.protocol;
    const reqHost = req.get("host") || "";

    let origin = req.get("origin");
    if (!origin) {
      if (forwardedHost) {
        origin = `${forwardedProto}://${forwardedHost}`;
      } else if (reqHost.includes("localhost") || reqHost.includes("127.0.0.1")) {
        origin = `http://${reqHost}`;
      } else {
        origin = "https://cleandoc.tech";
      }
    }
    const redirectTo = `${origin}/reset-password.html`;

    console.log(`[CLEANDOC] Requesting Supabase to send password reset email to: ${email} (redirectTo: ${redirectTo})`);

    const { data, error } = await authClient.auth.resetPasswordForEmail(email, {
      redirectTo
    });

    if (error) {
      console.error("Supabase Auth resetPasswordForEmail error:", error);
      if (error.message && error.message.toLowerCase().includes("rate limit")) {
        return res.status(429).json({
          status: "error",
          message: "Supabase email rate limit reached. Please wait a few minutes before trying again."
        });
      }
      return res.status(400).json({
        status: "error",
        message: error.message || "Unable to send the reset link. Please try again."
      });
    }

    return res.status(200).json({
      status: "success",
      message: "If an account exists with this email, we've sent you a password reset link."
    });
  } catch (error) {
    console.error("Forgot password route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
}

async function handleResetPassword(req, res) {
  try {
    const rawToken = typeof req.body?.token === "string" ? req.body.token : (typeof req.body?.access_token === "string" ? req.body.access_token : "");
    const rawPassword = typeof req.body?.password === "string" ? req.body.password : "";

    const token = rawToken.trim();
    const password = rawPassword;

    if (!password || password.length < 6) {
      return res.status(400).json({
        status: "error",
        message: "Password must be at least 6 characters long"
      });
    }

    if (!token) {
      return res.status(400).json({
        status: "error",
        message: "This password reset link is invalid or has expired."
      });
    }

    let userId = null;

    // 1. Try resolving as Supabase access token (from recovery redirect URL hash)
    const { data: userData } = await authClient.auth.getUser(token);
    if (userData?.user?.id) {
      userId = userData.user.id;
    } else {
      // 2. Try verifying as OTP / token_hash
      const { data: otpData } = await authClient.auth.verifyOtp({
        token_hash: token,
        type: "recovery"
      });
      if (otpData?.user?.id) {
        userId = otpData.user.id;
      } else {
        // 3. Try exchanging as PKCE code if applicable
        try {
          const { data: codeData } = await authClient.auth.exchangeCodeForSession(token);
          if (codeData?.user?.id) {
            userId = codeData.user.id;
          }
        } catch (codeErr) {
          // ignore
        }
      }
    }

    if (!userId) {
      return res.status(400).json({
        status: "error",
        message: "This password reset link is invalid or has expired."
      });
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(userId, {
      password: password
    });

    if (updateError) {
      console.error("Failed to update user password in Supabase Auth:", updateError);
      return res.status(500).json({
        status: "error",
        message: updateError.message || "Unable to update your password. Please try again."
      });
    }

    // Sync legacy public.users record if present
    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      await supabase.from("users").update({ password: hashedPassword }).eq("id", userId);
    } catch (legacyErr) {
      // Ignore if public.users is not used
    }

    return res.status(200).json({
      status: "success",
      message: "Password updated successfully! You can now log in with your new password."
    });
  } catch (error) {
    console.error("Reset password route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
}

async function handleChangePassword(req, res) {
  try {
    const rawPassword = typeof req.body?.password === "string" ? req.body.password : "";
    const password = rawPassword.trim();

    if (!password || password.length < 6) {
      return res.status(400).json({
        status: "error",
        message: "New password must be at least 6 characters long."
      });
    }

    if (!req.user || !req.user.id) {
      return res.status(401).json({
        status: "error",
        message: "Unauthorized. Please log in again."
      });
    }

    const { error: updateError } = await supabase.auth.admin.updateUserById(req.user.id, {
      password: password
    });

    if (updateError) {
      console.error("Failed to change password in Supabase Auth:", updateError);
      return res.status(500).json({
        status: "error",
        message: updateError.message || "Failed to update password. Please try again."
      });
    }

    // Sync legacy public.users record if present
    try {
      const hashedPassword = await bcrypt.hash(password, 10);
      await supabase.from("users").update({ password: hashedPassword }).eq("id", req.user.id);
    } catch (legacyErr) {
      // Ignore if public.users is not used
    }

    return res.status(200).json({
      status: "success",
      message: "Password changed successfully!"
    });
  } catch (error) {
    console.error("Change password route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
}

function handleGoogleAuthRedirect(req, res) {
  try {
    const referer = req.get("referer") || "";
    const host = req.get("x-forwarded-host") || req.get("host") || "";
    let origin = "https://cleandoc.tech";

    if (referer.includes("localhost") || host.includes("localhost")) {
      origin = "http://localhost:3001";
    }

    const redirectTo = `${origin}/dashboard.html`;
    const supabaseUrl = process.env.SUPABASE_URL || "https://xzhpduhbcbujziblbyhu.supabase.co";
    const authUrl = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;

    console.log(`[CLEANDOC] Initiating Google OAuth -> Redirecting to: ${redirectTo}`);
    return res.redirect(authUrl);
  } catch (error) {
    console.error("Google auth redirect error:", error);
    return res.status(500).send("Failed to initiate Google authentication");
  }
}

app.get("/", (req, res) => {
  const acceptHeader = req.headers.accept || "";
  if (acceptHeader.includes("application/json") || req.query.format === "json" || req.headers["user-agent"]?.includes("curl")) {
    return res.json({
      status: "ok",
      service: "CleanDoc API"
    });
  }
  const indexPath = path.join(__dirname, "..", "index.html");
  if (fs.existsSync(indexPath)) {
    return res.sendFile(indexPath);
  }
  return res.json({
    status: "ok",
    service: "CleanDoc API"
  });
});

app.get(["/health", "/api/health"], (req, res) => {
  return res.json({
    status: "ok",
    service: "CleanDoc API"
  });
});

app.get("/home", (req, res) => {
  res.redirect(301, "/");
});

app.get("/login", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "login.html"));
});

app.get("/signup", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "signup.html"));
});

app.get("/forgot-password", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "forgot-password.html"));
});

app.get("/reset-password", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "reset-password.html"));
});

app.get(["/dashboard", "/app"], (req, res) => {
  res.sendFile(path.join(__dirname, "..", "dashboard.html"));
});

app.get(["/pricing", "/pricing.html"], (req, res) => {
  res.sendFile(path.join(__dirname, "..", "pricing.html"));
});

app.get(["/payment/success", "/payment-success", "/payment-success.html"], (req, res) => {
  res.sendFile(path.join(__dirname, "..", "payment-success.html"));
});

app.get(["/payment/failed", "/payment-failed", "/payment-failed.html"], (req, res) => {
  res.sendFile(path.join(__dirname, "..", "payment-failed.html"));
});

app.get("/api", (req, res) => {
  res.json({
    status: "ok",
    service: "CleanDoc API"
  });
});

const dropboxRouter = require("../routes/dropbox");
const sectionsRouter = require("../routes/sections");
const subscriptionRouter = require("../routes/subscription");
const webhooksRouter = require("../routes/webhooks");
const adminRouter = require("../routes/admin");

// Uploaded documents are never exposed through a public static mount.
app.use(express.static(path.join(__dirname, "..")));

app.post("/signup", handleSignup);
app.post("/api/signup", handleSignup);
app.post("/login", handleLogin);
app.post("/api/login", handleLogin);
app.post("/forgot-password", handleForgotPassword);
app.post("/api/forgot-password", handleForgotPassword);
app.post("/reset-password", handleResetPassword);
app.post("/api/reset-password", handleResetPassword);
app.post("/change-password", requireAuthenticatedUser, handleChangePassword);
app.post("/api/auth/change-password", requireAuthenticatedUser, handleChangePassword);
app.post("/api/change-password", requireAuthenticatedUser, handleChangePassword);

app.get("/auth/google", handleGoogleAuthRedirect);
app.get("/api/auth/google", handleGoogleAuthRedirect);

app.get("/api/auth/me", requireAuthenticatedUser, (req, res) => {
  return res.json({
    status: "success",
    user: req.user
  });
});

app.use("/api/dropbox", dropboxRouter);
app.use("/api/sections", sectionsRouter);
app.use("/api/subscription", subscriptionRouter);
app.use("/api/webhooks", webhooksRouter);
app.use("/api/admin", adminRouter);

// 404 Handler for unmatched routes
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({
      status: "error",
      message: `API route not found: ${req.method} ${req.path}`
    });
  }
  const notFoundPath = path.join(__dirname, "..", "404.html");
  if (fs.existsSync(notFoundPath)) {
    return res.status(404).sendFile(notFoundPath);
  }
  return res.status(404).json({ status: "error", message: "Page not found" });
});

// Centralized error handler with dev logging
app.use((error, req, res, next) => {
  console.error(`[CLEANDOC ERROR] ${req.method} ${req.path} - ${error.message || error}`);
  if (error.stack) {
    console.error(error.stack);
  }

  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        status: "error",
        message: "File size must be 25MB or smaller"
      });
    }

    return res.status(400).json({
      status: "error",
      message: error.message || "Upload failed"
    });
  }

  if (
    error &&
    (
      error.message === "Only PDF, DOC, DOCX, JPG, PNG, GIF, and WEBP files are supported." ||
      error.message === "Only documents, PDFs, images, code files, text files, and ZIP files are supported."
    )
  ) {
    return res.status(400).json({
      status: "error",
      message: error.message
    });
  }

  return res.status(500).json({
    status: "error",
    message: "Internal server error"
  });
});

app.listen(PORT, () => {
  console.log(`[CLEANDOC] Server running on port ${PORT}`);
});

