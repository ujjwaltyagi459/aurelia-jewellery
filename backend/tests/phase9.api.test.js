import { describe, it, before, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-32-chars-minimum-ok";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-32-chars-minimum-ok";

const { default: app } = await import("../src/app.js");
const { User } = await import("../src/models/User.js");
const { Order } = await import("../src/models/Order.js");
const { Product } = await import("../src/models/Product.js");
const { generateAccessToken } = await import("../src/utils/token.js");

describe("Phase 9 Admin Dashboard API Tests", () => {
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

    mock.method(User, "countDocuments", async (query = {}) => {
      return query.role === "customer" ? 12 : 40;
    });

    mock.method(User, "find", () => ({
      select: () => ({
        sort: () => ({
          skip: () => ({
            limit: () => ({
              lean: async () => [
                {
                  _id: new mongoose.Types.ObjectId(),
                  name: "Test Customer",
                  email: "test@example.com",
                  role: "customer",
                  isActive: true,
                },
              ],
            }),
          }),
        }),
      }),
    }));

    mock.method(Order, "countDocuments", async () => 25);

    mock.method(Order, "aggregate", async (pipeline = []) => {
      if (pipeline.some((stage) => stage.$facet)) {
        return [{
          summary: [{ _id: null, revenue: 150000, paidOrders: 10 }],
          dailySales: [
            { date: "2026-12-01", revenue: 50000, orders: 3 },
            { date: "2026-12-02", revenue: 100000, orders: 7 },
          ],
          topSellingProducts: [
            {
              sku: "AU-001",
              name: "Gold Ring",
              unitsSold: 8,
              revenue: 80000,
            },
          ],
        }];
      }

      if (pipeline.some((stage) => stage.$match?.paymentStatus === "paid")) {
        return [{ _id: null, revenue: 250000, paidOrders: 18 }];
      }

      return [
        { _id: "confirmed", count: 10 },
        { _id: "processing", count: 5 },
        { _id: "delivered", count: 10 },
      ];
    });

    mock.method(Product, "countDocuments", async (query = {}) => {
      if (query.stock?.$lte === 5) return 4;
      if (query.status === "active") return 30;
      return 40;
    });

    mock.method(Product, "find", () => ({
      select: () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [
              { name: "Gold Ring", sku: "AU-001", stock: 2 },
              { name: "Diamond Pendant", sku: "AU-002", stock: 4 },
            ],
          }),
        }),
      }),
    }));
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
    mock.restoreAll();
    setupMocks();
  });

  it("rejects unauthenticated dashboard access", async () => {
    const response = await request(app).get("/api/v1/admin/dashboard");

    assert.equal(response.status, 401);
  });

  it("rejects customer access to admin dashboard", async () => {
    const response = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${customerToken}`);

    assert.equal(response.status, 403);
  });

  it("returns dashboard metrics for admin", async () => {
    const response = await request(app)
      .get("/api/v1/admin/dashboard")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.overview.totalOrders, 25);
    assert.equal(response.body.data.overview.paidOrders, 18);
    assert.equal(response.body.data.overview.revenue, 250000);
    assert.equal(response.body.data.overview.totalCustomers, 12);
    assert.equal(response.body.data.overview.totalProducts, 40);
    assert.equal(response.body.data.overview.activeProducts, 30);
    assert.equal(response.body.data.overview.lowStockCount, 4);
    assert.equal(response.body.data.lowStockProducts.length, 2);
    assert.equal(response.body.data.orderStatusBreakdown.confirmed, 10);
  });
  it("rejects sales report without valid date range", async () => {
    const response = await request(app)
      .get("/api/v1/admin/reports/sales")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(response.status, 400);
  });

  it("rejects invalid and reversed sales report dates", async () => {
    const invalidDate = await request(app)
      .get("/api/v1/admin/reports/sales?from=2026-02-30&to=2026-12-24")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(invalidDate.status, 400);

    const reversedDates = await request(app)
      .get("/api/v1/admin/reports/sales?from=2026-12-24&to=2026-12-01")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(reversedDates.status, 400);
  });

  it("rejects customer access to sales reports", async () => {
    const response = await request(app)
      .get("/api/v1/admin/reports/sales?from=2026-12-01&to=2026-12-24")
      .set("Authorization", `Bearer ${customerToken}`);

    assert.equal(response.status, 403);
  });

  it("returns sales summary, daily sales and top-selling products for admin", async () => {
    const response = await request(app)
      .get("/api/v1/admin/reports/sales?from=2026-12-01&to=2026-12-24")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.summary.revenue, 150000);
    assert.equal(response.body.data.summary.paidOrders, 10);
    assert.equal(response.body.data.summary.averageOrderValue, 15000);
    assert.equal(response.body.data.dailySales.length, 2);
    assert.equal(response.body.data.dailySales[0].date, "2026-12-01");
    assert.equal(response.body.data.topSellingProducts[0].sku, "AU-001");
    assert.equal(response.body.data.topSellingProducts[0].unitsSold, 8);
  });

  it("returns paginated admin user listing", async () => {
    const response = await request(app)
      .get("/api/v1/admin/users?page=1&limit=10")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(response.status, 200);
    assert.equal(response.body.data.users.length, 1);
    assert.equal(response.body.data.users[0].email, "test@example.com");
    assert.equal(response.body.data.pagination.page, 1);
    assert.equal(response.body.data.pagination.limit, 10);
  });

  it("rejects invalid admin user ID", async () => {
    const response = await request(app)
      .get("/api/v1/admin/users/invalid-id")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(response.status, 400);
  });

  it("rejects invalid customer account status payload", async () => {
    const userId = new mongoose.Types.ObjectId();

    const response = await request(app)
      .patch(`/api/v1/admin/users/${userId}/status`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ isActive: "false" });

    assert.equal(response.status, 400);
  });
});

