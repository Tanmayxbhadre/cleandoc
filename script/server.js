const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

console.log("🔥 NEW SERVER FILE RUNNING");

const app = express();

// ✅ Enhanced CORS configuration
app.use(cors({
  origin: ["http://localhost:3000", "http://localhost:3001", "http://127.0.0.1:5500", "http://localhost:5500"],
  credentials: true
}));

app.use(express.json());

// ✅ MongoDB Connection with proper timeout and retry settings
const mongoURI = process.env.MONGODB_URI;

mongoose.connect(mongoURI, {
  connectTimeoutMS: 5000,
  socketTimeoutMS: 45000,
  retryWrites: true,
  w: "majority"
})
.then(() => {
  console.log("✅ MongoDB Connected Successfully");
  console.log("Database: studymate");
})
.catch(err => {
  console.error("❌ MongoDB Connection Error:", err.message);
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
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json("❌ All fields are required");
    }

    const user = new User({ name, email, password });
    await user.save();

    res.json("✅ User Registered Successfully");
  } catch (err) {
    console.error("Signup Error:", err.message);
    res.status(500).json("❌ Error: " + err.message);
  }
});

// ✅ TEST ROUTE (IMPORTANT)
app.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log("Login attempt:", email, password); // 🔥 debug

    const user = await User.findOne({ email, password });

    if (user) {
      res.json("✅ Login Successful");
    } else {
      res.json("❌ Invalid Credentials");
    }

  } catch (err) {
    console.log(err);
    res.json("❌ Error");
  }
});

// ✅ GET / TEST ROUTE
app.get("/", (req, res) => {
  res.send("Server is working 🚀");
});

// ✅ START SERVER
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});