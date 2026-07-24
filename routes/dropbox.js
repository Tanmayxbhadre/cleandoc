const fs = require("fs");
const path = require("path");
const express = require("express");
const multer = require("multer");
const UploadedDocument = require("../models/UploadedDocument");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");

const router = express.Router();
const uploadDirectory = path.join(process.cwd(), "uploads", "dropbox");
const uploadRoot = path.join(process.cwd(), "uploads");

fs.mkdirSync(uploadDirectory, { recursive: true });

const subjects = [
  {
    key: "data-structures",
    name: "Data Structures",
    code: "CS201",
    regex: /\b(cs201|ds|data\s*structures?)\b/i
  },
  {
    key: "operating-systems",
    name: "Operating Systems",
    code: "CS202",
    regex: /\b(cs202|os|operating\s*systems?)\b/i
  },
  {
    key: "python-programming",
    name: "Python Programming",
    code: "CS203",
    regex: /\b(cs203|python|py)\b/i
  },
  {
    key: "software-engineering",
    name: "Software Engineering",
    code: "CS204",
    regex: /\b(cs204|se|software\s*engineering)\b/i
  },
  {
    key: "environmental-studies",
    name: "Environmental Studies",
    code: "EVS101",
    regex: /\b(evs101|evs|environmental(\s*studies)?)\b/i
  }
];

const allowedExtensions = new Set([
  ".doc",
  ".docx",
  ".pdf",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".c",
  ".cpp",
  ".h",
  ".hpp",
  ".java",
  ".py",
  ".js",
  ".html",
  ".css",
  ".txt",
  ".zip"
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
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function detectSubject(fileName) {
  const normalized = normalizeText(fileName);

  for (const subject of subjects) {
    if (subject.regex.test(normalized)) {
      return {
        key: subject.key,
        name: subject.name,
        code: subject.code,
        confidence: 0.8
      };
    }
  }

  return {
    key: "unsorted",
    name: "Unsorted",
    code: "",
    confidence: 0
  };
}

function detectPracticalNumber(fileName) {
  const normalized = normalizeText(fileName);
  const practicalPatterns = [
    /\b(?:practical|prac|experiment|exp)\s*(?:no\.?\s*)?(\d{1,2})\b/i,
    /\bp\s*0?(\d{1,2})\b/i
  ];

  for (const pattern of practicalPatterns) {
    const match = normalized.match(pattern);
    if (match) {
      return Number(match[1]);
    }
  }

  return null;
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

function routeFile(file) {
  const subject = detectSubject(file.originalname);
  const practicalNumber = detectPracticalNumber(file.originalname);
  const practicalConfidence = practicalNumber ? 0.3 : 0;
  const confidence = Math.min(subject.confidence + practicalConfidence, 1);

  return {
    subject,
    practicalNumber,
    fileType: detectFileType(file),
    confidence
  };
}

function publicDocument(document) {
  const id = String(document._id);

  return {
    id,
    originalName: document.originalName,
    subjectKey: document.subjectKey,
    subjectName: document.subjectName,
    subjectCode: document.subjectCode,
    practicalNumber: document.practicalNumber,
    fileType: document.fileType,
    fileSize: Number(document.fileSize || 0),
    confidence: Number(document.confidence || 0),
    uploadedAt: document.createdAt || document.updatedAt || new Date(),
    viewUrl: `/api/dropbox/files/${id}/view`,
    downloadUrl: `/api/dropbox/files/${id}/download`
  };
}

function resolveStoredFilePath(storagePath) {
  const absolutePath = path.resolve(process.cwd(), storagePath || "");
  const allowedPrefix = `${uploadRoot}${path.sep}`;

  if (absolutePath !== uploadRoot && !absolutePath.startsWith(allowedPrefix)) {
    throw new Error("Invalid file path");
  }

  return absolutePath;
}

const storage = multer.diskStorage({
  destination(req, file, callback) {
    callback(null, uploadDirectory);
  },
  filename(req, file, callback) {
    const extension = path.extname(String(file.originalname || "")).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    callback(null, `${sanitizeBaseName(file.originalname)}-${uniqueSuffix}${extension}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 25 * 1024 * 1024,
    files: 30
  },
  fileFilter(req, file, callback) {
    const extension = path.extname(String(file.originalname || "")).toLowerCase();

    if (allowedExtensions.has(extension)) {
      return callback(null, true);
    }

    return callback(new Error("Only documents, PDFs, images, code files, text files, and ZIP files are supported."));
  }
});

// Protect all dropbox endpoints with requireAuthenticatedUser
router.use(requireAuthenticatedUser);

router.get("/subjects", (req, res) => {
  return res.json({
    status: "success",
    subjects: [
      ...subjects.map(subject => ({
        key: subject.key,
        name: subject.name,
        code: subject.code
      })),
      {
        key: "unsorted",
        name: "Unsorted",
        code: ""
      }
    ]
  });
});

router.get("/files", async (req, res) => {
  try {
    const documents = await UploadedDocument.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      status: "success",
      files: documents.map(publicDocument)
    });
  } catch (error) {
    console.error("Dropbox list error:", error);
    return res.status(500).json({
      status: "error",
      message: "Failed to load uploaded files"
    });
  }
});

router.post("/upload", upload.array("files"), async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];

  if (files.length === 0) {
    return res.status(400).json({
      status: "error",
      message: "Please choose at least one file"
    });
  }

  try {
    const documents = await Promise.all(files.map(async file => {
      const routed = routeFile(file);
      const storagePath = path.posix.join("uploads", "dropbox", file.filename);

      const document = await UploadedDocument.create({
        userId: req.user.id,
        originalName: file.originalname,
        storedName: file.filename,
        storagePath,
        subjectKey: routed.subject.key,
        subjectName: routed.subject.name,
        subjectCode: routed.subject.code,
        practicalNumber: routed.practicalNumber,
        fileType: routed.fileType,
        mimeType: file.mimetype,
        fileSize: file.size,
        confidence: routed.confidence
      });

      return publicDocument(document);
    }));

    return res.status(201).json({
      status: "success",
      message: `${documents.length} file${documents.length === 1 ? "" : "s"} uploaded`,
      files: documents
    });
  } catch (error) {
    await Promise.all(files.map(file => fs.promises.unlink(file.path).catch(() => {})));
    console.error("Dropbox upload error:", error);

    return res.status(500).json({
      status: "error",
      message: "Failed to upload files"
    });
  }
});

router.get("/files/:id/view", async (req, res) => {
  try {
    const document = await UploadedDocument.findOne({
      _id: req.params.id,
      userId: req.user.id
    }).select("+storagePath");

    if (!document) {
      return res.status(404).json({
        status: "error",
        message: "File not found"
      });
    }

    const absolutePath = resolveStoredFilePath(document.storagePath);
    await fs.promises.access(absolutePath);

    const extension = path.extname(String(document.originalName || "")).toLowerCase();
    let contentType = document.mimeType || "application/octet-stream";

    if ([".c", ".cpp", ".h", ".hpp", ".java", ".py", ".js", ".html", ".css", ".txt", ".json", ".md"].includes(extension)) {
      contentType = "text/plain; charset=utf-8";
    }

    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(document.originalName)}"`);
    return res.sendFile(absolutePath);
  } catch (error) {
    console.error("Dropbox view error:", error);
    return res.status(error.code === "ENOENT" ? 404 : 500).json({
      status: "error",
      message: error.code === "ENOENT" ? "File not found" : "Failed to view file"
    });
  }
});

router.get("/files/:id/download", async (req, res) => {
  try {
    const document = await UploadedDocument.findOne({
      _id: req.params.id,
      userId: req.user.id
    }).select("+storagePath");

    if (!document) {
      return res.status(404).json({
        status: "error",
        message: "File not found"
      });
    }

    const absolutePath = resolveStoredFilePath(document.storagePath);
    await fs.promises.access(absolutePath);

    return res.download(absolutePath, document.originalName);
  } catch (error) {
    console.error("Dropbox download error:", error);

    return res.status(error.code === "ENOENT" ? 404 : 500).json({
      status: "error",
      message: error.code === "ENOENT" ? "File not found" : "Failed to download file"
    });
  }
});

module.exports = router;
