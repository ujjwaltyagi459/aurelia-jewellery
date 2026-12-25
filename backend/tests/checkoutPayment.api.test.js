import { describe, it, before, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-32-chars-minimum-ok";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-32-chars-minimum-ok";
process.env.RAZORPAY_KEY_ID = "rzp_test_123456";
process.env.RAZORPAY_KEY_SECRET = "rzp_test_secret_123456";
process.env.RAZORPAY_WEBHOOK_SECRET = "rzp_webhook_secret_123456";
process.env.STANDARD_DELIVERY_FEE = "200";

const { default: app } = await import("../src/app.js");
const { User } = await import("../src/models/User.js");
const { Product } = await import("../src/models/Product.js");
const { MetalRate } = await import("../src/models/MetalRate.js");
const { Cart } = await import("../src/models/Cart.js");
const { Coupon } = await import("../src/models/Coupon.js");
const { Order } = await import("../src/models/Order.js");
const { Payment } = await import("../src/models/Payment.js");
const { generateAccessToken } = await import("../src/utils/token.js");
const { razorpayClient } = await import("../src/utils/razorpay.js");

const signPayment = (orderId, paymentId) =>
  crypto
    .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex");

const signWebhook = (rawBody) =>
  crypto
    .createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex");

describe("Phase 6 Checkout & Razorpay API Tests", () => {
  let ordersStore = [];
  let paymentsStore = [];
  let cartsStore = [];
  let productsStore = [];
  let ratesStore = [];
  let customerUser;
  let customerToken;
  let savedAddressId;

  const setupMocks = () => {
    mock.method(User, "findById", async (id) =>
      String(id) === String(customerUser._id) ? customerUser : null
    );

    mock.method(razorpayClient, "createOrder", async ({ amountInPaise, receipt }) => ({
      id: `order_rzp_${receipt}`,
      amount: amountInPaise,
      currency: "INR",
      status: "created",
    }));

    mock.method(mongoose, "startSession", async () => ({
      withTransaction: async (fn) => fn(),
      endSession: async () => {},
    }));

    mock.method(Product, "findOneAndUpdate", async (filter = {}, update = {}) => {
      const prod = productsStore.find((p) => {
        if (filter._id && String(p._id) !== String(filter._id)) return false;
        if (filter.status && p.status !== filter.status) return false;
        if (filter.stock?.$gte !== undefined && p.stock < filter.stock.$gte)
          return false;
        return true;
      });
      if (!prod) return null;
      if (update.$inc?.stock !== undefined) {
        prod.stock += update.$inc.stock;
      }
      return prod;
    });

    mock.method(Order.prototype, "save", async function saveOrder() {
      const idx = ordersStore.findIndex((o) => o._id.equals(this._id));
      if (idx === -1) ordersStore.push(this);
      else ordersStore[idx] = this;
      return this;
    });
    mock.method(Order, "findOne", async (query = {}) =>
      ordersStore.find((o) => {
        if (query._id && String(o._id) !== String(query._id)) return false;
        if (query.user && String(o.user) !== String(query.user)) return false;
        if (query.idempotencyKey && o.idempotencyKey !== query.idempotencyKey)
          return false;
        return true;
      }) || null
    );

    mock.method(Payment.prototype, "save", async function savePayment() {
      const idx = paymentsStore.findIndex((p) => p._id.equals(this._id));
      if (idx === -1) paymentsStore.push(this);
      else paymentsStore[idx] = this;
      return this;
    });
    mock.method(Payment, "findOne", async (query = {}) =>
      paymentsStore.find((p) => {
        if (query.order && String(p.order) !== String(query.order)) return false;
        if (query.razorpayOrderId && p.razorpayOrderId !== query.razorpayOrderId)
          return false;
        return true;
      }) || null
    );

    mock.method(Cart.prototype, "save", async function saveCart() {
      const idx = cartsStore.findIndex((c) => c._id.equals(this._id));
      if (idx === -1) cartsStore.push(this);
      else cartsStore[idx] = this;
      return this;
    });
    mock.method(Cart, "findOne", async (query = {}) =>
      cartsStore.find((c) => String(c.user) === String(query.user)) || null
    );

    mock.method(Product.prototype, "save", async function saveProd() {
      const idx = productsStore.findIndex((p) => p._id.equals(this._id));
      if (idx === -1) productsStore.push(this);
      else productsStore[idx] = this;
      return this;
    });
    mock.method(Product, "findOne", async (query = {}) =>
      productsStore.find((p) => String(p._id) === String(query._id)) || null
    );

    mock.method(MetalRate, "findOne", async () => ratesStore[0] || null);
    mock.method(Coupon, "findOne", async () => null);
  };

  const seedData = () => {
    ratesStore.push(
      new MetalRate({
        _id: new mongoose.Types.ObjectId(),
        metal: "gold",
        purity: "22K",
        ratePerGram: 7000,
        isActive: true,
        updatedBy: customerUser._id,
      })
    );

    const product = new Product({
      _id: new mongoose.Types.ObjectId(),
      sku: "AUR-CHK-001",
      name: "Aurelia Heritage Ring",
      slug: "aurelia-heritage-ring",
      category: new mongoose.Types.ObjectId(),
      metal: "gold",
      purity: "22K",
      weights: { grossWeightGrams: 5, netWeightGrams: 5 },
      makingCharges: { type: "per_gram", value: 500 },
      stones: [],
      stock: 4,
      status: "active",
    });
    productsStore.push(product);

    cartsStore.push(
      new Cart({
        _id: new mongoose.Types.ObjectId(),
        user: customerUser._id,
        items: [{ product: product._id, quantity: 1 }],
      })
    );

    return { product };
  };

  before(() => {
    savedAddressId = new mongoose.Types.ObjectId();
    customerUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Ananya",
      email: "ananya@aurelia.com",
      passwordHash: "hashed",
      role: "customer",
      addresses: [
        {
          _id: savedAddressId,
          label: "Home",
          fullName: "Ananya Sharma",
          phone: "+919876543210",
          line1: "12 MG Road",
          city: "Bengaluru",
          state: "Karnataka",
          postalCode: "560001",
          country: "India",
          isDefault: true,
        },
      ],
    });
    customerToken = generateAccessToken(customerUser);
    setupMocks();
  });

  afterEach(() => {
    ordersStore = [];
    paymentsStore = [];
    cartsStore = [];
    productsStore = [];
    ratesStore = [];
    mock.restoreAll();
    setupMocks();
  });

  it("computes checkout summary, creates pending_payment order idempotently, and confirms only after HMAC SHA256 verification", async () => {
    const { product } = seedData();

    const summaryRes = await request(app)
      .post("/api/v1/checkout/summary")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ addressId: savedAddressId, shippingFee: 200 });
    assert.equal(summaryRes.status, 200);
    // 37500 + 3% GST (1125) + 200 shipping = 38825
    assert.equal(summaryRes.body.data.pricing.total, 38825);

    const create1 = await request(app)
      .post("/api/v1/checkout/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .set("Idempotency-Key", "idem-key-1")
      .send({ addressId: savedAddressId, shippingFee: 200 });
    assert.equal(create1.status, 201);
    assert.equal(create1.body.data.order.status, "pending_payment");
    assert.equal(create1.body.data.order.paymentStatus, "pending");
    const rzpOrderId = create1.body.data.payment.razorpayOrderId;

    // Duplicate idempotency key returns existing order without creating a second one
    const create2 = await request(app)
      .post("/api/v1/checkout/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .set("Idempotency-Key", "idem-key-1")
      .send({ addressId: savedAddressId, shippingFee: 200 });
    assert.equal(create2.status, 200);
    assert.equal(ordersStore.length, 1);

    // Verify payment with valid HMAC SHA256 signature
    const rzpPaymentId = "pay_test_999";
    const sig = signPayment(rzpOrderId, rzpPaymentId);
    const verifyRes = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: sig,
      });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.body.data.order.status, "confirmed");
    assert.equal(verifyRes.body.data.order.paymentStatus, "paid");
    assert.equal(product.stock, 3);
    assert.equal(cartsStore[0].items.length, 0);

    // Idempotent repeat verify
    const verifyRepeat = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: sig,
      });
    assert.equal(verifyRepeat.status, 200);
    assert.equal(product.stock, 3);
  });

  it("handles invalid signature (failed), cancelled payment, and expired orders", async () => {
    seedData();

    const createRes = await request(app)
      .post("/api/v1/checkout/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ addressId: savedAddressId });
    const rzpOrderId = createRes.body.data.payment.razorpayOrderId;

    // Invalid signature -> 400 & marks failed
    const badSig = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: "pay_bad",
        razorpaySignature: "deadbeef",
      });
    assert.equal(badSig.status, 400);
    assert.equal(ordersStore[0].status, "failed");

    // Cancel payment
    const cancelRes = await request(app)
      .post("/api/v1/payments/failure")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        razorpayOrderId: rzpOrderId,
        status: "cancelled",
        reason: "User closed modal",
      });
    // A failed payment is terminal; cancellation must be rejected.
    assert.equal(cancelRes.status, 409);
    assert.equal(ordersStore[0].status, "failed");

    // Use a separate fresh order to test payment expiry.
    const expiryCreate = await request(app)
      .post("/api/v1/checkout/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ addressId: savedAddressId });

    assert.equal(expiryCreate.status, 201);
    const expiryOrder = expiryCreate.body.data.order;
    const expiryRzpOrderId = expiryCreate.body.data.payment.razorpayOrderId;

    ordersStore.find((o) => String(o._id) === String(expiryOrder._id)).expiresAt =
      new Date(Date.now() - 60000);

    const expiredRes = await request(app)
      .post("/api/v1/payments/verify")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        razorpayOrderId: expiryRzpOrderId,
        razorpayPaymentId: "pay_late",
        razorpaySignature: signPayment(expiryRzpOrderId, "pay_late"),
      });
    assert.equal(expiredRes.status, 400);
    assert.equal(
      ordersStore.find((o) => String(o._id) === String(expiryOrder._id)).status,
      "expired"
    );
  });

  it("verifies Razorpay webhook raw-body signature and handles duplicate events idempotently", async () => {
    seedData();

    const createRes = await request(app)
      .post("/api/v1/checkout/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ addressId: savedAddressId });
    const rzpOrderId = createRes.body.data.payment.razorpayOrderId;

    const payload = JSON.stringify({
      event: "payment.captured",
      payload: {
        payment: {
          entity: {
            id: "pay_wh_123",
            order_id: rzpOrderId,
          },
        },
      },
    });

    // Invalid webhook signature -> 401
    const badWh = await request(app)
      .post("/api/v1/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", "invalid")
      .send(payload);
    assert.equal(badWh.status, 401);

    // Valid webhook -> 200 & confirms order
    const sig = signWebhook(Buffer.from(payload));
    const goodWh = await request(app)
      .post("/api/v1/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", sig)
      .set("x-razorpay-event-id", "evt_001")
      .send(payload);
    assert.equal(goodWh.status, 200);
    assert.equal(ordersStore[0].status, "confirmed");

    // Duplicate webhook event -> 200 with duplicate: true
    const dupWh = await request(app)
      .post("/api/v1/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-razorpay-signature", sig)
      .set("x-razorpay-event-id", "evt_001")
      .send(payload);
    assert.equal(dupWh.status, 200);
    assert.equal(dupWh.body.data.duplicate, true);
  });
});
