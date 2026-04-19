const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3001;
const MONGODB_URI = process.env.MONGODB_URI;

app.use(cors({
  origin: "*",
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-User-Id"]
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

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true
  },
  password: {
    type: String,
    required: true
  }
});

const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true
    },
    content: {
      type: String,
      required: true,
      trim: true
    },
    isFavorite: {
      type: Boolean,
      default: false
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    }
  },
  {
    timestamps: true
  }
);

const User = mongoose.models.User || mongoose.model("User", userSchema);
const Note = mongoose.models.Note || mongoose.model("Note", noteSchema);

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim().toLowerCase());
}

function getRequestUserId(req) {
  const userId = req.header("x-user-id");
  return typeof userId === "string" ? userId.trim() : "";
}

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email
  };
}

function sanitizeNote(note) {
  const noteId = String(note._id);
  return {
    id: noteId,
    _id: noteId,
    title: note.title,
    content: note.content,
    isFavorite: Boolean(note.isFavorite),
    userId: String(note.userId),
    createdAt: note.createdAt || note.updatedAt || new Date()
  };
}

async function requireAuthenticatedUser(req, res, next) {
  try {
    const userId = getRequestUserId(req);

    if (!userId) {
      return res.status(401).json({
        status: "error",
        message: "Missing user authentication"
      });
    }

    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(401).json({
        status: "error",
        message: "Invalid user authentication"
      });
    }

    const user = await User.findById(userId).lean();

    if (!user) {
      return res.status(401).json({
        status: "error",
        message: "User session is no longer valid. Please log in again."
      });
    }

    req.authUser = sanitizeUser(user);
    return next();
  } catch (error) {
    console.error("Authentication middleware error:", error);
    return res.status(500).json({
      status: "error",
      message: "Failed to validate the current user"
    });
  }
}

app.get("/", (req, res) => {
  res.json({
    status: "success",
    message: "StudyMate API is running."
  });
});

app.post("/signup", async (req, res) => {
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

    return res.status(201).json({
      status: "success",
      message: "Signup successful",
      user: sanitizeUser(user)
    });
  } catch (error) {
    console.error("Signup route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
});

app.post("/login", async (req, res) => {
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
      user: sanitizeUser(user)
    });
  } catch (error) {
    console.error("Login route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Internal server error"
    });
  }
});

app.get("/notes", requireAuthenticatedUser, async (req, res) => {
  try {
    const notes = await Note.find({ userId: req.authUser.id })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      status: "success",
      notes: notes.map(sanitizeNote)
    });
  } catch (error) {
    console.error("Get notes route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Failed to fetch notes"
    });
  }
});

app.post("/notes", requireAuthenticatedUser, async (req, res) => {
  try {
    const rawTitle = typeof req.body?.title === "string" ? req.body.title : "";
    const rawContent = typeof req.body?.content === "string" ? req.body.content : "";
    const title = rawTitle.trim();
    const content = rawContent.trim();
    const isFavorite = Boolean(req.body?.isFavorite);

    if (!title || !content) {
      return res.status(400).json({
        status: "error",
        message: "Title and content are required"
      });
    }

    const note = await Note.create({
      title,
      content,
      isFavorite,
      userId: req.authUser.id
    });

    return res.status(201).json({
      status: "success",
      message: "Note created successfully",
      note: sanitizeNote(note)
    });
  } catch (error) {
    console.error("Create note route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Failed to create note"
    });
  }
});

app.put("/notes/:id", requireAuthenticatedUser, async (req, res) => {
  try {
    const noteId = typeof req.params?.id === "string" ? req.params.id.trim() : "";

    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid note id"
      });
    }

    const updates = {};

    if (Object.prototype.hasOwnProperty.call(req.body || {}, "title")) {
      const title = typeof req.body.title === "string" ? req.body.title.trim() : "";

      if (!title) {
        return res.status(400).json({
          status: "error",
          message: "Title cannot be empty"
        });
      }

      updates.title = title;
    }

    if (Object.prototype.hasOwnProperty.call(req.body || {}, "content")) {
      const content = typeof req.body.content === "string" ? req.body.content.trim() : "";

      if (!content) {
        return res.status(400).json({
          status: "error",
          message: "Content cannot be empty"
        });
      }

      updates.content = content;
    }

    if (Object.prototype.hasOwnProperty.call(req.body || {}, "isFavorite")) {
      updates.isFavorite = Boolean(req.body.isFavorite);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({
        status: "error",
        message: "No valid note fields were provided"
      });
    }

    const note = await Note.findOneAndUpdate(
      { _id: noteId, userId: req.authUser.id },
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!note) {
      return res.status(404).json({
        status: "error",
        message: "Note not found"
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Note updated successfully",
      note: sanitizeNote(note)
    });
  } catch (error) {
    console.error("Update note route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Failed to update note"
    });
  }
});

app.delete("/notes/:id", requireAuthenticatedUser, async (req, res) => {
  try {
    const noteId = typeof req.params?.id === "string" ? req.params.id.trim() : "";

    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid note id"
      });
    }

    const deletedNote = await Note.findOneAndDelete({
      _id: noteId,
      userId: req.authUser.id
    }).lean();

    if (!deletedNote) {
      return res.status(404).json({
        status: "error",
        message: "Note not found"
      });
    }

    return res.status(200).json({
      status: "success",
      message: "Note deleted successfully"
    });
  } catch (error) {
    console.error("Delete note route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Failed to delete note"
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
