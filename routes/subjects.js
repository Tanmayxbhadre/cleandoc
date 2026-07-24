const express = require("express");
const mongoose = require("mongoose");
const Subject = require("../models/Subject");
const Practical = require("../models/Practical");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");

const router = express.Router();

// Get all subjects for current user
router.get("/", requireAuthenticatedUser, async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    let subjects = [];

    if (mongoose.connection.readyState === 1) {
      subjects = await Subject.find({ userId }).sort({ createdAt: 1 }).lean();
    }

    // Default mock subjects if database empty or fallback
    if (!subjects || subjects.length === 0) {
      subjects = [
        { _id: "sub-1", name: "Data Structures", code: "CS201", totalPracticals: 10, colorCode: "#3b82f6" },
        { _id: "sub-2", name: "Operating Systems", code: "CS202", totalPracticals: 8, colorCode: "#10b981" },
        { _id: "sub-3", name: "Python Programming", code: "CS203", totalPracticals: 12, colorCode: "#f59e0b" },
        { _id: "sub-4", name: "Software Engineering", code: "CS204", totalPracticals: 8, colorCode: "#8b5cf6" },
        { _id: "sub-5", name: "Environmental Studies", code: "EVS101", totalPracticals: 5, colorCode: "#ec4899" }
      ];
    }

    // Calculate progress for each subject
    const subjectList = await Promise.all(
      subjects.map(async sub => {
        let count = 0;
        let submittedCount = 0;
        if (mongoose.connection.readyState === 1 && String(sub._id).length === 24) {
          count = await Practical.countDocuments({ subjectId: sub._id });
          submittedCount = await Practical.countDocuments({ subjectId: sub._id, submitted: true });
        }
        const total = sub.totalPracticals || 10;
        const progress = count > 0 ? Math.round((submittedCount / total) * 100) : (sub.progress || 0);

        return {
          ...sub,
          id: String(sub._id),
          progress: Math.min(100, progress)
        };
      })
    );

    return res.json({ status: "success", subjects: subjectList });
  } catch (error) {
    console.error("Get subjects error:", error);
    return res.status(500).json({ status: "error", message: "Failed to fetch subjects" });
  }
});

// Create new subject
router.post("/", requireAuthenticatedUser, async (req, res) => {
  try {
    const userId = req.user.id || req.user._id;
    const { name, code, totalPracticals, colorCode } = req.body;

    if (!name || !code) {
      return res.status(400).json({ status: "error", message: "Subject name and code are required" });
    }

    if (mongoose.connection.readyState === 1) {
      const subject = await Subject.create({
        userId,
        name: name.trim(),
        code: code.trim().toUpperCase(),
        totalPracticals: Number(totalPracticals) || 10,
        colorCode: colorCode || "#4f46e5"
      });
      return res.status(201).json({ status: "success", subject });
    }

    const mockSubject = {
      _id: `sub-${Date.now()}`,
      name: name.trim(),
      code: code.trim().toUpperCase(),
      totalPracticals: Number(totalPracticals) || 10,
      colorCode: colorCode || "#4f46e5",
      progress: 0
    };

    return res.status(201).json({ status: "success", subject: mockSubject });
  } catch (error) {
    console.error("Create subject error:", error);
    return res.status(500).json({ status: "error", message: "Failed to create subject" });
  }
});

module.exports = router;
