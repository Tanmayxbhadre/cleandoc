/**
 * CleanDoc Webhook Handler
 * Receives and processes server-to-server webhook notifications from payment gateways (Razorpay, etc.)
 */

const express = require("express");
const { paymentService } = require("../services/paymentService");
const { recordPaymentEvent, activateProSubscription, cancelUserSubscription, getUserSubscription } = require("../utils/subscription");
const { supabase } = require("../utils/supabase");

const router = express.Router();

/**
 * POST /api/webhooks/payment
 * Webhook entrypoint with signature verification and idempotent execution
 */
router.post("/payment", express.raw({ type: "*/*" }), async (req, res) => {
  const signature = req.headers["x-razorpay-signature"] || req.headers["x-webhook-signature"] || "";
  const rawBody = req.body;

  let eventPayload = {};
  try {
    const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : JSON.stringify(rawBody);
    eventPayload = JSON.parse(bodyStr);
  } catch (e) {
    console.error("[WEBHOOK] Invalid JSON payload received:", e);
    return res.status(400).json({ error: "Invalid JSON payload" });
  }

  // 1. Signature Verification
  const isValidSignature = await paymentService.verifyWebhookSignature({
    rawBody: Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(JSON.stringify(rawBody)),
    signature: signature
  });

  if (!isValidSignature && process.env.NODE_ENV === "production") {
    console.error("[WEBHOOK] Invalid webhook signature rejected.");
    return res.status(400).json({ error: "Invalid signature" });
  }

  const eventType = eventPayload.event || eventPayload.type || "unknown";
  const eventId = eventPayload.event_id || eventPayload.id || `evt_${Date.now()}_${Math.random()}`;

  // 2. Extract User ID and Payment/Subscription details
  let userId = null;
  let orderId = null;
  let paymentId = null;
  let subscriptionId = null;

  if (eventPayload.payload?.payment?.entity) {
    const payment = eventPayload.payload.payment.entity;
    paymentId = payment.id;
    orderId = payment.order_id;
    userId = payment.notes?.userId || payment.notes?.user_id;
  } else if (eventPayload.payload?.subscription?.entity) {
    const sub = eventPayload.payload.subscription.entity;
    subscriptionId = sub.id;
    userId = sub.notes?.userId || sub.notes?.user_id;
  }

  // If userId not in notes, try looking up via orderId or subscriptionId in subscriptions table
  if (!userId && (orderId || subscriptionId)) {
    const { data: matchedSub } = await supabase
      .from("subscriptions")
      .select("user_id")
      .or(`provider_order_id.eq.${orderId},provider_subscription_id.eq.${subscriptionId}`)
      .limit(1)
      .maybeSingle();

    if (matchedSub?.user_id) {
      userId = matchedSub.user_id;
    }
  }

  console.log(`[WEBHOOK] Received event: ${eventType} (ID: ${eventId}) for User: ${userId || "unknown"}`);

  // 3. Idempotency Check: Save event to database
  const isNewEvent = await recordPaymentEvent(
    eventId,
    paymentService.providerName,
    eventType,
    userId,
    eventPayload
  );

  if (!isNewEvent) {
    return res.status(200).json({ status: "ignored", message: "Duplicate event already processed" });
  }

  // 4. Process event types
  try {
    switch (eventType) {
      case "payment.captured":
      case "order.paid":
      case "subscription.charged":
      case "payment.authorized":
        if (userId) {
          await activateProSubscription(userId, {
            provider: paymentService.providerName,
            orderId: orderId,
            paymentId: paymentId,
            subscriptionId: subscriptionId,
            metadata: { webhookEvent: eventType, eventId: eventId }
          });
          console.log(`[WEBHOOK] User ${userId} successfully upgraded to Pro via webhook.`);
        }
        break;

      case "subscription.cancelled":
      case "subscription.paused":
        if (userId) {
          await cancelUserSubscription(userId);
          console.log(`[WEBHOOK] Subscription for User ${userId} cancelled via webhook.`);
        }
        break;

      case "payment.failed":
        if (userId) {
          await supabase
            .from("users")
            .update({ subscription_status: "failed" })
            .eq("id", userId);
          console.warn(`[WEBHOOK] Payment failed for User ${userId}.`);
        }
        break;

      default:
        console.log(`[WEBHOOK] Unhandled event type: ${eventType}`);
    }

    return res.status(200).json({ status: "success", received: true });
  } catch (err) {
    console.error("[WEBHOOK] Error processing event:", err);
    return res.status(500).json({ error: "Failed to process webhook event" });
  }
});

module.exports = router;
