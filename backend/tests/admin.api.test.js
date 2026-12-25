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
const { AuditLog } = await import("../src/models/AuditLog.js");
const { generateAccessToken } = await import("../src/utils/token.js");

describe("Phase 8 Admin API Tests", () => {
  let adminUser;
  let customerUser;
  let targetUser;
  let adminToken;
  let customerToken;
  let usersStore = [];
  let productsStore = [];
  let auditLogsStore = [];

  const makeQuery = (data) => {
    const query = {
      select() { return query; },
      sort() { return query; },
      skip() { return query; },
      limit() { return query; },
      populate() { return query; },
      lean: async () => data,
    };
    return query;
  };

  const setupMocks = () => {
    mock.method(User, "findById", (id) => {
      const user = usersStore.find((u) => String(u._id) === String(id)) || null;
      return {
        select() { return this; },
        lean: async () => user,
        then(resolve, reject) {
          return Promise.resolve(user).then(resolve, reject);
        },
      };
    });

    mock.method(User, "find", (filter = {}) => {
      let result = [...usersStore];

      if (filter.role) {
        result = result.filter((u) => u.role === filter.role);
      }
      if (filter.isActive !== undefined) {
        result = result.filter((u) => u.isActive === filter.isActive);
      }
      if (filter.$or) {
        const regexes = filter.$or.map((condition) =>
          new RegExp(condition.name?.$regex || condition.email?.$regex || condition.phone?.$regex || "", "i")
        );
        result = result.filter((u) =>
          regexes.some((regex) =>
            regex.test(u.name || "") ||
            regex.test(u.email || "") ||
            regex.test(u.phone || "")
          )
        );
      }

      return makeQuery(result);
    });

    mock.method(User, "countDocuments", async (filter = {}) => {
      return usersStore.filter((u) => {
        if (filter.role && u.role !== filter.role) return false;
        if (filter.isActive !== undefined && u.isActive !== filter.isActive) return false;
        return true;
      }).length;
    });

    mock.method(User.prototype, "save", async function saveUser() {
      const index = usersStore.findIndex((u) => String(u._id) === String(this._id));
      if (index === -1) usersStore.push(this);
      else usersStore[index] = this;
      return this;
    });

    mock.method(Order, "countDocuments", async () => 12);

    mock.method(Order, "aggregate", async (pipeline) => {
      if (pipeline.some((stage) => stage.$facet)) {
        return [{
          summary: [{ revenue: 150000, paidOrders: 3 }],
          dailySales: [{ date: "2026-12-01", revenue: 50000, orders: 1 }],
          topSellingProducts: [{
            sku: "AUR-001",
            name: "Gold Ring",
            unitsSold: 2,
            revenue: 50000,
          }],
        }];
      }

      if (pipeline[0]?.$match?.paymentStatus === "paid") {
        return [{ revenue: 150000, paidOrders: 3 }];
      }

      return [
        { _id: "pending", count: 4 },
        { _id: "confirmed", count: 5 },
        { _id: "delivered", count: 3 },
      ];
    });

    mock.method(Product, "countDocuments", async (filter = {}) => {
      return productsStore.filter((p) => {
        if (filter.status && p.status !== filter.status) return false;
        if (filter.stock?.$lte !== undefined && p.stock > filter.stock.$lte) return false;
        return true;
      }).length;
    });

    mock.method(Product, "find", (filter = {}) => {
      const result = productsStore.filter((p) => {
        if (filter.status && p.status !== filter.status) return false;
        if (filter.stock?.$lte !== undefined && p.stock > filter.stock.$lte) return false;
        return true;
      });
      return makeQuery(result);
    });

    mock.method(Product, "findById", async (id) =>
      productsStore.find((p) => String(p._id) === String(id)) || null
    );

    mock.method(Product.prototype, "save", async function saveProduct() {
      const index = productsStore.findIndex((p) => String(p._id) === String(this._id));
      if (index === -1) productsStore.push(this);
      else productsStore[index] = this;
      return this;
    });

    mock.method(AuditLog, "find", (filter = {}) => {
      const result = auditLogsStore.filter((log) => {
        if (filter.entityType && log.entityType !== filter.entityType) return false;
        if (filter.action && log.action !== filter.action) return false;
        if (filter.entityId && String(log.entityId) !== String(filter.entityId)) return false;
        return true;
      });
      return makeQuery(result);
    });

    mock.method(AuditLog, "countDocuments", async (filter = {}) => {
      return auditLogsStore.filter((log) => {
        if (filter.entityType && log.entityType !== filter.entityType) return false;
        if (filter.action && log.action !== filter.action) return false;
        if (filter.entityId && String(log.entityId) !== String(filter.entityId)) return false;
        return true;
      }).length;
    });

    mock.method(AuditLog.prototype, "save", async function saveAuditLog() {
      auditLogsStore.push(this);
      return this;
    });
  };

  const seedProduct = (overrides = {}) => {
    const product = new Product({
      _id: new mongoose.Types.ObjectId(),
      sku: "AUR-TEST-001",
      name: "Gold Ring",
      slug: `gold-ring-${new mongoose.Types.ObjectId()}`,
      category: new mongoose.Types.ObjectId(),
      metal: "gold",
      purity: "22K",
      weights: { grossWeightGrams: 10, netWeightGrams: 9.5 },
      makingCharges: { type: "flat", value: 2000 },
      stock: 3,
      status: "active",
      ...overrides,
    });
    productsStore.push(product);
    return product;
  };

  before(() => {
    adminUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Admin User",
      email: "admin@aurelia.test",
      passwordHash: "test-hash",
      role: "admin",
      isActive: true,
    });

    customerUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Customer User",
      email: "customer@aurelia.test",
      passwordHash: "test-hash",
      role: "customer",
      isActive: true,
    });

    targetUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Target Customer",
      email: "target@aurelia.test",
      phone: "9876543210",
      passwordHash: "secret-hash",
      role: "customer",
      isActive: true,
    });

    usersStore = [adminUser, customerUser, targetUser];

    adminToken = generateAccessToken(adminUser);
    customerToken = generateAccessToken(customerUser);

    setupMocks();
  });

  afterEach(() => {
    usersStore = [adminUser, customerUser, targetUser];
    productsStore = [];
    auditLogsStore = [];
    mock.restoreAll();
    setupMocks();
  });

  it("blocks unauthenticated and non-admin users from admin APIs", async () => {
    const noAuth = await request(app).get("/api/v1/admin/dashboard");
    assert.equal(noAuth.status, 401);

    const customerRes = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${customerToken}`);

    assert.equal(customerRes.status, 403);
  });

  it("returns dashboard overview, order breakdown and low-stock products", async () => {
    seedProduct({ stock: 2 });
    seedProduct({ stock: 4, sku: "AUR-TEST-002" });

    const res = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.overview.totalOrders, 12);
    assert.equal(res.body.data.overview.paidOrders, 3);
    assert.equal(res.body.data.overview.revenue, 150000);
    assert.equal(res.body.data.overview.totalCustomers, 2);
    assert.equal(res.body.data.overview.totalProducts, 2);
    assert.equal(res.body.data.overview.lowStockCount, 2);
    assert.equal(res.body.data.orderStatusBreakdown.pending, 4);
    assert.equal(res.body.data.lowStockProducts.length, 2);
  });

  it("validates sales report dates and returns report summaries", async () => {
    const invalid = await request(app)
      .get("/api/v1/admin/reports/sales?from=2026-13-40&to=2026-12-31")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(invalid.status, 400);

    const reversed = await request(app)
      .get("/api/v1/admin/reports/sales?from=2026-12-31&to=2026-12-01")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(reversed.status, 400);

    const valid = await request(app)
      .get("/api/v1/admin/reports/sales?from=2026-12-01&to=2026-12-31")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(valid.status, 200);
    assert.equal(valid.body.data.summary.revenue, 150000);
    assert.equal(valid.body.data.summary.paidOrders, 3);
    assert.equal(valid.body.data.summary.averageOrderValue, 50000);
    assert.equal(valid.body.data.dailySales.length, 1);
    assert.equal(valid.body.data.topSellingProducts[0].sku, "AUR-001");
  });

  it("lists users with pagination, role and status filters", async () => {
    const res = await request(app)
      .get("/api/v1/admin/users?role=customer&status=active&page=1&limit=10")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.pagination.total, 2);
    assert.equal(res.body.data.pagination.page, 1);
    assert.equal(res.body.data.users.length, 2);
    assert.equal(res.body.data.users.some((u) => "passwordHash" in u), false);
  });

  it("rejects invalid user filters and invalid user IDs", async () => {
    const invalidRole = await request(app)
      .get("/api/v1/admin/users?role=superadmin")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(invalidRole.status, 400);

    const invalidStatus = await request(app)
      .get("/api/v1/admin/users?status=blocked")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(invalidStatus.status, 400);

    const invalidId = await request(app)
      .get("/api/v1/admin/users/not-an-object-id")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(invalidId.status, 400);
  });

  it("returns a user by ID and handles missing users", async () => {
    const res = await request(app)
      .get(`/api/v1/admin/users/${targetUser._id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.email, targetUser.email);
    assert.equal("passwordHash" in res.body.data.user, false);

    const missing = await request(app)
      .get(`/api/v1/admin/users/${new mongoose.Types.ObjectId()}`)
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(missing.status, 404);
  });

  it("updates customer activation status and protects admin accounts", async () => {
    const res = await request(app)
      .patch(`/api/v1/admin/users/${targetUser._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.isActive, false);
    assert.equal(targetUser.isActive, false);

    const selfUpdate = await request(app)
      .patch(`/api/v1/admin/users/${adminUser._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });

    assert.equal(selfUpdate.status, 400);

    const invalidBody = await request(app)
      .patch(`/api/v1/admin/users/${targetUser._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: "false" });

    assert.equal(invalidBody.status, 400);

    const adminTarget = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Second Admin",
      email: "second-admin@aurelia.test",
      passwordHash: "test-hash",
      role: "admin",
      isActive: true,
    });
    usersStore.push(adminTarget);

    const forbidden = await request(app)
      .patch(`/api/v1/admin/users/${adminTarget._id}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: false });

    assert.equal(forbidden.status, 403);
  });

  it("lists low-stock products and validates threshold", async () => {
    seedProduct({ stock: 2 });
    seedProduct({ stock: 8, sku: "AUR-TEST-008" });

    const res = await request(app)
      .get("/api/v1/admin/inventory/low-stock?threshold=5")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.threshold, 5);
    assert.equal(res.body.data.products.length, 1);
    assert.equal(res.body.data.products[0].stock, 2);

    const invalid = await request(app)
      .get("/api/v1/admin/inventory/low-stock?threshold=1001")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(invalid.status, 400);
  });

  it("adjusts product stock and creates an audit log", async () => {
    const product = seedProduct({ stock: 5 });

    const res = await request(app)
      .patch(`/api/v1/admin/inventory/${product._id}/stock`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        quantityChange: 3,
        reason: "New inventory received",
      });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.stock, 8);
    assert.equal(product.stock, 8);
    assert.equal(auditLogsStore.length, 1);
    assert.equal(auditLogsStore[0].action, "inventory.stock_adjusted");
    assert.equal(auditLogsStore[0].before.stock, 5);
    assert.equal(auditLogsStore[0].after.stock, 8);
  });

  it("rejects invalid and negative stock adjustments", async () => {
    const product = seedProduct({ stock: 2 });

    const negative = await request(app)
      .patch(`/api/v1/admin/inventory/${product._id}/stock`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        quantityChange: -5,
        reason: "Invalid stock reduction",
      });

    assert.equal(negative.status, 400);
    assert.equal(product.stock, 2);

    const zero = await request(app)
      .patch(`/api/v1/admin/inventory/${product._id}/stock`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        quantityChange: 0,
        reason: "Zero adjustment",
      });

    assert.equal(zero.status, 400);

    const invalidReason = await request(app)
      .patch(`/api/v1/admin/inventory/${product._id}/stock`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        quantityChange: 1,
        reason: " ",
      });

    assert.equal(invalidReason.status, 400);
  });

  it("returns inventory audit logs and validates product filter", async () => {
    const product = seedProduct();

    auditLogsStore.push({
      _id: new mongoose.Types.ObjectId(),
      actor: adminUser._id,
      action: "inventory.stock_adjusted",
      entityType: "Product",
      entityId: product._id,
      before: { stock: 2 },
      after: { stock: 5 },
      createdAt: new Date(),
    });

    const res = await request(app)
      .get("/api/v1/admin/inventory/audit-logs")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.logs.length, 1);
    assert.equal(res.body.data.pagination.total, 1);

    const invalid = await request(app)
      .get("/api/v1/admin/inventory/audit-logs?productId=invalid")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(invalid.status, 400);
  });
});