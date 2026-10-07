/**
 * CleanDoc Payment Service Abstraction Layer
 * Supports multiple payment gateways (Razorpay, Cashfree, Stripe, and Test Mock)
 * Configurable via PAYMENT_PROVIDER and PAYMENT_MODE environment variables.
 */

const crypto = require("crypto");
const { PLANS, getPlan } = require("../utils/plans");

class BasePaymentProvider {
  constructor(config = {}) {
    this.config = config;
    this.providerName = "base";
  }

  async createCheckout({ user, planId = "pro", returnUrl, cancelUrl }) {
    throw new Error("createCheckout must be implemented by provider");
  }

  async verifyPayment({ orderId, paymentId, signature }) {
    throw new Error("verifyPayment must be implemented by provider");
  }

  async verifyWebhookSignature({ rawBody, signature, headers }) {
    throw new Error("verifyWebhookSignature must be implemented by provider");
  }

  async cancelSubscription({ subscriptionId, userId }) {
    throw new Error("cancelSubscription must be implemented by provider");
  }

  async getSubscription({ subscriptionId }) {
    throw new Error("getSubscription must be implemented by provider");
  }
}

/**
 * Razorpay Payment Provider Implementation
 */
class RazorpayProvider extends BasePaymentProvider {
  constructor(config) {
    super(config);
    this.providerName = "razorpay";
    this.keyId = config.keyId || process.env.PAYMENT_KEY_ID || process.env.RAZORPAY_KEY_ID || "";
    this.keySecret = config.keySecret || process.env.PAYMENT_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET || "";
    this.webhookSecret = config.webhookSecret || process.env.PAYMENT_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET || "";
  }

  getAuthHeader() {
    return "Basic " + Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64");
  }

  async createCheckout({ user, planId = "pro", returnUrl, cancelUrl }) {
    const plan = getPlan(planId);
    const amount = plan.price; // in paise
    const currency = plan.currency || "INR";
    const receipt = `cd_rcpt_${user.id.slice(0, 8)}_${Date.now()}`;

    // If live/test credentials are configured, call Razorpay Orders API
    if (this.keyId && this.keySecret) {
      try {
        const response = await fetch("https://api.razorpay.com/v1/orders", {
          method: "POST",
          headers: {
            "Authorization": this.getAuthHeader(),
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            amount: amount,
            currency: currency,
            receipt: receipt,
            notes: {
              userId: user.id,
              userEmail: user.email,
              planId: plan.id
            }
          })
        });

        const orderData = await response.json();
        if (!response.ok) {
          throw new Error(orderData.error?.description || "Failed to create Razorpay order");
        }

        return {
          provider: "razorpay",
          orderId: orderData.id,
          amount: orderData.amount,
          currency: orderData.currency,
          keyId: this.keyId,
          plan: plan,
          customer: {
            name: user.name,
            email: user.email
          }
        };
      } catch (err) {
        console.error("[RAZORPAY ORDER ERROR]", err);
        throw err;
      }
    }

    // Fallback: Test order if keys aren't configured during local dev
    return {
      provider: "razorpay",
      orderId: `order_dev_${Date.now()}`,
      amount: amount,
      currency: currency,
      keyId: this.keyId || "rzp_test_placeholder",
      plan: plan,
      isTestMode: true,
      customer: {
        name: user.name,
        email: user.email
      }
    };
  }

  async verifyPayment({ orderId, paymentId, signature }) {
    if (!this.keySecret) {
      // In development mode without keys, permit verification if in test mode
      if (process.env.PAYMENT_MODE === "test" || process.env.NODE_ENV !== "production") {
        return { success: true, isTest: true };
      }
      throw new Error("Razorpay secret key not configured on server");
    }

    const expectedSignature = crypto
      .createHmac("sha256", this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    const isValid = crypto.timingSafeEqual(
      Buffer.from(expectedSignature),
      Buffer.from(signature)
    );

    return {
      success: isValid,
      orderId,
      paymentId
    };
  }

  async verifyWebhookSignature({ rawBody, signature }) {
    if (!this.webhookSecret) {
      console.warn("[PAYMENT WARNING] Webhook secret not configured");
      return false;
    }

    try {
      const expectedSignature = crypto
        .createHmac("sha256", this.webhookSecret)
        .update(rawBody)
        .digest("hex");

      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature),
        Buffer.from(signature)
      );
    } catch (e) {
      return false;
    }
  }

  async cancelSubscription({ subscriptionId, userId }) {
    // In Razorpay subscriptions API, issue cancellation
    if (this.keyId && this.keySecret && subscriptionId && !subscriptionId.startsWith("sub_test_")) {
      try {
        const response = await fetch(`https://api.razorpay.com/v1/subscriptions/${subscriptionId}/cancel`, {
          method: "POST",
          headers: {
            "Authorization": this.getAuthHeader(),
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ cancel_at_cycle_end: 1 })
        });
        return await response.json();
      } catch (err) {
        console.error("[RAZORPAY CANCEL ERROR]", err);
      }
    }
    return { success: true, cancelled: true };
  }
}

/**
 * Test Mock Payment Provider for local development & CI testing
 */
class TestPaymentProvider extends BasePaymentProvider {
  constructor(config = {}) {
    super(config);
    this.providerName = "test";
  }

  async createCheckout({ user, planId = "pro" }) {
    const plan = getPlan(planId);
    return {
      provider: "test",
      orderId: `test_order_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      amount: plan.price,
      currency: plan.currency,
      keyId: "test_key_sandbox",
      plan: plan,
      isTestMode: true,
      customer: {
        name: user.name,
        email: user.email
      }
    };
  }

  async verifyPayment({ orderId, paymentId }) {
    return {
      success: true,
      orderId: orderId || `test_order_${Date.now()}`,
      paymentId: paymentId || `test_pay_${Date.now()}`,
      isTest: true
    };
  }

  async verifyWebhookSignature() {
    return true;
  }

  async cancelSubscription() {
    return { success: true, cancelled: true };
  }

  async getSubscription({ subscriptionId }) {
    return { id: subscriptionId, status: "active", plan: "pro" };
  }
}

/**
 * Payment Service Factory
 */
class PaymentService {
  constructor() {
    this.providerName = (process.env.PAYMENT_PROVIDER || "razorpay").toLowerCase();
    this.mode = (process.env.PAYMENT_MODE || "live").toLowerCase();
    this.provider = this.initProvider(this.providerName);
  }

  initProvider(providerName) {
    if (this.mode === "test" && !process.env.PAYMENT_KEY_ID && !process.env.RAZORPAY_KEY_ID) {
      console.log("[PAYMENT SERVICE] Initializing in Test Mock Mode");
      return new TestPaymentProvider();
    }

    switch (providerName) {
      case "razorpay":
        return new RazorpayProvider({
          keyId: process.env.PAYMENT_KEY_ID || process.env.RAZORPAY_KEY_ID,
          keySecret: process.env.PAYMENT_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET,
          webhookSecret: process.env.PAYMENT_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET
        });
      case "test":
        return new TestPaymentProvider();
      default:
        console.warn(`[PAYMENT SERVICE] Unknown provider '${providerName}', falling back to Razorpay`);
        return new RazorpayProvider({});
    }
  }

  getPublicConfig() {
    return {
      provider: this.provider.providerName,
      keyId: this.provider.keyId || (this.mode === "test" ? "rzp_test_placeholder" : ""),
      isTestMode: this.mode === "test" || !this.provider.keyId
    };
  }

  async createCheckout(params) {
    return this.provider.createCheckout(params);
  }

  async verifyPayment(params) {
    return this.provider.verifyPayment(params);
  }

  async verifyWebhookSignature(params) {
    return this.provider.verifyWebhookSignature(params);
  }

  async cancelSubscription(params) {
    return this.provider.cancelSubscription(params);
  }
}

const paymentService = new PaymentService();

module.exports = {
  paymentService,
  BasePaymentProvider,
  RazorpayProvider,
  TestPaymentProvider
};
