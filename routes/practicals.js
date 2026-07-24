const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const Practical = require("../models/Practical");
const Subject = require("../models/Subject");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");
const { generatePracticalDocx } = require("../utils/docxExporter");

const router = express.Router();
const uploadDir = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: uploadDir,
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `output-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// Get practicals for a subject or all for dashboard
router.get("/", requireAuthenticatedUser, async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const { subjectId, status, search } = req.query;

    let query = { userId };
    if (subjectId) query.subjectId = subjectId;
    if (status && status !== "All") query.status = status;

    let practicals = [];
    if (mongoose.connection.readyState === 1) {
      let reqQuery = Practical.find(query).sort({ number: 1 });
      if (search) {
        reqQuery = reqQuery.find({
          $or: [
            { title: { $regex: search, $options: "i" } },
            { aim: { $regex: search, $options: "i" } }
          ]
        });
      }
      practicals = await reqQuery.lean();
    }

    return res.json({ status: "success", practicals });
  } catch (error) {
    console.error("Get practicals error:", error);
    return res.status(500).json({ status: "error", message: "Failed to fetch practicals" });
  }
});

// Create a practical
router.post("/", requireAuthenticatedUser, async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const { subjectId, number, title, aim, theory, algorithm, code, codeLanguage, conclusion, dueDate } = req.body;

    if (!subjectId || !number || !title) {
      return res.status(400).json({ status: "error", message: "Subject, practical number, and title are required" });
    }

    if (mongoose.connection.readyState === 1) {
      const practical = await Practical.create({
        userId,
        subjectId,
        number: Number(number),
        title: title.trim(),
        aim: aim || "",
        theory: theory || "",
        algorithm: algorithm || "",
        code: code || "",
        codeLanguage: codeLanguage || "cpp",
        conclusion: conclusion || "",
        dueDate: dueDate ? new Date(dueDate) : undefined,
        status: "Draft"
      });
      return res.status(201).json({ status: "success", practical });
    }

    const mockPractical = {
      _id: `prac-${Date.now()}`,
      subjectId,
      number: Number(number),
      title: title.trim(),
      aim: aim || "",
      theory: theory || "",
      algorithm: algorithm || "",
      code: code || "",
      codeLanguage: codeLanguage || "cpp",
      conclusion: conclusion || "",
      status: "Draft",
      performed: false,
      checked: false,
      signed: false,
      submitted: false,
      vivaNotes: [],
      outputImages: [],
      versions: [],
      updatedAt: new Date()
    };

    return res.status(201).json({ status: "success", practical: mockPractical });
  } catch (error) {
    console.error("Create practical error:", error);
    return res.status(500).json({ status: "error", message: "Failed to create practical" });
  }
});

// Get single practical
router.get("/:id", requireAuthenticatedUser, async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1 && String(id).length === 24) {
      const practical = await Practical.findById(id).lean();
      if (!practical) return res.status(404).json({ status: "error", message: "Practical not found" });
      return res.json({ status: "success", practical });
    }
    return res.status(404).json({ status: "error", message: "Practical not found in DB mode" });
  } catch (error) {
    return res.status(500).json({ status: "error", message: "Error fetching practical" });
  }
});

// Update practical
router.put("/:id", requireAuthenticatedUser, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;

    if (mongoose.connection.readyState === 1 && String(id).length === 24) {
      const practical = await Practical.findByIdAndUpdate(id, { $set: updates }, { new: true }).lean();
      return res.json({ status: "success", practical });
    }

    return res.json({ status: "success", practical: { _id: id, ...updates, updatedAt: new Date() } });
  } catch (error) {
    console.error("Update practical error:", error);
    return res.status(500).json({ status: "error", message: "Failed to update practical" });
  }
});

// Save snapshot version
router.post("/:id/version", requireAuthenticatedUser, async (req, res) => {
  try {
    const { id } = req.params;
    if (mongoose.connection.readyState === 1 && String(id).length === 24) {
      const practical = await Practical.findById(id);
      if (!practical) return res.status(404).json({ status: "error", message: "Practical not found" });

      const newVersionNum = (practical.versions?.length || 0) + 1;
      practical.versions.push({
        versionNumber: newVersionNum,
        snapshot: {
          title: practical.title,
          aim: practical.aim,
          theory: practical.theory,
          algorithm: practical.algorithm,
          code: practical.code,
          conclusion: practical.conclusion,
          vivaNotes: practical.vivaNotes
        },
        createdAt: new Date()
      });

      await practical.save();
      return res.json({ status: "success", versionNumber: newVersionNum });
    }
    return res.json({ status: "success", versionNumber: 1 });
  } catch (error) {
    return res.status(500).json({ status: "error", message: "Failed to create version" });
  }
});

// Export DOCX
router.get("/:id/export/docx", requireAuthenticatedUser, async (req, res) => {
  try {
    const { id } = req.params;
    let practical = req.query.practicalData ? JSON.parse(req.query.practicalData) : null;
    let subjectName = req.query.subjectName || "Computer Engineering Lab";

    if (!practical && mongoose.connection.readyState === 1 && String(id).length === 24) {
      practical = await Practical.findById(id).lean();
      if (practical?.subjectId) {
        const sub = await Subject.findById(practical.subjectId).lean();
        if (sub) subjectName = sub.name;
      }
    }

    if (!practical) {
      practical = {
        number: 7,
        title: "Linked List Implementation & Operations",
        aim: "To implement Singly Linked List in C++ supporting insertion, deletion, and traversal operations.",
        theory: "A linked list is a linear data structure where elements are not stored at contiguous memory locations.",
        algorithm: "1. Define Node structure.\n2. Implement insertAtHead and insertAtTail.\n3. Implement display function.",
        code: "#include <iostream>\nusing namespace std;\nstruct Node {\n    int data;\n    Node* next;\n};\nint main() {\n    cout << \"Linked List Executed Successfully\" << endl;\n    return 0;\n}",
        codeLanguage: "cpp",
        conclusion: "Successfully implemented Singly Linked List in C++.",
        performed: true,
        checked: true,
        signed: true,
        submitted: false,
        vivaNotes: [
          { question: "What is time complexity of insertion at head in Singly Linked List?", answer: "O(1) constant time complexity.", important: true }
        ]
      };
    }

    const studentInfo = {
      name: req.user?.name || "Student User",
      rollNumber: req.user?.rollNumber || "21CE045",
      batch: req.user?.batch || "B1"
    };

    const docxBuffer = await generatePracticalDocx(practical, subjectName, req.user?.collegeName, studentInfo);

    const filename = `Practical_${practical.number}_${(practical.title || "Document").replace(/[^a-z0-9]/gi, "_")}.docx`;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(docxBuffer);
  } catch (error) {
    console.error("Export DOCX error:", error);
    return res.status(500).json({ status: "error", message: "Failed to generate DOCX document" });
  }
});

module.exports = router;
