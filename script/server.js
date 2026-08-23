const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
require("dotenv").config();

const { supabase } = require("../utils/supabase");
const { createSessionToken } = require("../utils/sessionToken");
const bcrypt = require("bcryptjs");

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
      .maybeSingle();

    if (existingUser) {
      return res.status(409).json({
        status: "error",
        message: "An account with this email already exists"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const { data: newUser, error: createError } = await supabase
      .from("users")
      .insert({ name, email, password: hashedPassword })
      .select("id, name, email")
      .single();

    if (createError || !newUser) {
      console.error("Supabase user insert error:", createError);
      return res.status(500).json({
        status: "error",
        message: "Failed to create user account"
      });
    }

    const sanitizedUser = sanitizeUser(newUser);

    return res.status(201).json({
      status: "success",
      message: "Signup successful",
      user: sanitizedUser,
      token: createSessionToken({ _id: newUser.id })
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

    if (error || !user) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password"
      });
    }

    let isPasswordValid = false;

    if (user.password) {
      if (user.password.startsWith("$2a$") || user.password.startsWith("$2b$") || user.password.startsWith("$2y$")) {
        isPasswordValid = await bcrypt.compare(password, user.password);
      } else {
        // Fallback check for legacy unhashed plain-text passwords
        isPasswordValid = (user.password === password);
        if (isPasswordValid) {
          // Seamlessly auto-upgrade plain-text password to bcrypt hash in database
          try {
            const upgradedHash = await bcrypt.hash(password, 10);
            await supabase.from("users").update({ password: upgradedHash }).eq("id", user.id);
          } catch (upgradeError) {
            console.error("Failed to auto-upgrade legacy password to bcrypt:", upgradeError);
          }
        }
      }
    }

    if (!isPasswordValid) {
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
