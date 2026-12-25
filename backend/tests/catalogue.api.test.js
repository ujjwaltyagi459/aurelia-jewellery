import { describe, it, before, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-32-chars-minimum-ok";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-32-chars-minimum-ok";

const { default: app } = await import("../src/app.js");
const { User } = await import("../src/models/User.js");
const { Category } = await import("../src/models/Category.js");
const { Product } = await import("../src/models/Product.js");
const { generateAccessToken } = await import("../src/utils/token.js");

describe("Phase 3 Product Catalogue API Tests", () => {
  let categoriesStore = [];
  let productsStore = [];
  let adminUser;
  let customerUser;
  let adminToken;
  let customerToken;

  const matchesQuery = (doc, query = {}) => {
    for (const [key, val] of Object.entries(query)) {
      if (key === "$or") {
        const ok = val.some((clause) => matchesQuery(doc, clause));
        if (!ok) return false;
        continue;
      }
      if (key === "_id" && val?.$ne) {
        if (String(doc._id) === String(val.$ne)) return false;
        continue;
      }
      if (key === "hallmark.isBisHallmarked") {
        if (Boolean(doc.hallmark?.isBisHallmarked) !== val) return false;
        continue;
      }
      if (key === "weights.netWeightGrams") {
        const w = doc.weights?.netWeightGrams ?? 0;
        if (val.$gte !== undefined && w < val.$gte) return false;
        if (val.$lte !== undefined && w > val.$lte) return false;
        continue;
      }
      if (key === "stock" && val?.$gt !== undefined) {
        if (!(doc.stock > val.$gt)) return false;
        continue;
      }
      if (val instanceof RegExp) {
        if (!val.test(String(doc[key] || ""))) return false;
        continue;
      }
      if (String(doc[key]) !== String(val)) return false;
    }
    return true;
  };

  const sortDocs = (docs, sortObj = {}) => {
    const entries = Object.entries(sortObj);
    if (entries.length === 0) return docs;
    return [...docs].sort((a, b) => {
      for (const [field, dir] of entries) {
        const getVal = (obj) =>
          field.split(".").reduce((acc, k) => (acc ? acc[k] : undefined), obj);
        const av = getVal(a);
        const bv = getVal(b);
        if (av < bv) return -1 * dir;
        if (av > bv) return 1 * dir;
      }
      return 0;
    });
  };

  const setupMocks = () => {
    mock.method(User, "findById", async (id) => {
      if (String(id) === String(adminUser._id)) return adminUser;
      if (String(id) === String(customerUser._id)) return customerUser;
      return null;
    });

    mock.method(Category.prototype, "save", async function saveCat() {
      const now = new Date();
      if (!this.createdAt) this.createdAt = now;
      this.updatedAt = now;
      const idx = categoriesStore.findIndex((c) => c._id.equals(this._id));
      if (idx === -1) categoriesStore.push(this);
      else categoriesStore[idx] = this;
      return this;
    });

    mock.method(Category, "find", (query = {}) => ({
      sort: async (sortObj) =>
        sortDocs(
          categoriesStore.filter((c) => matchesQuery(c, query)),
          sortObj
        ),
    }));

    mock.method(Category, "findOne", async (query = {}) =>
      categoriesStore.find((c) => matchesQuery(c, query)) || null
    );

    mock.method(Category, "findById", async (id) =>
      categoriesStore.find((c) => String(c._id) === String(id)) || null
    );

    mock.method(Category, "exists", async (query = {}) => {
      const found = categoriesStore.find((c) => matchesQuery(c, query));
      return found ? { _id: found._id } : null;
    });

    mock.method(Category, "findByIdAndDelete", async (id) => {
      const idx = categoriesStore.findIndex((c) => String(c._id) === String(id));
      if (idx === -1) return null;
      const [removed] = categoriesStore.splice(idx, 1);
      return removed;
    });

    mock.method(Product.prototype, "save", async function saveProd() {
      const now = new Date();
      if (!this.createdAt) this.createdAt = now;
      this.updatedAt = now;
      const idx = productsStore.findIndex((p) => p._id.equals(this._id));
      if (idx === -1) productsStore.push(this);
      else productsStore[idx] = this;
      return this;
    });

    mock.method(Product, "find", (query = {}) => {
      let sortObj = {};
      let skipN = 0;
      let limitN = 50;
      const chain = {
        populate: () => chain,
        sort: (s) => {
          sortObj = s;
          return chain;
        },
        skip: (n) => {
          skipN = n;
          return chain;
        },
        limit: async (n) => {
          limitN = n;
          const matched = sortDocs(
            productsStore.filter((p) => matchesQuery(p, query)),
            sortObj
          );
          return matched.slice(skipN, skipN + limitN);
        },
      };
      return chain;
    });

    mock.method(Product, "countDocuments", async (query = {}) =>
      productsStore.filter((p) => matchesQuery(p, query)).length
    );

    mock.method(Product, "findOne", (query = {}) => {
      const exec = async () =>
        productsStore.find((p) => matchesQuery(p, query)) || null;
      return {
        populate: () => exec(),
        then: (resolve, reject) => exec().then(resolve, reject),
      };
    });

    mock.method(Product, "findById", async (id) =>
      productsStore.find((p) => String(p._id) === String(id)) || null
    );

    mock.method(Product, "exists", async (query = {}) => {
      const found = productsStore.find((p) => matchesQuery(p, query));
      return found ? { _id: found._id } : null;
    });

    mock.method(Product, "findByIdAndDelete", async (id) => {
      const idx = productsStore.findIndex((p) => String(p._id) === String(id));
      if (idx === -1) return null;
      const [removed] = productsStore.splice(idx, 1);
      return removed;
    });
  };

  before(() => {
    adminUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Admin User",
      email: "admin@aurelia.com",
      passwordHash: "hashed",
      role: "admin",
    });
    customerUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Customer User",
      email: "customer@aurelia.com",
      passwordHash: "hashed",
      role: "customer",
    });
    adminToken = generateAccessToken(adminUser);
    customerToken = generateAccessToken(customerUser);
    setupMocks();
  });

  afterEach(() => {
    categoriesStore = [];
    productsStore = [];
    mock.restoreAll();
    setupMocks();
  });

  it("enforces admin-only category CRUD, prevents duplicate slugs, and blocks deletion when products exist", async () => {
    const unauth = await request(app)
      .post("/api/v1/categories")
      .send({ name: "Rings" });
    assert.equal(unauth.status, 401);

    const forbidden = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ name: "Rings" });
    assert.equal(forbidden.status, 403);

    const createRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Gold Rings", description: "22K & 18K rings" });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.category.slug, "gold-rings");
    const catId = createRes.body.data.category._id;

    // Duplicate slug
    const dupRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Gold Rings" });
    assert.equal(dupRes.status, 409);

    // Public list & get by slug
    const listRes = await request(app).get("/api/v1/categories");
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.categories.length, 1);

    const getRes = await request(app).get("/api/v1/categories/gold-rings");
    assert.equal(getRes.status, 200);
    assert.equal(getRes.body.data.category.name, "Gold Rings");

    // Admin update
    const patchRes = await request(app)
      .patch(`/api/v1/categories/${catId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Bridal Rings" });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.category.name, "Bridal Rings");

    // Create product in category -> delete category should fail with 409
    await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        sku: "AUR-RNG-001",
        name: "Kundan Solitaire Ring",
        category: catId,
        metal: "gold",
        purity: "22K",
        weights: { grossWeightGrams: 5.5, netWeightGrams: 5.0 },
        makingCharges: { type: "per_gram", value: 650 },
        stock: 4,
      });

    const delBlocked = await request(app)
      .delete(`/api/v1/categories/${catId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delBlocked.status, 409);
  });

  it("creates, updates, deletes products (admin-only) and validates weights and duplicates", async () => {
    const catRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Necklaces" });
    const catId = catRes.body.data.category._id;

    // Customer cannot create product
    const forbidden = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        sku: "AUR-NCK-001",
        name: "Temple Haar",
        category: catId,
        metal: "gold",
        purity: "22K",
        weights: { grossWeightGrams: 25, netWeightGrams: 24 },
        makingCharges: { type: "percentage", value: 12 },
      });
    assert.equal(forbidden.status, 403);

    // Net weight > gross weight -> 422
    const badWeights = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        sku: "AUR-NCK-001",
        name: "Temple Haar",
        category: catId,
        metal: "gold",
        purity: "22K",
        weights: { grossWeightGrams: 10, netWeightGrams: 12 },
        makingCharges: { type: "flat", value: 5000 },
      });
    assert.equal(badWeights.status, 422);

    const createRes = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        sku: "AUR-NCK-001",
        name: "Temple Haar Necklace",
        category: catId,
        metal: "gold",
        purity: "22K",
        weights: { grossWeightGrams: 26.5, netWeightGrams: 25.0, stoneWeightGrams: 1.5 },
        makingCharges: { type: "per_gram", value: 750 },
        stones: [{ name: "Ruby", carat: 1.2, count: 6 }],
        hallmark: { isBisHallmarked: true, huid: "AB1234", bisLicenseNumber: "BIS-99" },
        images: [{ url: "https://cdn.example.com/haar.jpg", isPrimary: true }],
        variants: [{ sku: "AUR-NCK-001-18", label: "18 inches", stock: 2 }],
        stock: 2,
        status: "active",
      });
    assert.equal(createRes.status, 201);
    const prodId = createRes.body.data.product._id;
    assert.equal(createRes.body.data.product.slug, "temple-haar-necklace");
    assert.equal(createRes.body.data.product.hallmark.huid, "AB1234");

    // Duplicate SKU -> 409
    const dupSku = await request(app)
      .post("/api/v1/products")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        sku: "AUR-NCK-001",
        name: "Another Necklace",
        category: catId,
        metal: "gold",
        purity: "22K",
        weights: { grossWeightGrams: 20, netWeightGrams: 20 },
        makingCharges: { type: "flat", value: 2000 },
      });
    assert.equal(dupSku.status, 409);

    // Admin update
    const patchRes = await request(app)
      .patch(`/api/v1/products/${prodId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ stock: 5 });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.body.data.product.stock, 5);

    // Admin delete
    const delRes = await request(app)
      .delete(`/api/v1/products/${prodId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delRes.status, 200);
  });

  it("never exposes inactive products publicly and supports search, filters, sorting, pagination, and slug lookup", async () => {
    const catRes = await request(app)
      .post("/api/v1/categories")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ name: "Bangles" });
    const catId = catRes.body.data.category._id;

    const payloads = [
      {
        sku: "AUR-BNG-001",
        name: "Royal Gold Kada",
        category: catId,
        metal: "gold",
        purity: "22K",
        weights: { grossWeightGrams: 18, netWeightGrams: 18 },
        makingCharges: { type: "per_gram", value: 600 },
        hallmark: { isBisHallmarked: true, huid: "HUID01" },
        stock: 3,
        status: "active",
      },
      {
        sku: "AUR-BNG-002",
        name: "Diamond Platinum Bracelet",
        category: catId,
        metal: "platinum",
        purity: "950",
        weights: { grossWeightGrams: 12, netWeightGrams: 11 },
        makingCharges: { type: "flat", value: 8000 },
        hallmark: { isBisHallmarked: false },
        stock: 0,
        status: "active",
      },
      {
        sku: "AUR-BNG-003",
        name: "Hidden Inactive Bangle",
        category: catId,
        metal: "gold",
        purity: "22K",
        weights: { grossWeightGrams: 15, netWeightGrams: 15 },
        makingCharges: { type: "flat", value: 3000 },
        stock: 10,
        status: "inactive",
      },
    ];

    for (const p of payloads) {
      await request(app)
        .post("/api/v1/products")
        .set("Authorization", `Bearer ${adminToken}`)
        .send(p);
    }

    // Public list ignores ?status=inactive and returns only 2 active products
    const publicList = await request(app).get(
      "/api/v1/products?status=inactive&sort=weight_asc&page=1&limit=10"
    );
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.data.pagination.total, 2);
    assert.equal(publicList.body.data.products[0].sku, "AUR-BNG-002");

    // Search + filter
    const filtered = await request(app).get(
      "/api/v1/products?q=Kada&metal=gold&isBisHallmarked=true&inStock=true"
    );
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.data.products.length, 1);
    assert.equal(filtered.body.data.products[0].slug, "royal-gold-kada");

    // Public slug lookup for active works, inactive returns 404
    const activeSlug = await request(app).get("/api/v1/products/royal-gold-kada");
    assert.equal(activeSlug.status, 200);

    const inactiveSlug = await request(app).get(
      "/api/v1/products/hidden-inactive-bangle"
    );
    assert.equal(inactiveSlug.status, 404);

    // Admin list sees all 3
    const adminList = await request(app)
      .get("/api/v1/products/admin")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.data.pagination.total, 3);
  });

  it("verifies Category and Product Mongoose schema validation", () => {
    const badCat = new Category({ name: "X" });
    const catErr = badCat.validateSync();
    assert.ok(catErr.errors.name);
    assert.ok(catErr.errors.slug);

    const badProd = new Product({ name: "Ring" });
    const prodErr = badProd.validateSync();
    assert.ok(prodErr.errors.sku);
    assert.ok(prodErr.errors.slug);
    assert.ok(prodErr.errors.category);
    assert.ok(prodErr.errors.metal);
    assert.ok(prodErr.errors.purity);
  });
});
