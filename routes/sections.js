const express = require("express");
const mongoose = require("mongoose");
const Section = require("../models/Section");
const UploadedDocument = require("../models/UploadedDocument");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");

const router = express.Router();

router.use(requireAuthenticatedUser);

/* ── GET /api/sections ─────────────────────────────────────────── */
router.get("/", async (req, res) => {
  try {
    const sections = await Section.find({ userId: req.user.id })
      .sort({ createdAt: 1 })
      .lean();

    return res.json({ status: "success", sections });
  } catch (error) {
    console.error("Sections list error:", error);
    return res.status(500).json({ status: "error", message: "Failed to load sections" });
  }
});

/* ── POST /api/sections ────────────────────────────────────────── */
router.post("/", async (req, res) => {
  try {
    const name = String(req.body?.name || "").trim();
    if (!name) {
      return res.status(400).json({ status: "error", message: "Section name is required" });
    }
    if (name.length > 100) {
      return res.status(400).json({ status: "error", message: "Section name must be 100 characters or fewer" });
    }

    const rawAliases = Array.isArray(req.body?.aliases) ? req.body.aliases : [];
    const aliases = rawAliases
      .map(a => String(a || "").trim())
      .filter(a => a.length > 0 && a.length <= 50);

    // Prevent duplicate section names for this user
    const existing = await Section.findOne({
      userId: req.user.id,
      name: { $regex: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") }
    }).lean();

    if (existing) {
      return res.status(409).json({ status: "error", message: "A section with this name already exists" });
    }

    const section = await Section.create({ userId: req.user.id, name, aliases });
    return res.status(201).json({ status: "success", section });
  } catch (error) {
    console.error("Section create error:", error);
    return res.status(500).json({ status: "error", message: "Failed to create section" });
  }
});

/* ── PUT /api/sections/:id ─────────────────────────────────────── */
router.put("/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ status: "error", message: "Section not found" });
    }

    const section = await Section.findOne({ _id: req.params.id, userId: req.user.id });
    if (!section) {
      return res.status(404).json({ status: "error", message: "Section not found" });
    }

    const name = String(req.body?.name || "").trim();
    if (!name) {
      return res.status(400).json({ status: "error", message: "Section name is required" });
    }
    if (name.length > 100) {
      return res.status(400).json({ status: "error", message: "Section name must be 100 characters or fewer" });
    }

    const rawAliases = Array.isArray(req.body?.aliases) ? req.body.aliases : [];
    const aliases = rawAliases
      .map(a => String(a || "").trim())
      .filter(a => a.length > 0 && a.length <= 50);

    // Check duplicate name (excluding current section)
    const duplicate = await Section.findOne({
      userId: req.user.id,
      _id: { $ne: section._id },
      name: { $regex: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") }
    }).lean();

    if (duplicate) {
      return res.status(409).json({ status: "error", message: "A section with this name already exists" });
    }

    section.name = name;
    section.aliases = aliases;
    await section.save();

    // Update sectionName in all documents that belong to this section
    await UploadedDocument.updateMany(
      { userId: req.user.id, sectionId: section._id },
      { $set: { sectionName: name } }
    );

    return res.json({ status: "success", section });
  } catch (error) {
    console.error("Section update error:", error);
    return res.status(500).json({ status: "error", message: "Failed to update section" });
  }
});

/* ── DELETE /api/sections/:id ──────────────────────────────────── */
router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ status: "error", message: "Section not found" });
    }

    const section = await Section.findOne({ _id: req.params.id, userId: req.user.id });
    if (!section) {
      return res.status(404).json({ status: "error", message: "Section not found" });
    }

    // Move files in this section to Unsorted
    await UploadedDocument.updateMany(
      { userId: req.user.id, sectionId: section._id },
      { $set: { sectionId: null, sectionName: "Unsorted" } }
    );

    await section.deleteOne();

    return res.json({ status: "success", message: "Section deleted. Files moved to Unsorted." });
  } catch (error) {
    console.error("Section delete error:", error);
    return res.status(500).json({ status: "error", message: "Failed to delete section" });
  }
});

module.exports = router;
