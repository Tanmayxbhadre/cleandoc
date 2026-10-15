const path = require("path");
const fs = require("fs");
const express = require("express");
const multer = require("multer");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");
const { supabase, BUCKET_NAME } = require("../utils/supabase");
const { validateUploadQuota, getUserSubscription } = require("../utils/subscription");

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

const ACADEMIC_STOP_WORDS = new Set([
  "practical", "practicals", "prac", "assignment", "assignments", "asgn",
  "notes", "note", "lab", "experiment", "exp", "file", "files", "report",
  "reports", "doc", "docx", "pdf", "code", "submission", "manual"
]);

/* ── Dynamic auto-sort: match filename against user's sections ─── */
async function detectSection(userId, fileName, preFetchedSections = null) {
  let sections = preFetchedSections;
  if (!sections) {
    const { data } = await supabase
      .from("sections")
      .select("*")
      .eq("user_id", userId);
    sections = data || [];
  }

  const normalized = normalizeText(fileName);
  let bestMatch = null;
  let bestScore = 0;

  for (const section of sections || []) {
    let score = 0;

    const normName = normalizeText(section.name);
    const rawTokens = normName.split(" ").filter(t => t.length > 0);
    const meaningfulTokens = rawTokens.filter(t => !ACADEMIC_STOP_WORDS.has(t) && t.length >= 2);
    const nameTokens = meaningfulTokens.length > 0 ? meaningfulTokens : rawTokens;

    for (const token of nameTokens) {
      const pattern = new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (pattern.test(normalized)) {
        score = Math.max(score, token.length);
      }
    }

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
    return { sectionId: bestMatch.id, sectionName: bestMatch.name };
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
  const id = String(document.id);
  return {
    id,
    originalName: document.original_name || document.originalName,
    displayName: document.display_name || document.displayName || document.original_name,
    sectionId: document.section_id ? String(document.section_id) : null,
    sectionName: document.section_name || "Unsorted",
    fileType: document.file_type || "other",
    fileSize: Number(document.file_size || 0),
    uploadedAt: document.created_at || new Date(),
    viewUrl: `/api/dropbox/files/${id}/view`,
    downloadUrl: `/api/dropbox/files/${id}/download`
  };
}

/* ── Auth guard ─────────────────────────────────────────────────── */
router.use(requireAuthenticatedUser);

/* ── GET /api/dropbox/files ─────────────────────────────────────── */
router.get("/files", async (req, res) => {
  try {
    const rawLimit = req.query.limit ? parseInt(req.query.limit, 10) : null;
    const rawOffset = req.query.offset ? parseInt(req.query.offset, 10) : 0;
    const sectionId = req.query.section_id !== undefined ? String(req.query.section_id).trim() : null;

    let query = supabase
      .from("uploaded_documents")
      .select("*", { count: "exact" })
      .eq("user_id", req.user.id);

    if (sectionId !== null) {
      if (sectionId === "unsorted" || sectionId === "null" || sectionId === "") {
        query = query.is("section_id", null);
      } else {
        query = query.eq("section_id", sectionId);
      }
    }

    query = query.order("created_at", { ascending: false });

    if (rawLimit && rawLimit > 0) {
      const start = Math.max(0, rawOffset);
      const end = start + rawLimit - 1;
      query = query.range(start, end);
    }

    const { data: documents, error, count } = await query;

    if (error) throw error;

    const formattedFiles = (documents || []).map(publicDocument);

    if (rawLimit && rawLimit > 0) {
      const total = typeof count === "number" ? count : formattedFiles.length;
      return res.json({
        status: "success",
        files: formattedFiles,
        pagination: {
          total,
          limit: rawLimit,
          offset: rawOffset,
          hasMore: rawOffset + formattedFiles.length < total
        }
      });
    }

    return res.json({ status: "success", files: formattedFiles, total: formattedFiles.length });
  } catch (error) {
    console.error("Dropbox list error:", error);
    return res.status(500).json({ status: "error", message: "Failed to load uploaded files" });
  }
});

/* ── GET /api/dropbox/storage-usage ────────────────────────────── */
router.get("/storage-usage", async (req, res) => {
  try {
    const subscription = await getUserSubscription(req.user.id);
    return res.json({
      status: "success",
      usage: subscription
    });
  } catch (error) {
    console.error("Storage usage error:", error);
    return res.status(500).json({ status: "error", message: "Failed to calculate storage usage" });
  }
});

/* ── POST /api/dropbox/upload (global, auto-sorts) ──────────────── */
router.post("/upload", upload.array("files"), async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];

  if (files.length === 0) {
    return res.status(400).json({ status: "error", message: "Please choose at least one file" });
  }

  try {
    // 1. Calculate incoming file sizes and check quota
    const incomingBytes = files.reduce((acc, file) => acc + (file.size || 0), 0);
    const quotaCheck = await validateUploadQuota(req.user.id, incomingBytes, files.length);

    if (!quotaCheck.allowed) {
      return res.status(403).json({
        status: "error",
        code: quotaCheck.code,
        message: quotaCheck.reason,
        usage: quotaCheck.usage
      });
    }

    const { data: userSections } = await supabase
      .from("sections")
      .select("*")
      .eq("user_id", req.user.id);

    const documents = [];
    const errors = [];

    for (const file of files) {
      try {
        const { sectionId, sectionName } = await detectSection(req.user.id, file.originalname, userSections);
        const { storagePath, storedName } = await uploadToSupabase(req.user.id, file);

        const { data: doc, error: insertError } = await supabase
          .from("uploaded_documents")
          .insert({
            user_id: req.user.id,
            section_id: sectionId || null,
            section_name: sectionName,
            original_name: file.originalname,
            display_name: file.originalname,
            stored_name: storedName,
            storage_path: storagePath,
            file_type: detectFileType(file),
            mime_type: file.mimetype,
            file_size: file.size
          })
          .select()
          .single();

        if (insertError) throw insertError;

        documents.push(publicDocument(doc));
      } catch (fileErr) {
        console.error(`Upload error for ${file.originalname}:`, fileErr);
        errors.push(`${file.originalname}: ${fileErr.message || "Upload failed"}`);
      }
    }

    if (documents.length === 0 && errors.length > 0) {
      return res.status(500).json({ status: "error", message: errors.join("; ") });
    }

    return res.status(201).json({
      status: "success",
      message: `${documents.length} file${documents.length === 1 ? "" : "s"} uploaded`,
      files: documents,
      errors: errors.length > 0 ? errors : undefined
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
    // 1. Calculate incoming file sizes and check quota
    const incomingBytes = files.reduce((acc, file) => acc + (file.size || 0), 0);
    const quotaCheck = await validateUploadQuota(req.user.id, incomingBytes, files.length);

    if (!quotaCheck.allowed) {
      return res.status(403).json({
        status: "error",
        code: quotaCheck.code,
        message: quotaCheck.reason,
        usage: quotaCheck.usage
      });
    }

    let sectionId = null;
    let sectionName = "Unsorted";

    const rawSectionId = req.params.sectionId;
    if (rawSectionId && rawSectionId !== "unsorted") {
      const { data: section } = await supabase
        .from("sections")
        .select("*")
        .eq("id", rawSectionId)
        .eq("user_id", req.user.id)
        .maybeSingle();

      if (section) {
        sectionId = section.id;
        sectionName = section.name;
      }
    }

    const documents = [];
    const errors = [];

    for (const file of files) {
      try {
        const { storagePath, storedName } = await uploadToSupabase(req.user.id, file);

        const { data: doc, error: insertError } = await supabase
          .from("uploaded_documents")
          .insert({
            user_id: req.user.id,
            section_id: sectionId || null,
            section_name: sectionName,
            original_name: file.originalname,
            display_name: file.originalname,
            stored_name: storedName,
            storage_path: storagePath,
            file_type: detectFileType(file),
            mime_type: file.mimetype,
            file_size: file.size
          })
          .select()
          .single();

        if (insertError) throw insertError;

        documents.push(publicDocument(doc));
      } catch (fileErr) {
        console.error(`Section upload error for ${file.originalname}:`, fileErr);
        errors.push(`${file.originalname}: ${fileErr.message || "Upload failed"}`);
      }
    }

    if (documents.length === 0 && errors.length > 0) {
      return res.status(500).json({ status: "error", message: errors.join("; ") });
    }

    return res.status(201).json({
      status: "success",
      message: `${documents.length} file${documents.length === 1 ? "" : "s"} uploaded to ${sectionName}`,
      files: documents,
      errors: errors.length > 0 ? errors : undefined
    });
  } catch (error) {
    console.error("Section upload error:", error);
    return res.status(500).json({ status: "error", message: error.message || "Failed to upload files" });
  }
});

/* ── PUT /api/dropbox/files/:id (move / rename) ─────────────────── */
router.put("/files/:id", async (req, res) => {
  try {
    const { data: document, error: fetchErr } = await supabase
      .from("uploaded_documents")
      .select("*")
      .eq("id", req.params.id)
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (fetchErr || !document) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    let displayName = document.display_name;
    let sectionId = document.section_id;
    let sectionName = document.section_name;

    // Handle rename
    if (typeof req.body?.displayName === "string") {
      let trimmed = req.body.displayName.trim();
      if (trimmed.length > 255) {
        return res.status(400).json({ status: "error", message: "Display name is too long" });
      }
      if (trimmed) {
        const originalExt = path.extname(String(document.original_name || "")).toLowerCase();
        if (originalExt && !trimmed.toLowerCase().endsWith(originalExt)) {
          trimmed = `${trimmed}${originalExt}`;
        }
        displayName = trimmed;
      } else {
        displayName = document.original_name;
      }
    }

    // Handle move to section
    if (Object.prototype.hasOwnProperty.call(req.body || {}, "sectionId")) {
      const rawSectionId = req.body.sectionId;

      if (!rawSectionId || rawSectionId === "null" || rawSectionId === "") {
        sectionId = null;
        sectionName = "Unsorted";
      } else {
        const { data: sec } = await supabase
          .from("sections")
          .select("*")
          .eq("id", rawSectionId)
          .eq("user_id", req.user.id)
          .maybeSingle();

        if (!sec) {
          return res.status(404).json({ status: "error", message: "Target section not found" });
        }
        sectionId = sec.id;
        sectionName = sec.name;
      }
    }

    const { data: updatedDoc, error: updateErr } = await supabase
      .from("uploaded_documents")
      .update({
        display_name: displayName,
        section_id: sectionId,
        section_name: sectionName,
        updated_at: new Date().toISOString()
      })
      .eq("id", document.id)
      .select()
      .single();

    if (updateErr) throw updateErr;

    return res.json({ status: "success", file: publicDocument(updatedDoc) });
  } catch (error) {
    console.error("Dropbox file update error:", error);
    return res.status(500).json({ status: "error", message: "Failed to update file" });
  }
});

/* ── DELETE /api/dropbox/files (delete all files for logged-in user) ─ */
router.delete("/files", async (req, res) => {
  try {
    const { data: documents } = await supabase
      .from("uploaded_documents")
      .select("storage_path")
      .eq("user_id", req.user.id);

    for (const doc of documents || []) {
      if (doc.storage_path) {
        try {
          if (doc.storage_path.startsWith("uploads/")) {
            const absolutePath = path.resolve(process.cwd(), doc.storage_path);
            await fs.promises.unlink(absolutePath).catch(() => {});
          } else {
            await supabase.storage.from(BUCKET_NAME).remove([doc.storage_path]);
          }
        } catch (err) {
          // Gracefully ignore error
        }
      }
    }

    const { error: deleteErr } = await supabase
      .from("uploaded_documents")
      .delete()
      .eq("user_id", req.user.id);

    if (deleteErr) throw deleteErr;

    return res.json({
      status: "success",
      message: "All files deleted successfully",
      deletedCount: (documents || []).length
    });
  } catch (error) {
    console.error("Dropbox delete all error:", error);
    return res.status(500).json({ status: "error", message: "Failed to delete files" });
  }
});

/* ── DELETE /api/dropbox/files/:id ─────────────────────────────── */
router.delete("/files/:id", async (req, res) => {
  try {
    const { data: document, error: fetchErr } = await supabase
      .from("uploaded_documents")
      .select("*")
      .eq("id", req.params.id)
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (fetchErr || !document) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    if (document.storage_path) {
      if (document.storage_path.startsWith("uploads/")) {
        const absolutePath = path.resolve(process.cwd(), document.storage_path);
        await fs.promises.unlink(absolutePath).catch(() => {});
      } else {
        await supabase.storage.from(BUCKET_NAME).remove([document.storage_path]);
      }
    }

    const { error: deleteErr } = await supabase
      .from("uploaded_documents")
      .delete()
      .eq("id", document.id);

    if (deleteErr) throw deleteErr;

    return res.json({ status: "success", message: "File deleted" });
  } catch (error) {
    console.error("Dropbox delete error:", error);
    return res.status(500).json({ status: "error", message: "Failed to delete file" });
  }
});

/* ── GET /api/dropbox/files/:id (file metadata) ────────────────── */
router.get("/files/:id", async (req, res) => {
  try {
    const { data: document, error: fetchErr } = await supabase
      .from("uploaded_documents")
      .select("*")
      .eq("id", req.params.id)
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (fetchErr || !document) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    return res.json({ status: "success", file: publicDocument(document) });
  } catch (error) {
    console.error("Dropbox file info error:", error);
    return res.status(500).json({ status: "error", message: "Failed to fetch file details" });
  }
});

/* ── GET /api/dropbox/files/:id/view ───────────────────────────── */
router.get("/files/:id/view", async (req, res) => {
  try {
    const { data: document, error: fetchErr } = await supabase
      .from("uploaded_documents")
      .select("*")
      .eq("id", req.params.id)
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (fetchErr || !document) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    // Check legacy local disk path
    if (document.storage_path && document.storage_path.startsWith("uploads/")) {
      const absolutePath = path.resolve(process.cwd(), document.storage_path);
      try {
        await fs.promises.access(absolutePath);
        return res.sendFile(absolutePath);
      } catch (e) {
        return res.status(404).json({ status: "error", message: "File not found on server disk" });
      }
    }

    // Fast direct URL redirect via Supabase Storage
    const { data: signedData } = await supabase.storage.from(BUCKET_NAME).createSignedUrl(document.storage_path, 3600);
    if (signedData?.signedUrl) {
      return res.redirect(302, signedData.signedUrl);
    }

    const { data: publicUrlData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(document.storage_path);
    if (publicUrlData?.publicUrl) {
      return res.redirect(302, publicUrlData.publicUrl);
    }

    // Fallback: server download stream
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(document.storage_path);
    if (error || !data) {
      return res.status(404).json({ status: "error", message: "File not found in storage" });
    }

    const arrayBuffer = await data.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const extension = path.extname(String(document.original_name || "")).toLowerCase();
    let contentType = document.mime_type || "application/octet-stream";
    if ([".c", ".cpp", ".h", ".hpp", ".java", ".py", ".js", ".html", ".css", ".txt", ".json", ".md"].includes(extension)) {
      contentType = "text/plain; charset=utf-8";
    }

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(document.original_name)}"`);
    return res.send(buffer);
  } catch (error) {
    console.error("Dropbox view error:", error);
    return res.status(500).json({ status: "error", message: "Failed to view file" });
  }
});

/* ── GET /api/dropbox/files/:id/download ───────────────────────── */
router.get("/files/:id/download", async (req, res) => {
  try {
    const { data: document, error: fetchErr } = await supabase
      .from("uploaded_documents")
      .select("*")
      .eq("id", req.params.id)
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (fetchErr || !document) {
      return res.status(404).json({ status: "error", message: "File not found" });
    }

    // Check legacy local disk path
    if (document.storage_path && document.storage_path.startsWith("uploads/")) {
      const absolutePath = path.resolve(process.cwd(), document.storage_path);
      try {
        await fs.promises.access(absolutePath);
        return res.download(absolutePath, document.display_name || document.original_name);
      } catch (e) {
        return res.status(404).json({ status: "error", message: "File not found on server disk" });
      }
    }

    // Fast direct signed URL download redirect via Supabase Storage
    const downloadName = document.display_name || document.original_name;
    const { data: signedData } = await supabase.storage.from(BUCKET_NAME).createSignedUrl(document.storage_path, 3600, {
      download: downloadName
    });

    if (signedData?.signedUrl) {
      return res.redirect(302, signedData.signedUrl);
    }

    const { data: publicUrlData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(document.storage_path);
    if (publicUrlData?.publicUrl) {
      return res.redirect(302, publicUrlData.publicUrl);
    }

    // Fallback: server download stream
    const { data, error } = await supabase.storage.from(BUCKET_NAME).download(document.storage_path);
    if (error || !data) {
      return res.status(404).json({ status: "error", message: "File not found in storage" });
    }

    const arrayBuffer = await data.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    res.setHeader("Content-Type", document.mime_type || "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(downloadName)}"`);
    return res.send(buffer);
  } catch (error) {
    console.error("Dropbox download error:", error);
    return res.status(500).json({ status: "error", message: "Failed to download file" });
  }
});

module.exports = router;
