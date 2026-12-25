import { describe, it, before, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-32-chars-minimum-ok";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-32-chars-minimum-ok";

const { default: app } = await import("../src/app.js");
const { User } = await import("../src/models/User.js");
const { StoreSettings } = await import("../src/models/StoreSettings.js");
const { generateAccessToken } = await import("../src/utils/token.js");

describe("Separate Admin Auth & Settings API Tests", () => {
  let usersStore = [];
  let settingsStore = [];
  let adminUser;
  let customerUser;
  let adminToken;
  let customerToken;

  const setupMocks = () => {
    mock.method(User, "findById", async (id) =>
      usersStore.find((u) => String(u._id) === String(id)) || null
    );

    mock.method(User, "findOne", (query = {}) => {
      const exec = async () => {
        const found = usersStore.find((u) => u.email === query.email);
        if (!found) return null;
        found.save = async () => found;
        return found;
      };
      return {
        select: () => exec(),
        then: (resolve, reject) => exec().then(resolve, reject),
      };
    });

    mock.method(StoreSettings.prototype, "save", async function saveSettings() {
      const idx = settingsStore.findIndex((s) => s.key === this.key);
      if (idx === -1) settingsStore.push(this);
      else settingsStore[idx] = this;
      return this;
    });

    mock.method(StoreSettings, "findOne", async (query = {}) =>
      settingsStore.find((s) => s.key === query.key) || null
    );
  };

  before(async () => {
    const hash = await bcrypt.hash("AdminPass123!", 10);
    adminUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Aurelia Admin",
      email: "admin@aurelia.com",
      passwordHash: hash,
      role: "admin",
      isVerified: true,
    });
    customerUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Customer",
      email: "customer@aurelia.com",
      passwordHash: hash,
      role: "customer",
    });
    usersStore = [adminUser, customerUser];
    adminToken = generateAccessToken(adminUser);
    customerToken = generateAccessToken(customerUser);
    setupMocks();
  });

  afterEach(() => {
    settingsStore = [];
    mock.restoreAll();
    usersStore = [adminUser, customerUser];
    setupMocks();
  });

  it("allows admin login via /api/v1/admin/login and blocks customer accounts", async () => {
    const badPass = await request(app).post("/api/v1/admin/login").send({
      email: "admin@aurelia.com",
      password: "WrongPassword!",
    });
    assert.equal(badPass.status, 401);

    const custLogin = await request(app).post("/api/v1/admin/login").send({
      email: "customer@aurelia.com",
      password: "AdminPass123!",
    });
    assert.ok([401, 403].includes(custLogin.status));

    const ok = await request(app).post("/api/v1/admin/login").send({
      email: "admin@aurelia.com",
      password: "AdminPass123!",
    });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.data.user.role, "admin");
    assert.ok(ok.body.data.accessToken);
    const cookies = ok.headers["set-cookie"] || [];
    assert.ok(cookies.some((c) => c.startsWith("refreshToken=") && /HttpOnly/i.test(c)));
  });

  it("protects /api/v1/admin/me and /api/v1/admin/settings for admin only", async () => {
    const unauth = await request(app).get("/api/v1/admin/me");
    assert.equal(unauth.status, 401);

    const custMe = await request(app)
      .get("/api/v1/admin/me")
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(custMe.status, 403);

    const adminMe = await request(app)
      .get("/api/v1/admin/me")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(adminMe.status, 200);
    assert.equal(adminMe.body.data.user.email, "admin@aurelia.com");

    const custSettings = await request(app)
      .get("/api/v1/admin/settings")
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(custSettings.status, 403);

    const getSettings = await request(app)
      .get("/api/v1/admin/settings")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(getSettings.status, 200);
    assert.equal(getSettings.body.data.settings.storeName, "Aurelia Jewellery");

    const patchSettings = await request(app)
      .patch("/api/v1/admin/settings")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ expressShippingFee: 300, codEnabled: false });
    assert.equal(patchSettings.status, 200);
    assert.equal(patchSettings.body.data.settings.expressShippingFee, 300);
    assert.equal(patchSettings.body.data.settings.codEnabled, false);
  });
});
