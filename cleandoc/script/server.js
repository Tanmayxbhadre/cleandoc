const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
require("dotenv").config();

const { supabase } = require("../utils/supabase");
const { createSessionToken } = require("../utils/sessionToken");

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json());

console.log(`[CLEANDOC] Initializing server on port ${PORT}...`);
console.log("[CLEANDOC] Using Supabase Postgres Database...");

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim().toLowerCase());
}

function sanitizeUser(user) {
  return {
    id: String(user.id),
    name: user.name,
    email: user.email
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

    const { data: existingUser } = await supabase
      .from("users")
      .select("id")
      .eq("email", email)
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { name } }
    });

    let user = data?.user;
    let session = data?.session;

    if (error) {
      console.error("Supabase Auth signUp error:", error);
      const isAlreadyRegistered = error.message && error.message.toLowerCase().includes("already registered");
      const isRateLimit = error.message && error.message.toLowerCase().includes("rate limit");

      if (isAlreadyRegistered) {
        return res.status(409).json({
          status: "error",
          message: "An account with this email already exists"
        });
      }

      // If hit email sending rate limit, fallback to admin user creation (bypasses email confirmation)
      if (isRateLimit) {
        console.log("[CLEANDOC] Rate limit hit on signUp email, attempting admin.createUser fallback...");
        const { data: adminData, error: adminError } = await supabase.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { name }
        });

        if (!adminError && adminData?.user) {
          user = adminData.user;
          // Sign in to generate valid session token for client
          const { data: loginData } = await supabase.auth.signInWithPassword({ email, password });
          session = loginData?.session || null;
        } else {
          console.error("Admin user creation fallback error:", adminError);
          return res.status(429).json({
            status: "error",
            message: "Email rate limit exceeded by Supabase. You can disable 'Confirm email' in Supabase Dashboard (Auth > Settings) or try again later."
          });
        }
      } else {
        return res.status(400).json({
          status: "error",
          message: error.message || "Failed to create user account"
        });
      }
    }

    if (!user) {
      return res.status(500).json({
        status: "error",
        message: "Failed to create user account with Supabase Auth"
      });
    }

    const sanitizedUser = sanitizeUser(user, name);

    return res.status(201).json({
      status: "success",
      message: session ? "Signup successful" : "Signup successful! Please check your email if confirmation is required.",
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

    const { data: user, error } = await supabase
      .from("users")
      .select("*")
      .eq("email", email)
      .maybeSingle();

    if (error || !user || user.password !== password) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password"
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Login successful",
      user: sanitizeUser(user),
      token: createSessionToken({ _id: user.id })
    });
  } catch (error) {
    console.error("Login route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
}

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "..", "home.html"));
});

app.get("/api", (req, res) => {
  res.json({
    status: "success",
    message: "CleanDoc API is running (Supabase Postgres)."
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
