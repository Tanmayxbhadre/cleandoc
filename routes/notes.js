const fs = require("fs");
const path = require("path");
const express = require("express");
const multer = require("multer");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");
const notesController = require("../controllers/notesController");

const router = express.Router();
const uploadDirectory = path.join(process.cwd(), "uploads");

fs.mkdirSync(uploadDirectory, { recursive: true });

const allowedMimeTypes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp"
]);

const allowedExtensions = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".jpg",
  ".jpeg",
  ".png",
  ".gif",
  ".webp"
]);

const storage = multer.diskStorage({
  destination(req, file, callback) {
    callback(null, uploadDirectory);
  },
  filename(req, file, callback) {
    const extension = path.extname(String(file.originalname || "")).toLowerCase();
    const sanitizedBaseName = path
      .basename(String(file.originalname || "study-file"), extension)
      .replace(/[^a-z0-9-_]+/gi, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase()
      .slice(0, 60);
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    const fileName = `${sanitizedBaseName || "study-file"}-${uniqueSuffix}${extension}`;

    callback(null, fileName);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024
  },
  fileFilter(req, file, callback) {
    const extension = path.extname(String(file.originalname || "")).toLowerCase();
    const mimeType = String(file.mimetype || "").toLowerCase();

    if (allowedMimeTypes.has(mimeType) || allowedExtensions.has(extension)) {
      return callback(null, true);
    }

    return callback(new Error("Only PDF, DOC, DOCX, JPG, PNG, GIF, and WEBP files are supported."));
  }
});

router.get("/", requireAuthenticatedUser, notesController.getNotes);
router.post("/create", requireAuthenticatedUser, notesController.createNote);
router.post("/upload", requireAuthenticatedUser, upload.single("file"), notesController.uploadNote);
router.delete("/:id", requireAuthenticatedUser, notesController.deleteNote);
router.put("/favorite/:id", requireAuthenticatedUser, notesController.toggleFavorite);
router.get("/:id/view", requireAuthenticatedUser, notesController.streamNoteFile);
router.get("/:id/download", requireAuthenticatedUser, notesController.downloadNoteFile);

module.exports = router;
