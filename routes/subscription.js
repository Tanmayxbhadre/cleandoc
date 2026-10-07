/**
 * CleanDoc Subscription & Payment API Routes
 */

const express = require("express");
const requireAuthenticatedUser = require("../middleware/requireAuthenticatedUser");
const { paymentService } = require("../services/paymentService");
const { getUserSubscription, activateProSubscription, cancelUserSubscription } = require("../utils/subscription");
const { PLANS, canUseFeature } = require("../utils/plans");

const router = express.Router();

/**
 * GET /api/subscription/plans
 * Public endpoint to fetch available plans and pricing details
 */
router.get("/plans", (req, res) => {
  return res.json({
    status: "success",
    plans: PLANS,
    paymentConfig: paymentService.getPublicConfig()
  });
});

/**
 * GET /api/subscription/me
 * Authenticated endpoint returning user's active plan, storage metrics, and feature entitlements
 */
router.get("/me", requireAuthenticatedUser, async (req, res) => {
  try {
    const subscription = await getUserSubscription(req.user.id);
    return res.json({
      status: "success",
      subscription: subscription
    });
  } catch (err) {
    console.error("Failed to get user subscription:", err);
    return res.status(500).json({
      status: "error",
      message: "Failed to fetch subscription information"
    });
  }
});

/**
 * POST /api/subscription/checkout
 * Create an order/checkout session with the configured payment gateway
 */
router.post("/checkout", requireAuthenticatedUser, async (req, res) => {
  try {
    const planId = req.body?.planId || "pro";

    const checkoutSession = await paymentService.createCheckout({
      user: req.user,
      planId: planId
    });

    return res.json({
      status: "success",
      checkout: checkoutSession
    });
  } catch (err) {
    console.error("Failed to create checkout session:", err);
    return res.status(500).json({
      status: "error",
      message: err.message || "Failed to initialize payment checkout"
    });
  }
});

/**
 * POST /api/subscription/verify
 * Server-side verification of payment signature before upgrading user to Pro
 */
router.post("/verify", requireAuthenticatedUser, async (req, res) => {
  try {
    const { orderId, paymentId, signature, planId } = req.body || {};

    if (!orderId || !paymentId) {
      return res.status(400).json({
        status: "error",
        message: "Missing payment confirmation parameters"
      });
    }

    // 1. Verify payment signature with provider
    const verification = await paymentService.verifyPayment({
      orderId,
      paymentId,
      signature
    });

    if (!verification.success) {
      return res.status(400).json({
        status: "error",
        message: "Invalid payment verification signature"
      });
    }

    // 2. Activate Pro subscription in database with selected plan tier
    const activation = await activateProSubscription(req.user.id, {
      planId: planId || "pro_monthly",
      provider: paymentService.providerName,
      orderId: orderId,
      paymentId: paymentId,
      metadata: { verifiedVia: "client_callback", isTest: verification.isTest }
    });

    // 3. Return updated subscription state
    const updatedSub = await getUserSubscription(req.user.id);

    return res.json({
      status: "success",
      message: "Welcome to CleanDoc Pro! Your subscription is now active.",
      subscription: updatedSub
    });
  } catch (err) {
    console.error("Payment verification error:", err);
    return res.status(500).json({
      status: "error",
      message: err.message || "Failed to verify payment"
    });
  }
});

/**
 * POST /api/subscription/cancel
 * Cancel user's auto-renewal; Pro remains active until billing period expires
 */
router.post("/cancel", requireAuthenticatedUser, async (req, res) => {
  try {
    const sub = await getUserSubscription(req.user.id);
    if (!sub.isPro) {
      return res.status(400).json({
        status: "error",
        message: "No active Pro subscription found to cancel."
      });
    }

    if (sub.subscriptionId) {
      await paymentService.cancelSubscription({
        subscriptionId: sub.subscriptionId,
        userId: req.user.id
      });
    }

    await cancelUserSubscription(req.user.id);
    const updatedSub = await getUserSubscription(req.user.id);

    return res.json({
      status: "success",
      message: `Your subscription has been cancelled. You will retain Pro benefits until ${new Date(sub.subscriptionEnd || Date.now()).toLocaleDateString()}.`,
      subscription: updatedSub
    });
  } catch (err) {
    console.error("Subscription cancel error:", err);
    return res.status(500).json({
      status: "error",
      message: "Failed to cancel subscription. Please contact support."
    });
  }
});

module.exports = router;
