import { describe, it, before, afterEach, mock } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-32-chars-minimum-ok";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-32-chars-minimum-ok";
process.env.JWT_ACCESS_EXPIRES_IN = "1d";
process.env.JWT_REFRESH_EXPIRES_IN = "30d";
process.env.COOKIE_SECURE = "false";

const { default: app } = await import("../src/app.js");
const { User } = await import("../src/models/User.js");
const { hashToken } = await import("../src/utils/token.js");

const extractRefreshCookie = (res) => {
  const cookies = res.headers["set-cookie"] || [];
  const raw = cookies.find((c) => c.startsWith("refreshToken="));
  if (!raw) return null;
  return raw.split(";")[0];
};

describe("Phase 1 & Phase 2 Authentication & Customer API Tests", () => {
  let usersStore = [];

  const attachFakeSave = (doc) => {
    doc.save = async () => {
      const idx = usersStore.findIndex((u) => u._id.equals(doc._id));
      if (idx === -1) {
        usersStore.push(doc);
      } else {
        usersStore[idx] = doc;
      }
      return doc;
    };
    return doc;
  };

  const mockUserPersistence = () => {
    mock.method(User.prototype, "save", async function saveMock() {
      const idx = usersStore.findIndex((u) => u._id.equals(this._id));
      if (idx === -1) {
        usersStore.push(this);
      } else {
        usersStore[idx] = this;
      }
      return this;
    });

    mock.method(User, "findOne", (query = {}) => {
      const exec = async () => {
        const found = usersStore.find((u) => {
          if (query._id?.$ne && u._id.equals(query._id.$ne)) return false;
          if (query.email !== undefined && u.email !== query.email) return false;
          if (query.phone !== undefined && u.phone !== query.phone) return false;
          if (
            query.passwordResetTokenHash !== undefined &&
            u.passwordResetTokenHash !== query.passwordResetTokenHash
          ) {
            return false;
          }
          if (
            query.passwordResetExpiresAt?.$gt &&
            !(u.passwordResetExpiresAt > query.passwordResetExpiresAt.$gt)
          ) {
            return false;
          }
          return true;
        });
        return found ? attachFakeSave(found) : null;
      };
      return {
        select: () => exec(),
        then: (resolve, reject) => exec().then(resolve, reject),
      };
    });

    mock.method(User, "findById", (id) => {
      const exec = async () => {
        const found = usersStore.find((u) => u._id.toString() === String(id));
        return found ? attachFakeSave(found) : null;
      };
      return {
        select: () => exec(),
        then: (resolve, reject) => exec().then(resolve, reject),
      };
    });

    mock.method(User, "find", () => ({
      sort: () => ({
        limit: async () => usersStore.map((u) => u.toJSON()),
      }),
    }));
  };

  before(() => {
    mockUserPersistence();
  });

  afterEach(() => {
    usersStore = [];
    mock.restoreAll();
    mockUserPersistence();
  });

  it("preserves Phase 1 health endpoint", async () => {
    const res = await request(app).get("/api/v1/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.status, "ok");
  });

  it("validates register input and returns 422 on invalid payload", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      name: "A",
      email: "not-an-email",
      password: "short",
    });

    assert.equal(res.status, 422);
    assert.equal(res.body.success, false);
    assert.equal(res.body.message, "Validation failed");
    assert.ok(Array.isArray(res.body.errors));
    assert.ok(res.body.errors.length >= 3);
  });

  it("registers a customer, hashes password, sets HttpOnly refresh cookie, and strips sensitive fields", async () => {
    const res = await request(app).post("/api/v1/auth/register").send({
      name: "Ananya Sharma",
      email: "Ananya@Example.com",
      phone: "+919876543210",
      password: "StrongPassword123!",
      role: "admin", // Must be ignored; always customer
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.email, "ananya@example.com");
    assert.equal(res.body.data.user.role, "customer");
    assert.equal(res.body.data.user.passwordHash, undefined);
    assert.equal(res.body.data.user.refreshTokens, undefined);
    assert.ok(res.body.data.accessToken);

    const setCookie = res.headers["set-cookie"] || [];
    const refreshCookie = setCookie.find((c) => c.startsWith("refreshToken="));
    assert.ok(refreshCookie);
    assert.match(refreshCookie, /HttpOnly/i);
  });

  it("prevents duplicate email and duplicate phone on registration", async () => {
    await request(app).post("/api/v1/auth/register").send({
      name: "User One",
      email: "one@example.com",
      phone: "+919811111111",
      password: "StrongPassword123!",
    });

    const dupEmail = await request(app).post("/api/v1/auth/register").send({
      name: "User Two",
      email: "one@example.com",
      phone: "+919822222222",
      password: "StrongPassword123!",
    });
    assert.equal(dupEmail.status, 409);

    const dupPhone = await request(app).post("/api/v1/auth/register").send({
      name: "User Three",
      email: "three@example.com",
      phone: "+919811111111",
      password: "StrongPassword123!",
    });
    assert.equal(dupPhone.status, 409);
  });

  it("logs in, rotates refresh token securely, detects reuse, and invalidates on logout", async () => {
    await request(app).post("/api/v1/auth/register").send({
      name: "Meera Nair",
      email: "meera@example.com",
      phone: "+919833333333",
      password: "StrongPassword123!",
    });

    const badLogin = await request(app).post("/api/v1/auth/login").send({
      email: "meera@example.com",
      password: "WrongPassword123!",
    });
    assert.equal(badLogin.status, 401);

    const loginRes = await request(app).post("/api/v1/auth/login").send({
      email: "meera@example.com",
      password: "StrongPassword123!",
    });
    assert.equal(loginRes.status, 200);
    const cookie1 = extractRefreshCookie(loginRes);
    assert.ok(cookie1);

    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [cookie1]);
    assert.equal(refreshRes.status, 200);
    assert.ok(refreshRes.body.data.accessToken);
    const cookie2 = extractRefreshCookie(refreshRes);
    assert.ok(cookie2);
    assert.notEqual(cookie1, cookie2);

    // Reusing old rotated token must fail and revoke all sessions
    const reuseRes = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [cookie1]);
    assert.equal(reuseRes.status, 401);

    const afterReuse = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [cookie2]);
    assert.equal(afterReuse.status, 401);

    // Login again and test logout invalidation
    const login2 = await request(app).post("/api/v1/auth/login").send({
      email: "meera@example.com",
      password: "StrongPassword123!",
    });
    const cookie3 = extractRefreshCookie(login2);
    const logoutRes = await request(app)
      .post("/api/v1/auth/logout")
      .set("Cookie", [cookie3]);
    assert.equal(logoutRes.status, 200);

    const afterLogout = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [cookie3]);
    assert.equal(afterLogout.status, 401);
  });

  it("supports forgot-password and reset-password and invalidates existing refresh tokens", async () => {
    await request(app).post("/api/v1/auth/register").send({
      name: "Kavya Rao",
      email: "kavya@example.com",
      password: "OldPassword123!",
    });

    const cookieBeforeReset = extractRefreshCookie(
      await request(app).post("/api/v1/auth/login").send({
        email: "kavya@example.com",
        password: "OldPassword123!",
      })
    );

    const forgotRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "kavya@example.com" });
    assert.equal(forgotRes.status, 200);
    assert.equal(forgotRes.body.data, null);

    // Simulate delivering the reset token out-of-band
    const rawToken = crypto.randomBytes(32).toString("hex");
    usersStore[0].passwordResetTokenHash = hashToken(rawToken);
    usersStore[0].passwordResetExpiresAt = new Date(Date.now() + 10 * 60 * 1000);

    const resetRes = await request(app).post("/api/v1/auth/reset-password").send({
      token: rawToken,
      password: "NewPassword456!",
    });
    assert.equal(resetRes.status, 200);

    // Old refresh token should be invalidated
    const refreshAfterReset = await request(app)
      .post("/api/v1/auth/refresh")
      .set("Cookie", [cookieBeforeReset]);
    assert.equal(refreshAfterReset.status, 401);

    // New password works
    const newLogin = await request(app).post("/api/v1/auth/login").send({
      email: "kavya@example.com",
      password: "NewPassword456!",
    });
    assert.equal(newLogin.status, 200);
  });

  it("enforces authentication, role authorization, profile updates, and address CRUD", async () => {
    const unauth = await request(app).get("/api/v1/users/me");
    assert.equal(unauth.status, 401);

    const reg = await request(app).post("/api/v1/auth/register").send({
      name: "Riya Verma",
      email: "riya@example.com",
      phone: "+919844444444",
      password: "StrongPassword123!",
    });
    const token = reg.body.data.accessToken;

    // Customer cannot access admin route
    const forbidden = await request(app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(forbidden.status, 403);

    // Admin can access admin route
    usersStore[0].role = "admin";
    const adminRes = await request(app)
      .get("/api/v1/users")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.data.users.length, 1);

    // Get & update profile
    const profileRes = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(profileRes.status, 200);
    assert.equal(profileRes.body.data.user.email, "riya@example.com");

    const updateProfileRes = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "Riya V." });
    assert.equal(updateProfileRes.status, 200);
    assert.equal(updateProfileRes.body.data.user.name, "Riya V.");

    // Add, update, delete addresses
    const addAddr1 = await request(app)
      .post("/api/v1/users/me/addresses")
      .set("Authorization", `Bearer ${token}`)
      .send({
        label: "Home",
        fullName: "Riya Verma",
        phone: "+919844444444",
        line1: "221B MG Road",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560001",
      });
    assert.equal(addAddr1.status, 201);
    assert.equal(addAddr1.body.data.address.isDefault, true);
    const addr1Id = addAddr1.body.data.address._id;

    const addAddr2 = await request(app)
      .post("/api/v1/users/me/addresses")
      .set("Authorization", `Bearer ${token}`)
      .send({
        label: "Work",
        fullName: "Riya Verma",
        phone: "+919844444444",
        line1: "14 Indiranagar",
        city: "Bengaluru",
        state: "Karnataka",
        postalCode: "560038",
        isDefault: true,
      });
    assert.equal(addAddr2.status, 201);
    assert.equal(addAddr2.body.data.addresses.length, 2);
    assert.equal(addAddr2.body.data.addresses[0].isDefault, false);
    assert.equal(addAddr2.body.data.addresses[1].isDefault, true);

    const patchAddr = await request(app)
      .patch(`/api/v1/users/me/addresses/${addr1Id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ city: "Mysuru", isDefault: true });
    assert.equal(patchAddr.status, 200);
    assert.equal(patchAddr.body.data.address.city, "Mysuru");
    assert.equal(patchAddr.body.data.addresses[0].isDefault, true);
    assert.equal(patchAddr.body.data.addresses[1].isDefault, false);

    const delAddr = await request(app)
      .delete(`/api/v1/users/me/addresses/${addr1Id}`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(delAddr.status, 200);
    assert.equal(delAddr.body.data.addresses.length, 1);
    assert.equal(delAddr.body.data.addresses[0].isDefault, true);
  });

  it("verifies User Mongoose schema validation and toJSON stripping", () => {
    const invalidUser = new User({ name: "A", email: "a@b.com" });
    const validationErr = invalidUser.validateSync();
    assert.ok(validationErr.errors.name);
    assert.ok(validationErr.errors.passwordHash);

    const validUser = new User({
      _id: new mongoose.Types.ObjectId(),
      name: "Test User",
      email: "test@example.com",
      passwordHash: "hashed",
      refreshTokens: [{ tokenHash: "abc", expiresAt: new Date() }],
      passwordResetTokenHash: "reset",
      passwordResetExpiresAt: new Date(),
    });
    const json = validUser.toJSON();
    assert.equal(json.passwordHash, undefined);
    assert.equal(json.refreshTokens, undefined);
    assert.equal(json.passwordResetTokenHash, undefined);
    assert.equal(json.passwordResetExpiresAt, undefined);
  });
});
