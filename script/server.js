const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const multer = require("multer");
const path = require("path");
require("dotenv").config();

const User = require("../models/User");
const notesRouter = require("../routes/notes");
const { createSessionToken } = require("../utils/sessionToken");

const app = express();
const PORT = process.env.PORT || 3001;
const MONGODB_URI = process.env.MONGODB_URI;

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json());

if (!MONGODB_URI) {
  console.error("Missing MONGODB_URI in environment variables.");
  process.exit(1);
}

mongoose.connect(MONGODB_URI)
  .then(() => {
    console.log("MongoDB connected successfully.");
  })
  .catch(error => {
    console.error("MongoDB connection failed:", error);
    process.exit(1);
  });

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim().toLowerCase());
}

function sanitizeUser(user) {
  return {
    id: String(user._id),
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

    const existingUser = await User.findOne({ email }).lean();

    if (existingUser) {
      return res.status(409).json({
        status: "error",
        message: "An account with this email already exists"
      });
    }

    const user = await User.create({ name, email, password });
    const sanitizedUser = sanitizeUser(user);

    return res.status(201).json({
      status: "success",
      message: "Signup successful",
      user: sanitizedUser,
      token: createSessionToken(user)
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

    const user = await User.findOne({ email }).lean();

    if (!user || user.password !== password) {
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password"
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Login successful",
      user: sanitizeUser(user),
      token: createSessionToken(user)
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
  res.sendFile(path.join(__dirname, "..", "index.html"));
});

app.get("/api", (req, res) => {
  res.json({
    status: "success",
    message: "StudyMate API is running."
  });
});

const subjectsRouter = require("../routes/subjects");
const practicalsRouter = require("../routes/practicals");
const aiRouter = require("../routes/ai");
const dropboxRouter = require("../routes/dropbox");
const sectionsRouter = require("../routes/sections");

app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));
app.use(express.static(path.join(__dirname, "..")));

app.post("/signup", handleSignup);
app.post("/api/signup", handleSignup);
app.post("/login", handleLogin);
app.post("/api/login", handleLogin);
app.use("/notes", notesRouter);
app.use("/api/notes", notesRouter);
app.use("/api/subjects", subjectsRouter);
app.use("/api/practicals", practicalsRouter);
app.use("/api/ai", aiRouter);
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
