const express = require("express");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");
const { supabase } = require("../utils/supabase");

const router = express.Router();

router.use(requireAuthenticatedUser);

/* ── GET /api/sections ─────────────────────────────────────────── */
router.get("/", async (req, res) => {
  try {
    let sections;
    let { data, error } = await supabase
      .from("sections")
      .select("*")
      .eq("user_id", req.user.id)
      .order("position", { ascending: true })
      .order("created_at", { ascending: true });

    if (error) {
      // Fallback if position column does not exist yet
      const fallback = await supabase
        .from("sections")
        .select("*")
        .eq("user_id", req.user.id)
        .order("created_at", { ascending: true });
      if (fallback.error) {
        console.error("[SECTIONS ERROR]", fallback.error);
        throw fallback.error;
      }
      sections = fallback.data;
    } else {
      sections = data;
    }

    console.log(`[SECTIONS] User ID: ${req.user.id} -> Found ${sections?.length || 0} sections`);

    const formattedSections = (sections || []).map(s => ({
      _id: String(s.id),
      id: String(s.id),
      userId: String(s.user_id),
      name: s.name,
      aliases: s.aliases || [],
      position: typeof s.position === "number" ? s.position : 0,
      createdAt: s.created_at,
      updatedAt: s.updated_at
    }));

    return res.json({ status: "success", sections: formattedSections });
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

    const { data: existing } = await supabase
      .from("sections")
      .select("id")
      .eq("user_id", req.user.id)
      .ilike("name", name)
      .maybeSingle();

    if (existing) {
      return res.status(409).json({ status: "error", message: "A section with this name already exists" });
    }

    const { data: section, error } = await supabase
      .from("sections")
      .insert({
        user_id: req.user.id,
        name,
        aliases
      })
      .select()
      .single();

    if (error || !section) throw error;

    const formatted = {
      _id: String(section.id),
      id: String(section.id),
      userId: String(section.user_id),
      name: section.name,
      aliases: section.aliases || [],
      createdAt: section.created_at,
      updatedAt: section.updated_at
    };

    return res.status(201).json({ status: "success", section: formatted });
  } catch (error) {
    console.error("Section create error:", error);
    return res.status(500).json({ status: "error", message: error?.message || "Failed to create section" });
  }
});

/* ── PUT /api/sections/reorder ──────────────────────────────────── */
router.put("/reorder", async (req, res) => {
  try {
    const order = Array.isArray(req.body?.order) ? req.body.order : [];
    if (!order.length) {
      return res.status(400).json({ status: "error", message: "Order array of section IDs is required" });
    }

    // Try updating position in Supabase for each section
    try {
      await Promise.all(
        order.map((secId, idx) =>
          supabase
            .from("sections")
            .update({ position: idx })
            .eq("id", secId)
            .eq("user_id", req.user.id)
        )
      );
    } catch (e) {
      console.warn("Could not persist section position to DB:", e?.message);
    }

    return res.json({ status: "success", reordered: true });
  } catch (err) {
    console.error("Sections reorder error:", err);
    return res.status(500).json({ status: "error", message: "Failed to reorder sections" });
  }
});

/* ── PUT /api/sections/:id ─────────────────────────────────────── */
router.put("/:id", async (req, res) => {
  try {
    const { data: section, error: fetchErr } = await supabase
      .from("sections")
      .select("*")
      .eq("id", req.params.id)
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (fetchErr || !section) {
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

    const { data: duplicate } = await supabase
      .from("sections")
      .select("id")
      .eq("user_id", req.user.id)
      .neq("id", section.id)
      .ilike("name", name)
      .maybeSingle();

    if (duplicate) {
      return res.status(409).json({ status: "error", message: "A section with this name already exists" });
    }

    const { data: updatedSection, error: updateErr } = await supabase
      .from("sections")
      .update({
        name,
        aliases,
        updated_at: new Date().toISOString()
      })
      .eq("id", section.id)
      .select()
      .single();

    if (updateErr) throw updateErr;

    // Update section_name in all documents belonging to this section
    await supabase
      .from("uploaded_documents")
      .update({ section_name: name })
      .eq("user_id", req.user.id)
      .eq("section_id", section.id);

    const formatted = {
      _id: String(updatedSection.id),
      id: String(updatedSection.id),
      userId: String(updatedSection.user_id),
      name: updatedSection.name,
      aliases: updatedSection.aliases || [],
      createdAt: updatedSection.created_at,
      updatedAt: updatedSection.updated_at
    };

    return res.json({ status: "success", section: formatted });
  } catch (error) {
    console.error("Section update error:", error);
    return res.status(500).json({ status: "error", message: "Failed to update section" });
  }
});

/* ── DELETE /api/sections/:id ──────────────────────────────────── */
router.delete("/:id", async (req, res) => {
  try {
    const { data: section, error: fetchErr } = await supabase
      .from("sections")
      .select("*")
      .eq("id", req.params.id)
      .eq("user_id", req.user.id)
      .maybeSingle();

    if (fetchErr || !section) {
      return res.status(404).json({ status: "error", message: "Section not found" });
    }

    // Move files in this section to Unsorted
    await supabase
      .from("uploaded_documents")
      .update({ section_id: null, section_name: "Unsorted" })
      .eq("user_id", req.user.id)
      .eq("section_id", section.id);

    const { error: deleteErr } = await supabase
      .from("sections")
      .delete()
      .eq("id", section.id)
      .eq("user_id", req.user.id);

    if (deleteErr) throw deleteErr;

    return res.json({ status: "success", message: "Section deleted. Files moved to Unsorted." });
  } catch (error) {
    console.error("Section delete error:", error);
    return res.status(500).json({ status: "error", message: "Failed to delete section" });
  }
});

module.exports = router;
