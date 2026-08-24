const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
require("dotenv").config();

const { supabase } = require("../utils/supabase");
const { createSessionToken } = require("../utils/sessionToken");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json());

console.log(`[CLEANDOC] Initializing server on port ${PORT}...`);
console.log("[CLEANDOC] Using Supabase Auth & Database...");

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim().toLowerCase());
}

function extractName(user, defaultFallback = "") {
  if (!user) return defaultFallback;
  if (user.user_metadata && user.user_metadata.name) return user.user_metadata.name;
  if (user.user_metadata && user.user_metadata.full_name) return user.user_metadata.full_name;
  if (user.email) return user.email.split("@")[0];
  return defaultFallback || "User";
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

    // 1. Try standard Supabase Auth signUp
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name }
      }
    });

    if (data?.user) {
      // In Supabase Auth, empty identities array means email is already registered
      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return res.status(409).json({
          status: "error",
          message: "An account with this email already exists. Please log in instead."
        });
      }
      user = data.user;
      session = data.session || null;
    }

    if (error) {
      console.warn("Supabase Auth signUp returned error, handling fallback:", error.message);
      const isAlreadyRegistered = error.message && (
        error.message.toLowerCase().includes("already registered") ||
        error.message.toLowerCase().includes("email_exists") ||
        error.code === "email_exists"
      );

      if (isAlreadyRegistered) {
        return res.status(409).json({
          status: "error",
          message: "An account with this email already exists. Please log in instead."
        });
      }

      // Fallback: Admin creation (handles email rate limits or unconfigured mailers smoothly)
      const { data: adminData, error: adminError } = await supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name }
      });

      if (adminError) {
        if (adminError.code === "email_exists" || adminError.message?.toLowerCase().includes("already registered")) {
          return res.status(409).json({
            status: "error",
            message: "An account with this email already exists. Please log in instead."
          });
        }
        return res.status(400).json({
          status: "error",
          message: adminError.message || error.message || "Failed to create user account"
        });
      }

      if (adminData?.user) {
        user = adminData.user;
      }
    }

    // Ensure session is generated so user is logged in right away
    if (user && !session) {
      const { data: loginData } = await supabase.auth.signInWithPassword({ email, password });
      session = loginData?.session || null;
    }

    if (!user) {
      return res.status(500).json({
        status: "error",
        message: "Failed to create user account. Please try again."
      });
    }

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

    let { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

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
            await supabase.auth.admin.updateUserById(legacyUser.id, { password });
          }

          const retryLogin = await supabase.auth.signInWithPassword({ email, password });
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

    const origin = req.get("origin") || (req.protocol + "://" + (req.get("host") || "localhost:3001"));
    const redirectTo = `${origin}/reset-password.html`;

    let actionLink = null;

    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo
    });

    if (error) {
      console.warn("Supabase Auth resetPasswordForEmail encountered rate limit, generating direct recovery link:", error.message);

      // Auto-fallback: Generate direct Supabase recovery link using Admin API
      const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
        type: "recovery",
        email: email,
        options: { redirectTo }
      });

      if (!linkError && linkData?.properties) {
        const hashedToken = linkData.properties.hashed_token;
        const directResetPageLink = `${origin}/reset-password.html?token=${encodeURIComponent(hashedToken)}`;
        actionLink = directResetPageLink;

        console.log(`\n======================================================`);
        console.log(`⚡ [CLEANDOC RESET PASSWORD FORM LINK for ${email}]:`);
        console.log(directResetPageLink);
        console.log(`======================================================\n`);

        // If Resend API Key is set, automatically deliver the email
        if (process.env.RESEND_API_KEY && process.env.RESEND_API_KEY !== "re_xxxxxxxxx") {
          try {
            const { sendPasswordResetEmail } = require("../utils/resend");
            await sendPasswordResetEmail(email, directResetPageLink);
            console.log(`[RESEND] Reset email delivered to ${email} via Resend.`);
          } catch (resendErr) {
            console.warn("[RESEND] Delivery error:", resendErr.message);
          }
        }
      } else {
        return res.status(400).json({
          status: "error",
          message: "Unable to send the reset link. Please try again."
        });
      }
    }

    const isLocal = origin.includes("localhost") || origin.includes("127.0.0.1");

    return res.status(200).json({
      status: "success",
      message: "If an account exists with this email, we've sent you a password reset link.",
      dev_link: isLocal ? actionLink : undefined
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
    const { data: userData } = await supabase.auth.getUser(token);
    if (userData?.user?.id) {
      userId = userData.user.id;
    } else {
      // 2. Try verifying as OTP / token_hash
      const { data: otpData } = await supabase.auth.verifyOtp({
        token_hash: token,
        type: "recovery"
      });
      if (otpData?.user?.id) {
        userId = otpData.user.id;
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
        message: "Unable to update your password. Please try again."
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Password updated successfully."
    });
  } catch (error) {
    console.error("Reset password route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
}

function handleGoogleAuthRedirect(req, res) {
  try {
    const protocol = req.protocol || "http";
    const host = req.get("host") || "localhost:3001";
    const redirectTo = `${protocol}://${host}/index.html`;

    const supabaseUrl = process.env.SUPABASE_URL || "https://xzhpduhbcbujziblbyhu.supabase.co";
    const authUrl = `${supabaseUrl}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;

    return res.redirect(authUrl);
  } catch (error) {
    console.error("Google auth redirect error:", error);
    return res.status(500).send("Failed to initiate Google authentication");
  }
}

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "home.html"));
});

app.get("/home", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "home.html"));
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

app.get("/api", (req, res) => {
  res.json({
    status: "success",
    message: "CleanDoc API is running (Supabase Auth)."
  });
});

const dropboxRouter = require("../routes/dropbox");
const sectionsRouter = require("../routes/sections");

app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));
app.use(express.static(path.join(__dirname, "..")));

app.post("/signup", handleSignup);
app.post("/api/signup", handleSignup);
app.post("/login", handleLogin);
app.post("/api/login", handleLogin);
app.post("/forgot-password", handleForgotPassword);
app.post("/api/forgot-password", handleForgotPassword);
app.post("/reset-password", handleResetPassword);
app.post("/api/reset-password", handleResetPassword);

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

app.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        status: "error",
        message: "File size must be 10MB or smaller"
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

  console.error("Unhandled server error:", error);

  return res.status(500).json({
    status: "error",
    message: "Internal server error"
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
