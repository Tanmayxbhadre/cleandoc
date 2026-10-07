/**
 * CleanDoc Centralized Plan Configuration
 * Clean & simple document-based pricing (15 docs for Free, 50 docs for Pro).
 * Non-recurring tiers (₹37/mo, ₹370/yr, ₹555 lifetime) with 5-day grace period.
 */

const GRACE_PERIOD_DAYS = 5;

const PLANS = {
  FREE: {
    id: "free",
    tier: "free",
    name: "CleanDoc Free",
    badge: "Free",
    price: 0,
    priceAmount: 0,
    currency: "INR",
    interval: "forever",
    durationDays: null,
    priceDisplay: "₹0",
    description: "Essential document organization for students.",
    documentLimit: 15,
    documentLimitDisplay: "15 documents",
    features: {
      ai_summary: false,
      ai_organization: false,
      advanced_search: false,
      unlimited_documents: false,
      remove_ads: false,
      priority_support: false,
      batch_download: false,
      file_version_history: false
    }
  },
  PRO_MONTHLY: {
    id: "pro_monthly",
    tier: "pro",
    name: "CleanDoc Pro (1 Month)",
    badge: "Pro",
    price: 3700, // in paise (₹37.00)
    priceAmount: 37,
    currency: "INR",
    interval: "monthly",
    durationDays: 30,
    gracePeriodDays: GRACE_PERIOD_DAYS,
    priceDisplay: "₹37 / month",
    description: "1 month access. Up to 50 documents. No automatic deductions.",
    documentLimit: 50,
    documentLimitDisplay: "50 documents",
    features: {
      ai_summary: true,
      ai_organization: true,
      advanced_search: true,
      unlimited_documents: false,
      remove_ads: true,
      priority_support: true,
      batch_download: true,
      file_version_history: true
    }
  },
  PRO_YEARLY: {
    id: "pro_yearly",
    tier: "pro",
    name: "CleanDoc Pro (1 Year)",
    badge: "Pro Annual",
    price: 37000, // in paise (₹370.00)
    priceAmount: 370,
    currency: "INR",
    interval: "yearly",
    durationDays: 365,
    gracePeriodDays: GRACE_PERIOD_DAYS,
    priceDisplay: "₹370 / year",
    savingsDisplay: "Save ₹74 (2 Months Free)",
    description: "12 months access. Up to 50 documents. 2 months free.",
    documentLimit: 50,
    documentLimitDisplay: "50 documents",
    features: {
      ai_summary: true,
      ai_organization: true,
      advanced_search: true,
      unlimited_documents: false,
      remove_ads: true,
      priority_support: true,
      batch_download: true,
      file_version_history: true
    }
  },
  PRO_LIFETIME: {
    id: "pro_lifetime",
    tier: "pro",
    name: "CleanDoc Pro (Lifetime)",
    badge: "Pro Lifetime",
    price: 55500, // in paise (₹555.00)
    priceAmount: 555,
    currency: "INR",
    interval: "lifetime",
    durationDays: 36500, // ~100 years
    gracePeriodDays: 0,
    priceDisplay: "₹555 one-time",
    savingsDisplay: "Never pay again",
    description: "Lifetime access. Up to 50 documents for your entire college journey.",
    documentLimit: 50,
    documentLimitDisplay: "50 documents",
    features: {
      ai_summary: true,
      ai_organization: true,
      advanced_search: true,
      unlimited_documents: false,
      remove_ads: true,
      priority_support: true,
      batch_download: true,
      file_version_history: true
    }
  }
};

// Aliases for backward compatibility
PLANS.PRO = PLANS.PRO_MONTHLY;

/**
 * Get normalized plan object from plan ID or user object
 * @param {string|object} planOrUser
 * @returns {object} Plan definition
 */
function getPlan(planOrUser) {
  let planId = "free";
  if (typeof planOrUser === "string") {
    planId = planOrUser.toLowerCase().trim();
  } else if (planOrUser && typeof planOrUser === "object") {
    planId = (planOrUser.plan || "free").toLowerCase().trim();
  }

  if (planId === "pro_yearly" || planId === "yearly") {
    return PLANS.PRO_YEARLY;
  }
  if (planId === "pro_lifetime" || planId === "lifetime") {
    return PLANS.PRO_LIFETIME;
  }
  if (planId === "pro" || planId === "pro_monthly" || planId === "monthly") {
    return PLANS.PRO_MONTHLY;
  }
  return PLANS.FREE;
}

/**
 * Centralized feature permission check
 * @param {string|object} planOrUser
 * @param {string} featureName
 * @returns {boolean}
 */
function canUseFeature(planOrUser, featureName) {
  const plan = getPlan(planOrUser);
  if (!plan || !plan.features) return false;
  return Boolean(plan.features[featureName]);
}

/**
 * Check if user should see advertisements
 * @param {string|object} planOrUser 
 * @returns {boolean}
 */
function shouldShowAds(planOrUser) {
  return !canUseFeature(planOrUser, "remove_ads");
}

module.exports = {
  PLANS,
  GRACE_PERIOD_DAYS,
  getPlan,
  canUseFeature,
  shouldShowAds
};
