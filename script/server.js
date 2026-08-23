const express = require("express");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
require("dotenv").config();

const { supabase } = require("../utils/supabase");
const { createSessionToken } = require("../utils/sessionToken");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { sendPasswordResetEmail } = require("../utils/mailer");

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

    const { data: user, error } = await supabase
      .from("users")
      .select("id, email")
      .eq("email", email)
      .maybeSingle();

    if (error) {
      console.error("Supabase user search error during forgot-password:", error);
    }

    const successMsg = "If an account with that email exists, a password reset link has been sent.";

    if (!user) {
      return res.status(200).json({
        status: "success",
        message: successMsg
      });
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const resetTokenExpires = new Date(Date.now() + 3600000).toISOString();

    const { error: updateError } = await supabase
      .from("users")
      .update({
        reset_token: resetToken,
        reset_token_expires: resetTokenExpires
      })
      .eq("id", user.id);

    if (updateError) {
      console.error("Failed to store reset token in database:", updateError);
      return res.status(500).json({
        status: "error",
        message: "Failed to generate password reset token"
      });
    }

    const protocol = req.protocol || "http";
    const host = req.get("host") || "localhost:3001";
    const resetUrl = `${protocol}://${host}/reset-password.html?token=${resetToken}`;

    await sendPasswordResetEmail(email, resetUrl);

    return res.status(200).json({
      status: "success",
      message: successMsg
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
    const rawToken = typeof req.body?.token === "string" ? req.body.token : "";
    const rawPassword = typeof req.body?.password === "string" ? req.body.password : "";

    const token = rawToken.trim();
    const password = rawPassword;

    if (!token) {
      return res.status(400).json({
        status: "error",
        message: "Reset token is missing or invalid"
      });
    }

    if (!password || password.length < 6) {
      return res.status(400).json({
        status: "error",
        message: "Password must be at least 6 characters long"
      });
    }

    const { data: user, error } = await supabase
      .from("users")
      .select("id, reset_token, reset_token_expires")
      .eq("reset_token", token)
      .maybeSingle();

    if (error || !user) {
      return res.status(400).json({
        status: "error",
        message: "Invalid or expired password reset link"
      });
    }

    if (user.reset_token_expires && new Date(user.reset_token_expires).getTime() < Date.now()) {
      return res.status(400).json({
        status: "error",
        message: "Password reset link has expired. Please request a new one."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const { error: updateError } = await supabase
      .from("users")
      .update({
        password: hashedPassword,
        reset_token: null,
        reset_token_expires: null
      })
      .eq("id", user.id);

    if (updateError) {
      console.error("Failed to update password in database:", updateError);
      return res.status(500).json({
        status: "error",
        message: "Failed to update password. Please try again."
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Password reset successfully. You can now log in with your new password."
    });
  } catch (error) {
    console.error("Reset password route error:", error);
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
app.post("/forgot-password", handleForgotPassword);
app.post("/api/forgot-password", handleForgotPassword);
app.post("/reset-password", handleResetPassword);
app.post("/api/reset-password", handleResetPassword);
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
