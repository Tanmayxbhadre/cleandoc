const path = require("path");
const fs = require("fs");
const express = require("express");
const multer = require("multer");
const mongoose = require("mongoose");
const Section = require("../models/Section");
const UploadedDocument = require("../models/UploadedDocument");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");
const { supabase, BUCKET_NAME } = require("../utils/supabase");

const router = express.Router();

/* ── File type detection ────────────────────────────────────────── */
const allowedExtensions = new Set([
  ".doc", ".docx", ".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp",
  ".c", ".cpp", ".h", ".hpp", ".java", ".py", ".js", ".html", ".css", ".txt", ".zip"
]);

function sanitizeBaseName(fileName) {
  const extension = path.extname(String(fileName || "")).toLowerCase();
  return path
    .basename(String(fileName || "study-file"), extension)
    .replace(/[^a-z0-9-_]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 80) || "study-file";
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[_\-\.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectFileType(file) {
  const extension = path.extname(String(file?.originalname || "")).toLowerCase();
  const mimeType = String(file?.mimetype || "").toLowerCase();

  if (extension === ".pdf" || mimeType === "application/pdf") return "pdf";
  if (extension === ".doc" || extension === ".docx") return "document";
  if ([".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(extension) || mimeType.startsWith("image/")) return "image";
  if ([".c", ".cpp", ".h", ".hpp", ".java", ".py", ".js", ".html", ".css", ".txt"].includes(extension)) return "code";
  if (extension === ".zip") return "archive";
  return "other";
}

/* ── Dynamic auto-sort: match filename against user's sections ─── */
async function detectSection(userId, fileName) {
  const sections = await Section.find({ userId }).lean();
  const normalized = normalizeText(fileName);

  let bestMatch = null;
  let bestScore = 0;

  for (const section of sections) {
    let score = 0;

    // Check section name
    const normName = normalizeText(section.name);
    const nameTokens = normName.split(" ").filter(t => t.length > 0);
    for (const token of nameTokens) {
      const pattern = new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (pattern.test(normalized)) {
        score = Math.max(score, token.length);
      }
    }

    // Check aliases
    const aliases = Array.isArray(section.aliases) ? section.aliases : [];
    for (const alias of aliases) {
      const normAlias = normalizeText(alias);
      if (!normAlias) continue;
      const pattern = new RegExp(`\\b${normAlias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (pattern.test(normalized)) {
        score = Math.max(score, normAlias.length + 5);
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestMatch = section;
    }
  }

  if (bestMatch && bestScore >= 2) {
    return { sectionId: bestMatch._id, sectionName: bestMatch.name };
  }

  return { sectionId: null, sectionName: "Unsorted" };
}

/* ── Multer memory storage (upload directly to Supabase) ────────── */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 30 },
  fileFilter(req, file, callback) {
    const extension = path.extname(String(file.originalname || "")).toLowerCase();
    if (allowedExtensions.has(extension)) {
      return callback(null, true);
    }
    return callback(new Error("Only documents, PDFs, images, code files, text files, and ZIP files are supported."));
  }
});

/* ── Helper to upload buffer to Supabase ────────────────────────── */
async function uploadToSupabase(userId, file) {
  const extension = path.extname(String(file.originalname || "")).toLowerCase();
  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  const storedName = `${sanitizeBaseName(file.originalname)}-${uniqueSuffix}${extension}`;
  const storagePath = `user_${userId}/${storedName}`;

  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(storagePath, file.buffer, {
      contentType: file.mimetype || "application/octet-stream",
      upsert: true
    });

  if (error) {
    console.error("Supabase upload error detail:", error);
    throw new Error(`Cloud storage upload failed: ${error.message}`);
  }

  return { storagePath: data?.path || storagePath, storedName };
}

/* ── Public document shape ──────────────────────────────────────── */
function publicDocument(document) {
  const id = String(document._id);
  return {
    id,
    originalName: document.originalName,
    displayName: document.displayName || document.originalName,
    sectionId: document.sectionId ? String(document.sectionId) : null,
    sectionName: document.sectionName || "Unsorted",
    fileType: document.fileType,
    fileSize: Number(document.fileSize || 0),
    uploadedAt: document.createdAt || document.updatedAt || new Date(),
    viewUrl: `/api/dropbox/files/${id}/view`,
    downloadUrl: `/api/dropbox/files/${id}/download`
  };
}

/* ── Auth guard ─────────────────────────────────────────────────── */
router.use(requireAuthenticatedUser);

/* ── GET /api/dropbox/files ─────────────────────────────────────── */
router.get("/files", async (req, res) => {
  try {
    const documents = await UploadedDocument.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    return res.json({ status: "success", files: documents.map(publicDocument) });
  } catch (error) {
    console.error("Dropbox list error:", error);
    return res.status(500).json({ status: "error", message: "Failed to load uploaded files" });
  }
});

/* ── POST /api/dropbox/upload (global, auto-sorts) ──────────────── */
router.post("/upload", upload.array("files"), async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];

  if (files.length === 0) {
    return res.status(400).json({ status: "error", message: "Please choose at least one file" });
  }

  try {
    const documents = await Promise.all(files.map(async file => {
      const { sectionId, sectionName } = await detectSection(req.user.id, file.originalname);
      const { storagePath, storedName } = await uploadToSupabase(req.user.id, file);

      const document = await UploadedDocument.create({
        userId: req.user.id,
        sectionId: sectionId || null,
        sectionName,
        originalName: file.originalname,
        displayName: file.originalname,
        storedName,
        storagePath,
        fileType: detectFileType(file),
        mimeType: file.mimetype,
        fileSize: file.size
      });

      return publicDocument(document);
    }));

    return res.status(201).json({
      status: "success",
      message: `${documents.length} file${documents.length === 1 ? "" : "s"} uploaded`,
      files: documents
    });
  } catch (error) {
    console.error("Dropbox upload error:", error);
    return res.status(500).json({ status: "error", message: error.message || "Failed to upload files" });
  }
});

/* ── POST /api/sections/:sectionId/upload (direct section upload) ─ */
router.post("/section-upload/:sectionId", upload.array("files"), async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];

  if (files.length === 0) {
    return res.status(400).json({ status: "error", message: "Please choose at least one file" });
  }

  try {
    let sectionId = null;
    let sectionName = "Unsorted";

    const rawSectionId = req.params.sectionId;
    if (rawSectionId && rawSectionId !== "unsorted" && mongoose.Types.ObjectId.isValid(rawSectionId)) {
      const section = await Section.findOne({ _id: rawSectionId, userId: req.user.id }).lean();
      if (section) {
        sectionId = section._id;
        sectionName = section.name;
      }
    }

    const documents = await Promise.all(files.map(async file => {
      const { storagePath, storedName } = await uploadToSupabase(req.user.id, file);

      const document = await UploadedDocument.create({
        userId: req.user.id,
        sectionId: sectionId || null,
        sectionName,
        originalName: file.originalname,
        displayName: file.originalname,
        storedName,
        storagePath,
        fileType: detectFileType(file),
        mimeType: file.mimetype,
        fileSize: file.size
      });

      return publicDocument(document);
    }));

    return res.status(201).json({
      status: "success",
      message: `${documents.length} file${documents.length === 1 ? "" : "s"} uploaded to ${sectionName}`,
      files: documents
    });
  } catch (error) {
    console.error("Section upload error:", error);
    return res.status(500).json({ status: "error", message: error.message || "Failed to upload files" });
  }
});

/* ── PUT /api/dropbox/files/:id (move / rename) ─────────────────── */
router.put("/files/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    const document = await UploadedDocument.findOne({ _id: req.params.id, userId: req.user.id });
    if (!document) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    // Handle rename
    if (typeof req.body?.displayName === "string") {
      const displayName = req.body.displayName.trim();
      if (displayName.length > 255) {
        return res.status(400).json({ status: "error", message: "Display name is too long" });
      }
      document.displayName = displayName || document.originalName;
    }

    // Handle move to section
    if (Object.prototype.hasOwnProperty.call(req.body || {}, "sectionId")) {
      const rawSectionId = req.body.sectionId;

      if (!rawSectionId || rawSectionId === "null" || rawSectionId === "") {
        document.sectionId = null;
        document.sectionName = "Unsorted";
      } else if (mongoose.Types.ObjectId.isValid(rawSectionId)) {
        const section = await Section.findOne({ _id: rawSectionId, userId: req.user.id }).lean();
        if (!section) {
          return res.status(404).json({ status: "error", message: "Target section not found" });
        }
        document.sectionId = section._id;
        document.sectionName = section.name;
      } else {
        return res.status(400).json({ status: "error", message: "Invalid section ID" });
      }
    }

    await document.save();
    return res.json({ status: "success", file: publicDocument(document) });
  } catch (error) {
    console.error("Dropbox file update error:", error);
    return res.status(500).json({ status: "error", message: "Failed to update file" });
  }
});

/* ── DELETE /api/dropbox/files (delete all files for logged-in user) ─ */
router.delete("/files", async (req, res) => {
  try {
    const documents = await UploadedDocument.find({ userId: req.user.id }).select("+storagePath");

    for (const doc of documents) {
      if (doc.storagePath) {
        try {
          if (doc.storagePath.startsWith("uploads/")) {
            const absolutePath = path.resolve(process.cwd(), doc.storagePath);
            await fs.promises.unlink(absolutePath).catch(() => {});
          } else {
            await supabase.storage.from(BUCKET_NAME).remove([doc.storagePath]);
          }
        } catch (err) {
          // Gracefully ignore error
        }
      }
    }

    const result = await UploadedDocument.deleteMany({ userId: req.user.id });

    return res.json({
      status: "success",
      message: "All files deleted successfully",
      deletedCount: result.deletedCount || 0
    });
  } catch (error) {
    console.error("Dropbox delete all error:", error);
    return res.status(500).json({ status: "error", message: "Failed to delete files" });
  }
});

/* ── DELETE /api/dropbox/files/:id ─────────────────────────────── */
router.delete("/files/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    const document = await UploadedDocument.findOne({
      _id: req.params.id,
      userId: req.user.id
    }).select("+storagePath");

    if (!document) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    if (document.storagePath) {
      if (document.storagePath.startsWith("uploads/")) {
        const absolutePath = path.resolve(process.cwd(), document.storagePath);
        await fs.promises.unlink(absolutePath).catch(() => {});
      } else {
        await supabase.storage.from(BUCKET_NAME).remove([document.storagePath]);
      }
    }

    await document.deleteOne();

    return res.json({ status: "success", message: "File deleted" });
  } catch (error) {
    console.error("Dropbox delete error:", error);
    return res.status(500).json({ status: "error", message: "Failed to delete file" });
  }
});

/* ── GET /api/dropbox/files/:id/view ───────────────────────────── */
router.get("/files/:id/view", async (req, res) => {
  try {
    const document = await UploadedDocument.findOne({
      _id: req.params.id,
      userId: req.user.id
    }).select("+storagePath");

    if (!document) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    // Check legacy local disk path
    if (document.storagePath && document.storagePath.startsWith("uploads/")) {
      const absolutePath = path.resolve(process.cwd(), document.storagePath);
      try {
        await fs.promises.access(absolutePath);
        return res.sendFile(absolutePath);
      } catch (e) {
        return res.status(404).json({ status: "error", message: "File not found on server disk" });
      }
    }

    // Supabase cloud storage fetch
    const { data: publicUrlData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(document.storagePath);

    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(document.storagePath);

    if (error || !data) {
      if (publicUrlData?.publicUrl) {
        return res.redirect(publicUrlData.publicUrl);
      }
      return res.status(404).json({ status: "error", message: "File not found in storage" });
    }

    const arrayBuffer = await data.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const extension = path.extname(String(document.originalName || "")).toLowerCase();
    let contentType = document.mimeType || "application/octet-stream";

    if ([".c", ".cpp", ".h", ".hpp", ".java", ".py", ".js", ".html", ".css", ".txt", ".json", ".md"].includes(extension)) {
      contentType = "text/plain; charset=utf-8";
    }

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(document.originalName)}"`);
    return res.send(buffer);
  } catch (error) {
    console.error("Dropbox view error:", error);
    return res.status(500).json({ status: "error", message: "Failed to view file" });
  }
});

/* ── GET /api/dropbox/files/:id/download ───────────────────────── */
router.get("/files/:id/download", async (req, res) => {
  try {
    const document = await UploadedDocument.findOne({
      _id: req.params.id,
      userId: req.user.id
    }).select("+storagePath");

    if (!document) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    // Check legacy local disk path
    if (document.storagePath && document.storagePath.startsWith("uploads/")) {
      const absolutePath = path.resolve(process.cwd(), document.storagePath);
      try {
        await fs.promises.access(absolutePath);
        return res.download(absolutePath, document.displayName || document.originalName);
      } catch (e) {
        return res.status(404).json({ status: "error", message: "File not found on server disk" });
      }
    }

    // Supabase cloud storage fetch
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(document.storagePath);

    if (error || !data) {
      const { data: publicUrlData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(document.storagePath);
      if (publicUrlData?.publicUrl) {
        return res.redirect(publicUrlData.publicUrl);
      }
      return res.status(404).json({ status: "error", message: "File not found in storage" });
    }

    const arrayBuffer = await data.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    res.setHeader("Content-Type", document.mimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(document.displayName || document.originalName)}"`);
    return res.send(buffer);
  } catch (error) {
    console.error("Dropbox download error:", error);
    return res.status(500).json({ status: "error", message: "Failed to download file" });
  }
});

module.exports = router;
