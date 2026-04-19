const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const app = express();

const explicitAllowedOrigins = [
  process.env.FRONTEND_URL,
  "https://study-mate.netlify.app"
].filter(Boolean);

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim().toLowerCase());
}

function isAllowedOrigin(origin) {
  if (!origin) {
    return true;
  }

  if (explicitAllowedOrigins.includes(origin)) {
    return true;
  }

  try {
    const parsedOrigin = new URL(origin);
    const { protocol, hostname } = parsedOrigin;

    const isLocalOrigin =
      protocol === "http:" && (hostname === "localhost" || hostname === "127.0.0.1");

    const isNetlifyOrigin =
      protocol === "https:" && hostname.endsWith(".netlify.app");

    return isLocalOrigin || isNetlifyOrigin;
  } catch (error) {
    console.warn("Invalid origin received:", origin);
    return false;
  }
}

const corsOptions = {
  origin(origin, callback) {
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }

    console.warn("Blocked by CORS:", origin);
    return callback(null, false);
  },
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 204
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

app.use(express.json());

// ✅ MongoDB connection
const mongoURI = process.env.MONGODB_URI;

mongoose.connect(mongoURI)
.then(() => console.log("✅ MongoDB Connected"))
.catch(err => {
  console.log("❌ MongoDB Error:", err);
  process.exit(1);
});

// ✅ Schema
const UserSchema = new mongoose.Schema({
  name: String,
  email: String,
  password: String
});

const User = mongoose.model("User", UserSchema);

// ✅ Signup API
app.post("/signup", async (req, res) => {
  try {
    console.log("Signup request received:", { email: req.body?.email });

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
      console.warn("Signup failed: email already exists", { email });
      return res.status(409).json({
        status: "error",
        message: "An account with this email already exists"
      });
    }

    const user = new User({ name, email, password });
    await user.save();

    console.log("Signup successful:", { email });
    return res.status(201).json({
      status: "success",
      message: "Signup successful"
    });
  } catch (err) {
    console.error("Signup route error:", err);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
});

// ✅ Login API
app.post("/login", async (req, res) => {
  try {
    console.log("Login request received:", { email: req.body?.email });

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

    if (!user) {
      console.warn("Login failed: user not found", { email });
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password"
      });
    }

    if (user.password !== password) {
      console.warn("Login failed: incorrect password", { email });
      return res.status(401).json({
        status: "error",
        message: "Invalid email or password"
      });
    }

    const safeUser = {
      id: user._id,
      name: user.name,
      email: user.email
    };

    console.log("Login successful:", { email });

    return res.status(200).json({
      status: "success",
      message: "Login successful",
      user: safeUser
    });
  } catch (err) {
    console.error("Login route error:", err);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
});

// ✅ Test route
app.get("/", (req, res) => {
  res.send("Server working 🚀");
});

// ✅ Start server
const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`Server running on ${PORT}`);
});
