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
const { MetalRate } = await import("../src/models/MetalRate.js");
const { generateAccessToken } = await import("../src/utils/token.js");
const { calculateProductPrice, roundCurrency } = await import(
  "../src/utils/pricing.js"
);

describe("Phase 4 Dynamic Jewellery Pricing Tests", () => {
  let ratesStore = [];
  let productsStore = [];
  let adminUser;
  let customerUser;
  let adminToken;
  let customerToken;

  const setupMocks = () => {
    mock.method(User, "findById", async (id) => {
      if (String(id) === String(adminUser._id)) return adminUser;
      if (String(id) === String(customerUser._id)) return customerUser;
      return null;
    });

    mock.method(MetalRate.prototype, "save", async function saveRate() {
      const idx = ratesStore.findIndex((r) => r._id.equals(this._id));
      if (idx === -1) ratesStore.push(this);
      else ratesStore[idx] = this;
      return this;
    });

    mock.method(MetalRate, "find", (query = {}) => ({
      select: () => ({
        sort: async () =>
          ratesStore.filter((r) => {
            if (query.isActive !== undefined && r.isActive !== query.isActive)
              return false;
            if (query.metal && r.metal !== query.metal) return false;
            if (query.purity && r.purity !== query.purity) return false;
            return true;
          }),
      }),
    }));

    mock.method(MetalRate, "findOne", async (query = {}) =>
      ratesStore.find((r) => {
        if (query.metal && r.metal !== query.metal) return false;
        if (query.purity && r.purity !== query.purity) return false;
        if (query.isActive !== undefined && r.isActive !== query.isActive)
          return false;
        return true;
      }) || null
    );

    mock.method(Product, "findOne", async (query = {}) =>
      productsStore.find((p) => {
        if (query._id && String(p._id) !== String(query._id)) return false;
        if (query.slug && p.slug !== query.slug) return false;
        if (query.status && p.status !== query.status) return false;
        return true;
      }) || null
    );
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
    adminToken = generateAccessToken(adminUser);
    customerToken = generateAccessToken(customerUser);
    setupMocks();
  });

  afterEach(() => {
    ratesStore = [];
    productsStore = [];
    mock.restoreAll();
    setupMocks();
  });

  it("calculates metal cost, stone cost, flat/per-gram/percentage making charges, discount, 3% CGST/SGST & IGST, and shipping", () => {
    const baseProduct = {
      weights: { netWeightGrams: 10 },
      stones: [{ name: "Diamond", price: 5000, count: 2 }],
      makingCharges: { type: "per_gram", value: 600 },
    };

    // 10 * 7000 = 70000; stones = 10000; making = 6000 => subtotal = 86000
    // discount 1000 => taxable = 85000; 3% GST = 2550 (1275 + 1275); shipping = 250 => total = 87800
    const res1 = calculateProductPrice({
      product: baseProduct,
      ratePerGram: 7000,
      discount: { type: "flat", value: 1000 },
      shippingFee: 250,
      gstType: "cgst_sgst",
    });
    assert.equal(res1.breakdown.metalCost, 70000);
    assert.equal(res1.breakdown.stoneCost, 10000);
    assert.equal(res1.breakdown.makingCharges.amount, 6000);
    assert.equal(res1.breakdown.subtotal, 86000);
    assert.equal(res1.breakdown.discount, 1000);
    assert.equal(res1.breakdown.taxableAmount, 85000);
    assert.equal(res1.breakdown.gst.cgst, 1275);
    assert.equal(res1.breakdown.gst.sgst, 1275);
    assert.equal(res1.breakdown.gst.igst, 0);
    assert.equal(res1.breakdown.gst.totalGst, 2550);
    assert.equal(res1.total, 87800);

    // Percentage making charges (10% of 70000 = 7000) + IGST
    const res2 = calculateProductPrice({
      product: { ...baseProduct, makingCharges: { type: "percentage", value: 10 } },
      ratePerGram: 7000,
      gstType: "igst",
    });
    assert.equal(res2.breakdown.makingCharges.amount, 7000);
    assert.equal(res2.breakdown.gst.type, "igst");
    assert.equal(res2.breakdown.gst.cgst, 0);
    assert.equal(res2.breakdown.gst.sgst, 0);
    assert.equal(res2.breakdown.gst.igst, roundCurrency(87000 * 0.03));

    // Flat making charges + odd paise CGST/SGST split
    const res3 = calculateProductPrice({
      product: {
        weights: { netWeightGrams: 1 },
        stones: [],
        makingCharges: { type: "flat", value: 11 },
      },
      ratePerGram: 100,
      gstType: "cgst_sgst",
    });
    // taxable = 111; 3% = 3.33 -> cgst 1.67, sgst 1.66, sum = 3.33
    assert.equal(res3.breakdown.gst.totalGst, 3.33);
    assert.equal(
      roundCurrency(res3.breakdown.gst.cgst + res3.breakdown.gst.sgst),
      3.33
    );
  });

  it("enforces admin-only rate upsert with audit history, validates rates, and serves public live rates & history", async () => {
    const unauth = await request(app)
      .put("/api/v1/rates")
      .send({ metal: "gold", purity: "22K", ratePerGram: 7200 });
    assert.equal(unauth.status, 401);

    const forbidden = await request(app)
      .put("/api/v1/rates")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ metal: "gold", purity: "22K", ratePerGram: 7200 });
    assert.equal(forbidden.status, 403);

    const negativeRate = await request(app)
      .put("/api/v1/rates")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ metal: "gold", purity: "22K", ratePerGram: -100 });
    assert.equal(negativeRate.status, 422);

    const createRes = await request(app)
      .put("/api/v1/rates")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        metal: "gold",
        purity: "22K",
        ratePerGram: 7200,
        source: "IBJA",
        note: "Morning rate",
      });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.rate.ratePerGram, 7200);
    assert.equal(createRes.body.data.rate.history.length, 1);

    const updateRes = await request(app)
      .put("/api/v1/rates")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        metal: "gold",
        purity: "22K",
        ratePerGram: 7250,
        source: "IBJA",
        note: "Afternoon update",
      });
    assert.equal(updateRes.status, 200);
    assert.equal(updateRes.body.data.rate.history.length, 2);

    const liveRes = await request(app).get("/api/v1/rates");
    assert.equal(liveRes.status, 200);
    assert.equal(liveRes.body.data.rates.length, 1);
    assert.equal(liveRes.body.data.rates[0].ratePerGram, 7250);

    const histRes = await request(app).get("/api/v1/rates/gold/22K/history");
    assert.equal(histRes.status, 200);
    assert.equal(histRes.body.data.history.length, 2);
  });

  it("computes server-side product price breakup and rejects inactive products or missing rates", async () => {
    const activeProd = new Product({
      _id: new mongoose.Types.ObjectId(),
      sku: "AUR-RNG-100",
      name: "Classic Gold Band",
      slug: "classic-gold-band",
      category: new mongoose.Types.ObjectId(),
      metal: "gold",
      purity: "22K",
      weights: { grossWeightGrams: 5, netWeightGrams: 5 },
      makingCharges: { type: "per_gram", value: 500 },
      stones: [],
      status: "active",
    });
    const inactiveProd = new Product({
      _id: new mongoose.Types.ObjectId(),
      sku: "AUR-RNG-101",
      name: "Inactive Band",
      slug: "inactive-band",
      category: new mongoose.Types.ObjectId(),
      metal: "gold",
      purity: "22K",
      weights: { grossWeightGrams: 5, netWeightGrams: 5 },
      makingCharges: { type: "per_gram", value: 500 },
      status: "inactive",
    });
    productsStore.push(activeProd, inactiveProd);

    // No rate configured yet -> 404
    const noRate = await request(app)
      .post("/api/v1/pricing/breakup")
      .send({ slug: "classic-gold-band" });
    assert.equal(noRate.status, 404);

    // Configure rate
    await request(app)
      .put("/api/v1/rates")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ metal: "gold", purity: "22K", ratePerGram: 7000 });

    // Inactive product -> 404
    const inactiveRes = await request(app)
      .post("/api/v1/pricing/breakup")
      .send({ slug: "inactive-band" });
    assert.equal(inactiveRes.status, 404);

    // Active product breakup (even if frontend tries to pass fake ratePerGram/total)
    const breakupRes = await request(app)
      .post("/api/v1/pricing/breakup")
      .send({
        slug: "classic-gold-band",
        quantity: 2,
        gstType: "igst",
        ratePerGram: 1, // must be ignored
        total: 1, // must be ignored
      });
    assert.equal(breakupRes.status, 200);
    // 1 unit: 5*7000 + 5*500 = 37500; qty 2 = 75000; 3% IGST = 2250; total = 77250
    assert.equal(breakupRes.body.data.pricing.breakdown.subtotal, 75000);
    assert.equal(breakupRes.body.data.pricing.breakdown.gst.igst, 2250);
    assert.equal(breakupRes.body.data.pricing.total, 77250);
  });

  it("verifies MetalRate Mongoose schema validation", () => {
    const badRate = new MetalRate({ metal: "gold", purity: "22K", ratePerGram: 0 });
    const err = badRate.validateSync();
    assert.ok(err.errors.ratePerGram);
    assert.ok(err.errors.updatedBy);
  });
});
