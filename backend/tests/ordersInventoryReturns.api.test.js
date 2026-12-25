import { describe, it, before, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-32-chars-minimum-ok";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-32-chars-minimum-ok";

const { default: app } = await import("../src/app.js");
const { User } = await import("../src/models/User.js");
const { Product } = await import("../src/models/Product.js");
const { Order } = await import("../src/models/Order.js");
const { ReturnRequest } = await import("../src/models/ReturnRequest.js");
const { Payment } = await import("../src/models/Payment.js");
const { razorpayClient } = await import("../src/utils/razorpay.js");
const { ExchangeRequest } = await import("../src/models/ExchangeRequest.js");
const { AuditLog } = await import("../src/models/AuditLog.js");
const { generateAccessToken } = await import("../src/utils/token.js");

describe("Phase 7 Orders, Inventory & Returns API Tests", () => {
  let ordersStore = [];
  let paymentsStore = [];
  let returnsStore = [];
  let exchangesStore = [];
  let auditLogsStore = [];
  let productsStore = [];
  let adminUser;
  let customerUser;
  let otherUser;
  let adminToken;
  let customerToken;
  let otherToken;

  const setupMocks = () => {
    mock.method(User, "findById", async (id) => {
      if (String(id) === String(adminUser._id)) return adminUser;
      if (String(id) === String(customerUser._id)) return customerUser;
      if (String(id) === String(otherUser._id)) return otherUser;
      return null;
    });

    mock.method(Order.prototype, "save", async function saveOrder() {
      const idx = ordersStore.findIndex((o) => o._id.equals(this._id));
      if (idx === -1) ordersStore.push(this);
      else ordersStore[idx] = this;
      return this;
    });
    mock.method(Order, "find", (query = {}) => ({
      sort: () => ({
        skip: () => ({
          limit: async () =>
            ordersStore.filter((o) => {
              if (query.user && String(o.user) !== String(query.user)) return false;
              if (query.status && o.status !== query.status) return false;
              return true;
            }),
        }),
      }),
    }));
    mock.method(Order, "countDocuments", async (query = {}) =>
      ordersStore.filter((o) => {
        if (query.user && String(o.user) !== String(query.user)) return false;
        if (query.status && o.status !== query.status) return false;
        return true;
      }).length
    );
    mock.method(Order, "findById", async (id) =>
      ordersStore.find((o) => String(o._id) === String(id)) || null
    );

    mock.method(Payment, "findOne", async (query = {}) =>
      paymentsStore.find((p) => {
        if (query.order && String(p.order) !== String(query.order)) return false;
        if (query.status && p.status !== query.status) return false;
        return true;
      }) || null
    );

    mock.method(Payment.prototype, "save", async function savePayment() {
      const idx = paymentsStore.findIndex((p) => p._id.equals(this._id));
      if (idx === -1) paymentsStore.push(this);
      else paymentsStore[idx] = this;
      return this;
    });

    mock.method(razorpayClient, "createRefund", async ({ amountInPaise }) => ({
      id: "rfnd_test_123",
      amount: amountInPaise,
      currency: "INR",
      status: "processed",
    }));

    mock.method(Product, "findOneAndUpdate", async (filter = {}, update = {}) => {
      const prod = productsStore.find((p) => String(p._id) === String(filter._id));
      if (!prod) return null;
      if (update.$inc?.stock !== undefined) {
        prod.stock += update.$inc.stock;
      }
      return prod;
    });

    mock.method(ReturnRequest.prototype, "save", async function saveRet() {
      const idx = returnsStore.findIndex((r) => r._id.equals(this._id));
      if (idx === -1) returnsStore.push(this);
      else returnsStore[idx] = this;
      return this;
    });
    mock.method(ReturnRequest, "findById", async (id) =>
      returnsStore.find((r) => String(r._id) === String(id)) || null
    );

    mock.method(ExchangeRequest.prototype, "save", async function saveEx() {
      const idx = exchangesStore.findIndex((e) => e._id.equals(this._id));
      if (idx === -1) exchangesStore.push(this);
      else exchangesStore[idx] = this;
      return this;
    });
    mock.method(ExchangeRequest, "findById", async (id) =>
      exchangesStore.find((e) => String(e._id) === String(id)) || null
    );

    mock.method(AuditLog.prototype, "save", async function saveAudit() {
      auditLogsStore.push(this);
      return this;
    });
  };

  const seedOrder = (overrides = {}) => {
    const product = new Product({
      _id: new mongoose.Types.ObjectId(),
      sku: "AUR-ORD-1",
      name: "Gold Bangle",
      slug: "gold-bangle",
      category: new mongoose.Types.ObjectId(),
      metal: "gold",
      purity: "22K",
      weights: { grossWeightGrams: 10, netWeightGrams: 10 },
      makingCharges: { type: "flat", value: 2000 },
      stock: 4,
      status: "active",
    });
    productsStore.push(product);

    const order = new Order({
      _id: new mongoose.Types.ObjectId(),
      orderNumber: `AUR-${Date.now()}`,
      user: customerUser._id,
      items: [
        {
          product: product._id,
          sku: product.sku,
          name: product.name,
          slug: product.slug,
          quantity: 1,
          unitPrice: 72000,
          lineSubtotal: 72000,
          breakdown: { metalCost: 70000, makingCharges: { amount: 2000 } },
          hallmark: { isBisHallmarked: true, huid: "HUID77" },
        },
      ],
      shippingAddress: {
        fullName: "Ananya",
        phone: "+919876543210",
        line1: "12 MG Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
      },
      pricing: {
        currency: "INR",
        subtotal: 72000,
        discount: 0,
        taxableAmount: 72000,
        gst: { type: "cgst_sgst", ratePercent: 3, cgst: 1080, sgst: 1080, igst: 0, totalGst: 2160 },
        shipping: 0,
        total: 74160,
      },
      status: "confirmed",
      paymentStatus: "paid",
      stockReserved: true,
      stockReleased: false,
      expiresAt: new Date(Date.now() + 900000),
      confirmedAt: new Date(),
      ...overrides,
    });
    ordersStore.push(order);
    return { order, product };
  };

  before(() => {
    adminUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Admin",
      email: "admin@aurelia.com",
      passwordHash: "hashed",
      role: "admin",
    });
    customerUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Customer",
      email: "customer@aurelia.com",
      passwordHash: "hashed",
      role: "customer",
    });
    otherUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Other",
      email: "other@aurelia.com",
      passwordHash: "hashed",
      role: "customer",
    });
    adminToken = generateAccessToken(adminUser);
    customerToken = generateAccessToken(customerUser);
    otherToken = generateAccessToken(otherUser);
    setupMocks();
  });

  afterEach(() => {
    ordersStore = [];
    paymentsStore = [];
    returnsStore = [];
    exchangesStore = [];
    auditLogsStore = [];
    productsStore = [];
    mock.restoreAll();
    setupMocks();
  });

  it("lists customer orders, enforces ownership, and generates invoice with hallmark and GST snapshots", async () => {
    const { order } = seedOrder();

    const listRes = await request(app)
      .get("/api/v1/orders")
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.orders.length, 1);

    const forbidden = await request(app)
      .get(`/api/v1/orders/${order._id}`)
      .set("Authorization", `Bearer ${otherToken}`);
    assert.equal(forbidden.status, 403);

    const invRes = await request(app)
      .get(`/api/v1/orders/${order._id}/invoice`)
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(invRes.status, 200);
    assert.equal(invRes.body.data.invoice.items[0].hallmark.huid, "HUID77");
    assert.equal(invRes.body.data.invoice.pricing.gst.totalGst, 2160);
  });

  it("enforces admin status transitions, tracking updates, and audit logs", async () => {
    const { order } = seedOrder();

    // Invalid transition confirmed -> delivered directly
    const badTrans = await request(app)
      .patch(`/api/v1/orders/${order._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "delivered" });
    assert.equal(badTrans.status, 400);

    // Valid: confirmed -> shipped -> delivered
    const shipRes = await request(app)
      .patch(`/api/v1/orders/${order._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        status: "shipped",
        tracking: { carrier: "BlueDart", trackingNumber: "BD12345" },
      });
    assert.equal(shipRes.status, 200);
    assert.equal(shipRes.body.data.order.tracking.trackingNumber, "BD12345");
    assert.equal(auditLogsStore.length, 1);

    const trackRes = await request(app)
      .get(`/api/v1/orders/${order._id}/tracking`)
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(trackRes.status, 200);
    assert.equal(trackRes.body.data.status, "shipped");
  });

  it("handles customer cancellation with stock release and refund status", async () => {
    const { order, product } = seedOrder();

    const cancelRes = await request(app)
      .post(`/api/v1/orders/${order._id}/cancel`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ reason: "Changed mind" });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.order.status, "cancelled");
    assert.equal(cancelRes.body.data.order.refundStatus, "pending");
    assert.equal(product.stock, 5);
    assert.equal(auditLogsStore.length, 1);
  });

  it("enforces 15-day return window and lifetime exchange with admin valuation", async () => {
    const { order } = seedOrder({
      status: "delivered",
      deliveredAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
    });

    // 20 days old -> return rejected
    const expiredRet = await request(app)
      .post(`/api/v1/orders/${order._id}/return`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ reason: "Size issue" });
    assert.equal(expiredRet.status, 400);

    // Lifetime exchange still allowed!
    const exRes = await request(app)
      .post(`/api/v1/orders/${order._id}/exchange`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ reason: "Upgrade to new design" });
    assert.equal(exRes.status, 201);
    const exchangeId = exRes.body.data.exchangeRequest._id;

    const valRes = await request(app)
      .patch(`/api/v1/orders/exchanges/${exchangeId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        status: "valued",
        valuation: { metalRatePerGram: 7200, netWeightGrams: 10, exchangeValue: 72000 },
      });
    assert.equal(valRes.status, 200);
    assert.equal(valRes.body.data.exchangeRequest.valuation.exchangeValue, 72000);

    // Within 15 days -> return allowed & admin processes refund
    order.deliveredAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000);
    const retRes = await request(app)
      .post(`/api/v1/orders/${order._id}/return`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ reason: "Clasp issue" });
    assert.equal(retRes.status, 201);
    const returnId = retRes.body.data.returnRequest._id;

    // Simulate a captured Razorpay payment for this order.
    const capturedPayment = new Payment({
      _id: new mongoose.Types.ObjectId(),
      order: order._id,
      user: customerUser._id,
      razorpayOrderId: `order_rzp_${order._id}`,
      razorpayPaymentId: `pay_test_${order._id}`,
      amount: order.pricing.total,
      amountInPaise: Math.round(order.pricing.total * 100),
      status: "captured",
    });
    paymentsStore.push(capturedPayment);

    const procRet = await request(app)
      .patch(`/api/v1/orders/returns/${returnId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "refunded", refundStatus: "completed" });
    assert.equal(procRet.status, 200);
    assert.equal(procRet.body.data.returnRequest.refundStatus, "initiated");
    assert.equal(
      procRet.body.data.returnRequest.razorpayRefundId,
      "rfnd_test_123"
    );
    assert.equal(order.refundStatus, "initiated");
    assert.equal(order.paymentStatus, "paid");
    assert.equal(capturedPayment.refundStatus, "initiated");
    assert.equal(capturedPayment.razorpayRefundId, "rfnd_test_123");
  });
});
