const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Note = require("../models/Note");

const uploadRoot = path.join(process.cwd(), "uploads");

function sanitizeNote(note) {
  const noteId = String(note._id);

  return {
    id: noteId,
    _id: noteId,
    userId: String(note.userId),
    title: note.title,
    content: note.content || "",
    fileUrl: note.fileUrl || "",
    fileName: note.fileName || "",
    fileType: note.fileType || "",
    fileSize: Number(note.fileSize || 0),
    isFavorite: Boolean(note.isFavorite),
    createdAt: note.createdAt || note.updatedAt || new Date()
  };
}

function inferFileType(file) {
  const extension = path.extname(String(file?.originalname || "")).toLowerCase();
  const mimeType = String(file?.mimetype || "").toLowerCase();

  if (extension === ".pdf" || mimeType === "application/pdf") {
    return "pdf";
  }

  if (
    extension === ".doc" ||
    extension === ".docx" ||
    mimeType === "application/msword" ||
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    return "doc";
  }

  if (mimeType.startsWith("image/")) {
    return "image";
  }

  throw new Error("Only PDF, DOC, DOCX, JPG, PNG, GIF, and WEBP files are supported.");
}

function getMimeTypeFromNote(note) {
  const extension = path.extname(String(note.fileName || "")).toLowerCase();

  if (note.fileType === "pdf" || extension === ".pdf") {
    return "application/pdf";
  }

  if (extension === ".doc") {
    return "application/msword";
  }

  if (extension === ".docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }

  if (note.fileType === "image" || extension === ".png") {
    return "image/png";
  }

  if (extension === ".jpg" || extension === ".jpeg") {
    return "image/jpeg";
  }

  if (extension === ".gif") {
    return "image/gif";
  }

  if (extension === ".webp") {
    return "image/webp";
  }

  return "application/octet-stream";
}

function resolveStoredFilePath(storagePath) {
  const absolutePath = path.resolve(process.cwd(), storagePath || "");
  const allowedPrefix = `${uploadRoot}${path.sep}`;

  if (absolutePath !== uploadRoot && !absolutePath.startsWith(allowedPrefix)) {
    throw new Error("Invalid file path");
  }

  return absolutePath;
}

async function removeStoredFile(storagePath) {
  if (!storagePath) {
    return;
  }

  try {
    await fs.promises.unlink(resolveStoredFilePath(storagePath));
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Failed to remove stored file:", error);
    }
  }
}

async function getNotes(req, res) {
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
}

async function createNote(req, res) {
  try {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const content = typeof req.body?.content === "string" ? req.body.content.trim() : "";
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
      userId: req.authUser.id,
      fileUrl: "",
      fileName: "",
      fileType: "",
      fileSize: 0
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
}

async function uploadNote(req, res) {
  if (!req.file) {
    return res.status(400).json({
      status: "error",
      message: "Please choose a file to upload"
    });
  }

  const customTitle = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  const baseFileName = req.file.originalname.replace(/\.[^/.]+$/, "").trim();
  const noteId = new mongoose.Types.ObjectId();
  const storagePath = path.join("uploads", req.file.filename);

  try {
    const fileType = inferFileType(req.file);
    const note = await Note.create({
      _id: noteId,
      title: customTitle || baseFileName || req.file.originalname,
      content: "",
      fileUrl: `/api/notes/${noteId}/view`,
      fileName: req.file.originalname,
      fileType,
      fileSize: req.file.size,
      isFavorite: Boolean(req.body?.isFavorite),
      storagePath,
      userId: req.authUser.id
    });

    return res.status(201).json({
      status: "success",
      message: "File uploaded successfully",
      note: sanitizeNote(note)
    });
  } catch (error) {
    await removeStoredFile(storagePath);
    console.error("Upload note route error:", error);
    return res.status(error.message === "Only PDF, DOC, DOCX, JPG, PNG, GIF, and WEBP files are supported." ? 400 : 500).json({
      status: "error",
      message: error.message || "Failed to upload file"
    });
  }
}

async function deleteNote(req, res) {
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
    })
      .select("+storagePath")
      .lean();

    if (!deletedNote) {
      return res.status(404).json({
        status: "error",
        message: "Note not found"
      });
    }

    await removeStoredFile(deletedNote.storagePath);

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
}

async function toggleFavorite(req, res) {
  try {
    const noteId = typeof req.params?.id === "string" ? req.params.id.trim() : "";

    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid note id"
      });
    }

    const note = await Note.findOne({
      _id: noteId,
      userId: req.authUser.id
    });

    if (!note) {
      return res.status(404).json({
        status: "error",
        message: "Note not found"
      });
    }

    note.isFavorite = !note.isFavorite;
    await note.save();

    return res.status(200).json({
      status: "success",
      message: note.isFavorite ? "Note added to favorites" : "Note removed from favorites",
      note: sanitizeNote(note)
    });
  } catch (error) {
    console.error("Toggle favorite route error:", error);
    return res.status(500).json({
      status: "error",
      message: "Failed to update favorite status"
    });
  }
}

async function streamNoteFile(req, res) {
  try {
    const noteId = typeof req.params?.id === "string" ? req.params.id.trim() : "";

    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid note id"
      });
    }

    const note = await Note.findOne({
      _id: noteId,
      userId: req.authUser.id
    }).select("+storagePath");

    if (!note || !note.storagePath) {
      return res.status(404).json({
        status: "error",
        message: "File not found"
      });
    }

    const absolutePath = resolveStoredFilePath(note.storagePath);
    await fs.promises.access(absolutePath);

    res.setHeader("Content-Type", getMimeTypeFromNote(note));
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(note.fileName)}"`);
    res.setHeader("Cache-Control", "no-store");

    return res.sendFile(absolutePath);
  } catch (error) {
    console.error("Stream note file route error:", error);
    return res.status(error.code === "ENOENT" ? 404 : 500).json({
      status: "error",
      message: error.code === "ENOENT" ? "File not found" : "Failed to load file preview"
    });
  }
}

async function downloadNoteFile(req, res) {
  try {
    const noteId = typeof req.params?.id === "string" ? req.params.id.trim() : "";

    if (!mongoose.Types.ObjectId.isValid(noteId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid note id"
      });
    }

    const note = await Note.findOne({
      _id: noteId,
      userId: req.authUser.id
    }).select("+storagePath");

    if (!note || !note.storagePath) {
      return res.status(404).json({
        status: "error",
        message: "File not found"
      });
    }

    const absolutePath = resolveStoredFilePath(note.storagePath);
    await fs.promises.access(absolutePath);

    return res.download(absolutePath, note.fileName);
  } catch (error) {
    console.error("Download note route error:", error);
    return res.status(error.code === "ENOENT" ? 404 : 500).json({
      status: "error",
      message: error.code === "ENOENT" ? "File not found" : "Failed to download file"
    });
  }
}

module.exports = {
  createNote,
  deleteNote,
  downloadNoteFile,
  getNotes,
  streamNoteFile,
  toggleFavorite,
  uploadNote
};
