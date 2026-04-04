const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

console.log("🔥 NEW SERVER FILE RUNNING");

const app = express();

app.use(cors());
app.use(express.json());

// ✅ MongoDB
mongoose.connect("mongodb+srv://tanmaybhadre6_db:5zlzLmJ417k1Xqqt@studymate.ayqik1h.mongodb.net/")
.then(() => console.log("✅ MongoDB Connected"))
.catch(err => console.log(err));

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

    const user = new User({ name, email, password });
    await user.save();

    res.json("✅ User Registered");
  } catch (err) {
    console.log(err);
    res.status(500).json("❌ Error");
  }
});

// ✅ TEST ROUTE (IMPORTANT)
app.get("/", (req, res) => {
  res.send("Server is working 🚀");
});

app.listen(5000, () => {
  console.log("🚀 Server running on port 5000");
});