/**
 * CleanDoc Admin Subscription Analytics Routes
 */

const express = require("express");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");
const { supabase } = require("../utils/supabase");
const { formatBytes } = require("../utils/plans");

const router = express.Router();

/**
 * GET /api/admin/subscription-analytics
 * Aggregated subscription metrics, user breakdown, revenue, and storage stats
 */
router.get("/subscription-analytics", requireAuthenticatedUser, async (req, res) => {
  try {
    // 1. Total users breakdown
    const { data: users, error: userErr } = await supabase
      .from("users")
      .select("id, plan, subscription_status, created_at");

    if (userErr) throw userErr;

    const totalUsers = users?.length || 0;
    const proUsers = (users || []).filter(u => u.plan === "pro").length;
    const freeUsers = totalUsers - proUsers;

    // 2. Subscriptions breakdown
    const { data: subscriptions, error: subErr } = await supabase
      .from("subscriptions")
      .select("*");

    const activeSubs = (subscriptions || []).filter(s => s.status === "active").length;
    const cancelledSubs = (subscriptions || []).filter(s => s.status === "cancelled").length;
    const expiredSubs = (subscriptions || []).filter(s => s.status === "expired").length;

    // 3. Storage and document metrics
    const { data: docs, error: docErr } = await supabase
      .from("uploaded_documents")
      .select("file_size");

    const totalDocs = docs?.length || 0;
    const totalStorageBytes = (docs || []).reduce((acc, d) => acc + Number(d.file_size || 0), 0);

    // 4. Monthly Recurring Revenue (MRR in INR)
    const mrr = activeSubs * 49;
    const conversionRate = totalUsers > 0 ? ((proUsers / totalUsers) * 100).toFixed(1) : 0;

    return res.json({
      status: "success",
      analytics: {
        totalUsers,
        freeUsers,
        proUsers,
        activeSubscriptions: activeSubs,
        cancelledSubscriptions: cancelledSubs,
        expiredSubscriptions: expiredSubs,
        mrr: `₹${mrr}`,
        mrrAmount: mrr,
        conversionRate: `${conversionRate}%`,
        totalDocuments: totalDocs,
        totalStorageBytes: totalStorageBytes,
        totalStorageDisplay: formatBytes(totalStorageBytes)
      }
    });
  } catch (err) {
    console.error("Admin analytics error:", err);
    return res.status(500).json({
      status: "error",
      message: "Failed to generate subscription analytics"
    });
  }
});

module.exports = router;
