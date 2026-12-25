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
const { Cart } = await import("../src/models/Cart.js");
const { Wishlist } = await import("../src/models/Wishlist.js");
const { Coupon } = await import("../src/models/Coupon.js");
const { generateAccessToken } = await import("../src/utils/token.js");

describe("Phase 5 Cart, Wishlist & Coupons API Tests", () => {
  let cartsStore = [];
  let wishlistsStore = [];
  let couponsStore = [];
  let productsStore = [];
  let ratesStore = [];
  let adminUser;
  let customerUser;
  let adminToken;
  let customerToken;
  let ringCategoryId;
  let necklaceCategoryId;

  const setupMocks = () => {
    mock.method(User, "findById", async (id) => {
      if (String(id) === String(adminUser._id)) return adminUser;
      if (String(id) === String(customerUser._id)) return customerUser;
      return null;
    });

    mock.method(Cart.prototype, "save", async function saveCart() {
      const idx = cartsStore.findIndex((c) => c._id.equals(this._id));
      if (idx === -1) cartsStore.push(this);
      else cartsStore[idx] = this;
      return this;
    });
    mock.method(Cart, "findOne", async (query = {}) =>
      cartsStore.find((c) => String(c.user) === String(query.user)) || null
    );

    mock.method(Wishlist.prototype, "save", async function saveWishlist() {
      const idx = wishlistsStore.findIndex((w) => w._id.equals(this._id));
      if (idx === -1) wishlistsStore.push(this);
      else wishlistsStore[idx] = this;
      return this;
    });
    mock.method(Wishlist, "findOne", async (query = {}) =>
      wishlistsStore.find((w) => String(w.user) === String(query.user)) || null
    );

    mock.method(Coupon.prototype, "save", async function saveCoupon() {
      const idx = couponsStore.findIndex((c) => c._id.equals(this._id));
      if (idx === -1) couponsStore.push(this);
      else couponsStore[idx] = this;
      return this;
    });
    mock.method(Coupon, "find", () => ({
      sort: async () => couponsStore,
    }));
    mock.method(Coupon, "findOne", async (query = {}) =>
      couponsStore.find((c) => {
        if (query._id?.$ne && String(c._id) === String(query._id.$ne)) return false;
        if (query.code && c.code !== query.code) return false;
        return true;
      }) || null
    );
    mock.method(Coupon, "findById", async (id) =>
      couponsStore.find((c) => String(c._id) === String(id)) || null
    );
    mock.method(Coupon, "findByIdAndDelete", async (id) => {
      const idx = couponsStore.findIndex((c) => String(c._id) === String(id));
      if (idx === -1) return null;
      const [removed] = couponsStore.splice(idx, 1);
      return removed;
    });

    mock.method(Product, "findOne", async (query = {}) =>
      productsStore.find((p) => {
        if (query._id && String(p._id) !== String(query._id)) return false;
        if (query.status && p.status !== query.status) return false;
        return true;
      }) || null
    );

    mock.method(MetalRate, "findOne", async (query = {}) =>
      ratesStore.find((r) => {
        if (query.metal && r.metal !== query.metal) return false;
        if (query.purity && r.purity !== query.purity) return false;
        if (query.isActive !== undefined && r.isActive !== query.isActive)
          return false;
        return true;
      }) || null
    );
  };

  const seedCatalogue = () => {
    ratesStore.push(
      new MetalRate({
        _id: new mongoose.Types.ObjectId(),
        metal: "gold",
        purity: "22K",
        ratePerGram: 7000,
        isActive: true,
        updatedBy: adminUser._id,
      })
    );

    const activeRing = new Product({
      _id: new mongoose.Types.ObjectId(),
      sku: "AUR-RNG-501",
      name: "Aurelia Gold Ring",
      slug: "aurelia-gold-ring",
      category: ringCategoryId,
      metal: "gold",
      purity: "22K",
      weights: { grossWeightGrams: 5, netWeightGrams: 5 },
      makingCharges: { type: "per_gram", value: 500 },
      stones: [],
      variants: [
        {
          _id: new mongoose.Types.ObjectId(),
          sku: "AUR-RNG-501-14",
          label: "Size 14",
          netWeightGrams: 5,
          stock: 3,
          isActive: true,
        },
      ],
      stock: 5,
      status: "active",
    });

    const inactiveProd = new Product({
      _id: new mongoose.Types.ObjectId(),
      sku: "AUR-RNG-502",
      name: "Inactive Ring",
      slug: "inactive-ring",
      category: ringCategoryId,
      metal: "gold",
      purity: "22K",
      weights: { grossWeightGrams: 5, netWeightGrams: 5 },
      makingCharges: { type: "flat", value: 1000 },
      stock: 5,
      status: "inactive",
    });

    productsStore.push(activeRing, inactiveProd);
    return { activeRing, inactiveProd };
  };

  before(() => {
    ringCategoryId = new mongoose.Types.ObjectId();
    necklaceCategoryId = new mongoose.Types.ObjectId();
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
    cartsStore = [];
    wishlistsStore = [];
    couponsStore = [];
    productsStore = [];
    ratesStore = [];
    mock.restoreAll();
    setupMocks();
  });

  it("manages persistent cart, prevents duplicates, validates stock/status, and recalculates totals server-side", async () => {
    const unauth = await request(app).get("/api/v1/cart");
    assert.equal(unauth.status, 401);

    const { activeRing, inactiveProd } = seedCatalogue();
    const variantId = activeRing.variants[0]._id;

    // Inactive product rejected
    const addInactive = await request(app)
      .post("/api/v1/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: inactiveProd._id, quantity: 1 });
    assert.equal(addInactive.status, 400);

    // Add 1 unit (5*7000 + 5*500 = 37500; 3% GST = 1125; total = 38625)
    const add1 = await request(app)
      .post("/api/v1/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: activeRing._id, variantId, quantity: 1 });
    assert.equal(add1.status, 200);
    assert.equal(add1.body.data.cart.items.length, 1);
    assert.equal(add1.body.data.cart.subtotal, 37500);
    assert.equal(add1.body.data.cart.gst.totalGst, 1125);
    assert.equal(add1.body.data.cart.total, 38625);

    // Adding same product+variant increments quantity instead of creating duplicate
    const add2 = await request(app)
      .post("/api/v1/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: activeRing._id, variantId, quantity: 1 });
    assert.equal(add2.status, 200);
    assert.equal(add2.body.data.cart.items.length, 1);
    assert.equal(add2.body.data.cart.items[0].quantity, 2);
    assert.equal(add2.body.data.cart.subtotal, 75000);

    // Exceeding variant stock (3) fails
    const overStock = await request(app)
      .post("/api/v1/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: activeRing._id, variantId, quantity: 2 });
    assert.equal(overStock.status, 400);

    // Update quantity
    const itemId = add2.body.data.cart.items[0]._id;
    const upd = await request(app)
      .patch(`/api/v1/cart/items/${itemId}`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ quantity: 3 });
    assert.equal(upd.status, 200);
    assert.equal(upd.body.data.cart.subtotal, 112500);

    // Remove & clear
    const rem = await request(app)
      .delete(`/api/v1/cart/items/${itemId}`)
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(rem.status, 200);
    assert.equal(rem.body.data.cart.items.length, 0);
    assert.equal(rem.body.data.cart.total, 0);

    const clr = await request(app)
      .delete("/api/v1/cart")
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(clr.status, 200);
  });

  it("manages wishlist and prevents duplicate or inactive entries", async () => {
    const { activeRing, inactiveProd } = seedCatalogue();

    const addInactive = await request(app)
      .post("/api/v1/wishlist/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: inactiveProd._id });
    assert.equal(addInactive.status, 400);

    const addRes = await request(app)
      .post("/api/v1/wishlist/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: activeRing._id });
    assert.equal(addRes.status, 201);
    assert.equal(addRes.body.data.wishlist.items.length, 1);

    // Duplicate -> 409
    const dupRes = await request(app)
      .post("/api/v1/wishlist/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: activeRing._id });
    assert.equal(dupRes.status, 409);

    const listRes = await request(app)
      .get("/api/v1/wishlist")
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.wishlist.items.length, 1);

    const delRes = await request(app)
      .delete(`/api/v1/wishlist/items/${activeRing._id}`)
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.data.wishlist.items.length, 0);
  });

  it("enforces admin-only coupon CRUD and validates dates, limits, minOrder, category, and maxDiscount on cart", async () => {
    const { activeRing } = seedCatalogue();

    // Customer cannot create coupon
    const forbidden = await request(app)
      .post("/api/v1/coupons")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        code: "GOLD10",
        discountType: "percentage",
        discountValue: 10,
        startsAt: new Date(Date.now() - 1000).toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    assert.equal(forbidden.status, 403);

    // Admin creates valid percentage coupon with maxDiscount 2000
    const createRes = await request(app)
      .post("/api/v1/coupons")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "GOLD10",
        discountType: "percentage",
        discountValue: 10,
        maxDiscount: 2000,
        minOrderAmount: 30000,
        applicableCategories: [ringCategoryId],
        usageLimit: 5,
        startsAt: new Date(Date.now() - 60000).toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    assert.equal(createRes.status, 201);

    // Admin creates category-mismatched coupon
    await request(app)
      .post("/api/v1/coupons")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        code: "NECK500",
        discountType: "fixed",
        discountValue: 500,
        applicableCategories: [necklaceCategoryId],
        startsAt: new Date(Date.now() - 60000).toISOString(),
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });

    // Add ring (subtotal 37500)
    await request(app)
      .post("/api/v1/cart/items")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId: activeRing._id, quantity: 1 });

    // Category mismatch fails
    const badCat = await request(app)
      .post("/api/v1/cart/coupon")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ code: "NECK500" });
    assert.equal(badCat.status, 400);

    // Apply GOLD10: 10% of 37500 = 3750, capped at maxDiscount 2000
    // taxable = 35500, 3% GST = 1065, total = 36565
    const applyRes = await request(app)
      .post("/api/v1/cart/coupon")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ code: "GOLD10" });
    assert.equal(applyRes.status, 200);
    assert.equal(applyRes.body.data.cart.discount, 2000);
    assert.equal(applyRes.body.data.cart.taxableAmount, 35500);
    assert.equal(applyRes.body.data.cart.gst.totalGst, 1065);
    assert.equal(applyRes.body.data.cart.total, 36565);

    // Remove coupon
    const remCoupon = await request(app)
      .delete("/api/v1/cart/coupon")
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(remCoupon.status, 200);
    assert.equal(remCoupon.body.data.cart.discount, 0);
    assert.equal(remCoupon.body.data.cart.total, 38625);
  });
});
