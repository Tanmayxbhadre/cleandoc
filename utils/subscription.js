/**
 * CleanDoc Subscription Management Utilities
 * Source of truth for user plan status, document quotas (15 Free vs 50 Pro), and grace periods.
 */

const { supabase } = require("./supabase");
const { PLANS, getPlan, GRACE_PERIOD_DAYS } = require("./plans");

/**
 * Get user subscription and quota state
 * @param {string} userId 
 * @returns {Promise<object>} User subscription state, document count, and limits
 */
async function getUserSubscription(userId) {
  if (!userId) {
    return {
      plan: PLANS.FREE,
      planId: "free",
      status: "inactive",
      documentCount: 0,
      documentLimit: PLANS.FREE.documentLimit,
      documentLimitDisplay: PLANS.FREE.documentLimitDisplay,
      documentPercent: 0,
      isPro: false,
      inGracePeriod: false,
      graceDaysRemaining: 0
    };
  }

  try {
    // 1. Fetch user record from database
    const { data: userRecord, error: userError } = await supabase
      .from("users")
      .select("id, plan, subscription_status, subscription_id, subscription_start, subscription_end, document_limit")
      .eq("id", userId)
      .maybeSingle();

    if (userError) {
      console.error("[SUBSCRIPTION] Error fetching user:", userError);
    }

    // 2. Fetch latest active or expired subscription record
    const { data: latestSub } = await supabase
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Determine current plan and status
    let planId = "free";
    let status = userRecord?.subscription_status || "inactive";
    let subscriptionEnd = userRecord?.subscription_end || null;
    let subscriptionStart = userRecord?.subscription_start || null;

    if (latestSub) {
      planId = latestSub.plan || "pro";
      status = latestSub.status || "active";
      subscriptionEnd = latestSub.expires_at || subscriptionEnd;
      subscriptionStart = latestSub.started_at || subscriptionStart;
    } else if (userRecord?.plan) {
      planId = userRecord.plan.toLowerCase();
    }

    // 3. Grace Period & Expiration Check
    let inGracePeriod = false;
    let graceDaysRemaining = 0;
    const now = new Date();

    if (subscriptionEnd && planId !== "free" && planId !== "pro_lifetime") {
      const endDate = new Date(subscriptionEnd);
      if (now > endDate) {
        const msPassed = now.getTime() - endDate.getTime();
        const daysPassed = Math.floor(msPassed / (1000 * 60 * 60 * 24));

        if (daysPassed < GRACE_PERIOD_DAYS) {
          inGracePeriod = true;
          graceDaysRemaining = Math.max(1, GRACE_PERIOD_DAYS - daysPassed);
          status = "grace_period";
        } else {
          console.log(`[SUBSCRIPTION] User ${userId} Pro plan grace period expired, downgrading to Free.`);
          planId = "free";
          status = "expired";
        }
      }
    }

    const planConfig = getPlan(planId);
    const isPro = (planId.startsWith("pro") || planId === "pro") && (status === "active" || status === "grace_period" || status === "cancelled");
    const activeConfig = isPro ? planConfig : PLANS.FREE;

    // 4. Count actual live documents from uploaded_documents
    const { count, error: countError } = await supabase
      .from("uploaded_documents")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId);

    const documentCount = typeof count === "number" ? count : 0;
    const documentLimit = activeConfig.documentLimit;
    const documentPercent = documentLimit > 0
      ? Math.min(100, Math.round((documentCount / documentLimit) * 100))
      : 0;

    return {
      planId: activeConfig.id,
      plan: activeConfig,
      status: status,
      isPro: isPro,
      inGracePeriod: inGracePeriod,
      graceDaysRemaining: graceDaysRemaining,
      documentCount: documentCount,
      documentLimit: documentLimit,
      documentLimitDisplay: activeConfig.documentLimitDisplay,
      documentPercent: documentPercent,
      subscriptionStart: subscriptionStart,
      subscriptionEnd: subscriptionEnd,
      provider: latestSub?.provider || "razorpay",
      subscriptionId: latestSub?.provider_subscription_id || userRecord?.subscription_id || null
    };
  } catch (err) {
    console.error("[SUBSCRIPTION] Error in getUserSubscription:", err);
    return {
      plan: PLANS.FREE,
      planId: "free",
      status: "inactive",
      documentCount: 0,
      documentLimit: PLANS.FREE.documentLimit,
      documentLimitDisplay: PLANS.FREE.documentLimitDisplay,
      documentPercent: 0,
      isPro: false,
      inGracePeriod: false,
      graceDaysRemaining: 0
    };
  }
}

/**
 * Server-side quota check before file uploads
 * @param {string} userId 
 * @param {number} newFilesCount 
 * @returns {Promise<{allowed: boolean, reason?: string, usage?: object}>}
 */
async function validateUploadQuota(userId, newFilesTotalBytes = 0, newFilesCount = 1) {
  const usage = await getUserSubscription(userId);

  if (usage.documentLimit > 0) {
    if (usage.documentCount + newFilesCount > usage.documentLimit) {
      const upgradeMsg = usage.isPro 
        ? `You've reached your maximum limit of ${usage.documentLimit} documents.` 
        : `You've reached the Free plan limit of 15 documents. Upgrade to CleanDoc Pro to upload up to 50 documents.`;
      
      return {
        allowed: false,
        reason: upgradeMsg,
        code: "DOCUMENT_LIMIT_EXCEEDED",
        usage
      };
    }
  }

  return {
    allowed: true,
    usage
  };
}

/**
 * Activate Pro subscription for a user after payment or admin grant
 * @param {string} userId 
 * @param {object} paymentDetails 
 */
async function activateProSubscription(userId, paymentDetails = {}) {
  const planId = paymentDetails.planId || "pro_lifetime";
  const plan = getPlan(planId);

  const now = new Date();
  const expiresAt = new Date();
  const durationDays = plan.durationDays || 36500;
  expiresAt.setDate(now.getDate() + durationDays);

  // 1. Upsert subscription record in public.subscriptions
  const { error: subError } = await supabase
    .from("subscriptions")
    .insert({
      user_id: userId,
      provider: paymentDetails.provider || "razorpay",
      provider_customer_id: paymentDetails.customerId || null,
      provider_subscription_id: paymentDetails.subscriptionId || null,
      provider_order_id: paymentDetails.orderId || null,
      provider_payment_id: paymentDetails.paymentId || null,
      plan: plan.id,
      status: "active",
      amount: plan.price,
      currency: plan.currency,
      billing_interval: plan.interval || "lifetime",
      started_at: now.toISOString(),
      expires_at: expiresAt.toISOString(),
      metadata: paymentDetails.metadata || {}
    });

  if (subError) {
    console.error("[SUBSCRIPTION] Error inserting subscription record:", subError);
  }

  // 2. Update public.users table with 50 doc limit and active pro plan
  const { error: userError } = await supabase
    .from("users")
    .update({
      plan: plan.id,
      subscription_status: "active",
      subscription_id: paymentDetails.subscriptionId || paymentDetails.orderId || `sub_${Date.now()}`,
      subscription_start: now.toISOString(),
      subscription_end: expiresAt.toISOString(),
      document_limit: 50,
      updated_at: now.toISOString()
    })
    .eq("id", userId);

  if (userError) {
    console.error("[SUBSCRIPTION] Error updating user table to Pro:", userError);
  }

  return {
    success: true,
    plan: plan.id,
    status: "active",
    expiresAt: expiresAt.toISOString()
  };
}

/**
 * Promote ALL existing users to the Lifetime Pro Plan (50 documents)
 */
async function promoteAllUsersToLifetime() {
  const now = new Date();
  const expiresAt = new Date();
  expiresAt.setFullYear(now.getFullYear() + 100); // 100 years lifetime

  console.log("[LIFETIME PROMOTION] Promoting all users in database to Pro Lifetime (50 documents)...");

  // 1. Fetch all users
  const { data: users, error: fetchErr } = await supabase
    .from("users")
    .select("id, email, name");

  if (fetchErr) {
    console.error("[LIFETIME PROMOTION] Error fetching users:", fetchErr);
    return { success: false, error: fetchErr };
  }

  const updatedUsers = [];

  for (const user of users || []) {
    const { error: updateErr } = await supabase
      .from("users")
      .update({
        plan: "pro_lifetime",
        subscription_status: "active",
        subscription_id: `lifetime_founder_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        subscription_start: now.toISOString(),
        subscription_end: expiresAt.toISOString(),
        document_limit: 50,
        updated_at: now.toISOString()
      })
      .eq("id", user.id);

    if (!updateErr) {
      // Record subscription entry
      await supabase.from("subscriptions").insert({
        user_id: user.id,
        provider: "founder_grant",
        plan: "pro_lifetime",
        status: "active",
        amount: 0,
        currency: "INR",
        billing_interval: "lifetime",
        started_at: now.toISOString(),
        expires_at: expiresAt.toISOString(),
        metadata: { promo: "all_existing_users_lifetime" }
      });
      updatedUsers.push(user.email || user.id);
    }
  }

  console.log(`[LIFETIME PROMOTION] Successfully upgraded ${updatedUsers.length} users to Lifetime Pro.`);
  return { success: true, count: updatedUsers.length, users: updatedUsers };
}

/**
 * Cancel user subscription
 */
async function cancelUserSubscription(userId) {
  const now = new Date();

  await supabase
    .from("subscriptions")
    .update({
      status: "cancelled",
      cancelled_at: now.toISOString(),
      updated_at: now.toISOString()
    })
    .eq("user_id", userId)
    .eq("status", "active");

  await supabase
    .from("users")
    .update({
      subscription_status: "cancelled",
      updated_at: now.toISOString()
    })
    .eq("id", userId);

  return { success: true, status: "cancelled" };
}

/**
 * Record payment event for webhook idempotency
 */
async function recordPaymentEvent(eventId, provider, eventType, userId, payload) {
  try {
    const { error } = await supabase
      .from("payment_events")
      .insert({
        event_id: eventId,
        provider: provider,
        event_type: eventType,
        user_id: userId || null,
        payload: payload,
        processed: true
      });

    if (error) {
      if (error.code === "23505") {
        console.warn(`[WEBHOOK] Duplicate event ${eventId} ignored.`);
        return false;
      }
      console.error("[WEBHOOK] Error logging payment event:", error);
    }
    return true;
  } catch (err) {
    console.error("[WEBHOOK] Exception logging payment event:", err);
    return false;
  }
}

module.exports = {
  getUserSubscription,
  validateUploadQuota,
  activateProSubscription,
  promoteAllUsersToLifetime,
  cancelUserSubscription,
  recordPaymentEvent
};
