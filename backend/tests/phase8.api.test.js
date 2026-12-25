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
const { Review } = await import("../src/models/Review.js");
const { Appointment } = await import("../src/models/Appointment.js");
const { ContactEnquiry } = await import("../src/models/ContactEnquiry.js");
const { SupportTicket } = await import("../src/models/SupportTicket.js");
const { generateAccessToken } = await import("../src/utils/token.js");

describe("Phase 8 Reviews, Appointments, Enquiries & Support API Tests", () => {
  let reviewsStore = [];
  let appointmentsStore = [];
  let enquiriesStore = [];
  let supportStore = [];
  let productsStore = [];
  let ordersStore = [];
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

    mock.method(Product, "findOne", async (query = {}) =>
      productsStore.find(
        (p) => String(p._id) === String(query._id) && p.status === query.status
      ) || null
    );

    mock.method(Order, "exists", async (query = {}) => {
      const found = ordersStore.find(
        (o) =>
          String(o.user) === String(query.user) &&
          o.status === query.status &&
          o.items.some((i) => String(i.product) === String(query["items.product"]))
      );
      return found ? { _id: found._id } : null;
    });

    mock.method(Review.prototype, "save", async function saveRev() {
      const idx = reviewsStore.findIndex((r) => r._id.equals(this._id));
      if (idx === -1) reviewsStore.push(this);
      else reviewsStore[idx] = this;
      return this;
    });
    mock.method(Review, "find", (query = {}) => ({
      populate: () => ({
        sort: () => ({
          skip: () => ({
            limit: async () =>
              reviewsStore.filter(
                (r) =>
                  String(r.product) === String(query.product) &&
                  r.isVisible === query.isVisible
              ),
          }),
        }),
      }),
    }));
    mock.method(Review, "countDocuments", async (query = {}) =>
      reviewsStore.filter(
        (r) =>
          String(r.product) === String(query.product) &&
          r.isVisible === query.isVisible
      ).length
    );
    mock.method(Review, "findOne", async (query = {}) =>
      reviewsStore.find(
        (r) =>
          String(r.product) === String(query.product) &&
          String(r.user) === String(query.user)
      ) || null
    );
    mock.method(Review, "findById", async (id) =>
      reviewsStore.find((r) => String(r._id) === String(id)) || null
    );
    mock.method(Review, "findByIdAndDelete", async (id) => {
      const idx = reviewsStore.findIndex((r) => String(r._id) === String(id));
      if (idx === -1) return null;
      const [removed] = reviewsStore.splice(idx, 1);
      return removed;
    });

    mock.method(Appointment.prototype, "save", async function saveAppt() {
      const idx = appointmentsStore.findIndex((a) => a._id.equals(this._id));
      if (idx === -1) appointmentsStore.push(this);
      else appointmentsStore[idx] = this;
      return this;
    });
    mock.method(Appointment, "find", (query = {}) => ({
      sort: async () =>
        appointmentsStore.filter((a) => {
          if (query.user && String(a.user) !== String(query.user)) return false;
          if (query.status && a.status !== query.status) return false;
          return true;
        }),
    }));
    mock.method(Appointment, "findById", async (id) =>
      appointmentsStore.find((a) => String(a._id) === String(id)) || null
    );

    mock.method(ContactEnquiry.prototype, "save", async function saveEnq() {
      const idx = enquiriesStore.findIndex((e) => e._id.equals(this._id));
      if (idx === -1) enquiriesStore.push(this);
      else enquiriesStore[idx] = this;
      return this;
    });
    mock.method(ContactEnquiry, "findOne", async (query = {}) =>
      enquiriesStore.find(
        (e) => e.ticketNumber === query.ticketNumber && e.email === query.email
      ) || null
    );
    mock.method(ContactEnquiry, "find", (query = {}) => ({
      sort: async () =>
        enquiriesStore.filter((e) =>
          query.status ? e.status === query.status : true
        ),
    }));
    mock.method(ContactEnquiry, "findById", async (id) =>
      enquiriesStore.find((e) => String(e._id) === String(id)) || null
    );

    mock.method(SupportTicket.prototype, "save", async function saveSup() {
      const idx = supportStore.findIndex((s) => s._id.equals(this._id));
      if (idx === -1) supportStore.push(this);
      else supportStore[idx] = this;
      return this;
    });
    mock.method(SupportTicket, "find", (query = {}) => ({
      sort: async () =>
        supportStore.filter((s) => {
          if (query.user && String(s.user) !== String(query.user)) return false;
          if (query.status && s.status !== query.status) return false;
          return true;
        }),
    }));
    mock.method(SupportTicket, "findById", async (id) =>
      supportStore.find((s) => String(s._id) === String(id)) || null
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
    reviewsStore = [];
    appointmentsStore = [];
    enquiriesStore = [];
    supportStore = [];
    productsStore = [];
    ordersStore = [];
    mock.restoreAll();
    setupMocks();
  });

  it("manages product reviews with verified-purchase check, ownership, and duplicate prevention", async () => {
    const productId = new mongoose.Types.ObjectId();
    productsStore.push({ _id: productId, status: "active" });
    ordersStore.push({
      _id: new mongoose.Types.ObjectId(),
      user: customerUser._id,
      status: "delivered",
      items: [{ product: productId }],
    });

    const createRes = await request(app)
      .post("/api/v1/reviews")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId, rating: 5, title: "Stunning", comment: "Loved the craftsmanship" });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.body.data.review.isVerifiedPurchase, true);
    const reviewId = createRes.body.data.review._id;

    // Duplicate review -> 409
    const dupRes = await request(app)
      .post("/api/v1/reviews")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ productId, rating: 4, comment: "Again" });
    assert.equal(dupRes.status, 409);

    // Public list
    const listRes = await request(app).get(`/api/v1/reviews/product/${productId}`);
    assert.equal(listRes.status, 200);
    assert.equal(listRes.body.data.summary.averageRating, 5);

    // Other user cannot update
    const forbidden = await request(app)
      .patch(`/api/v1/reviews/${reviewId}`)
      .set("Authorization", `Bearer ${otherToken}`)
      .send({ rating: 1 });
    assert.equal(forbidden.status, 403);

    // Owner updates, admin deletes
    const updRes = await request(app)
      .patch(`/api/v1/reviews/${reviewId}`)
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ rating: 4 });
    assert.equal(updRes.status, 200);

    const delRes = await request(app)
      .delete(`/api/v1/reviews/${reviewId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(delRes.status, 200);
  });

  it("books, lists, cancels, and admin-manages appointments", async () => {
    const pastRes = await request(app)
      .post("/api/v1/appointments")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        preferredDate: new Date(Date.now() - 86400000).toISOString(),
        timeSlot: "11:00 AM",
      });
    assert.equal(pastRes.status, 422);

    const bookRes = await request(app)
      .post("/api/v1/appointments")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        type: "virtual_consultation",
        preferredDate: new Date(Date.now() + 86400000).toISOString(),
        timeSlot: "03:00 PM",
      });
    assert.equal(bookRes.status, 201);
    const apptId = bookRes.body.data.appointment._id;

    const adminUpd = await request(app)
      .patch(`/api/v1/appointments/${apptId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "confirmed", adminNote: "Specialist assigned" });
    assert.equal(adminUpd.status, 200);
    assert.equal(adminUpd.body.data.appointment.status, "confirmed");

    const cancelRes = await request(app)
      .post(`/api/v1/appointments/${apptId}/cancel`)
      .set("Authorization", `Bearer ${customerToken}`);
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.appointment.status, "cancelled");
  });

  it("submits, tracks, and admin-manages contact enquiries", async () => {
    const subRes = await request(app).post("/api/v1/enquiries").send({
      name: "Meera",
      email: "meera@example.com",
      subject: "Custom Bridal Set",
      message: "Do you offer custom 22K bridal sets?",
    });
    assert.equal(subRes.status, 201);
    const ticketNumber = subRes.body.data.enquiry.ticketNumber;
    const enquiryId = subRes.body.data.enquiry._id;

    const trackRes = await request(app).get(
      `/api/v1/enquiries/track/${ticketNumber}?email=meera@example.com`
    );
    assert.equal(trackRes.status, 200);
    assert.equal(trackRes.body.data.enquiry.status, "open");

    const adminRes = await request(app)
      .patch(`/api/v1/enquiries/${enquiryId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved", adminResponse: "Yes, we do!" });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.data.enquiry.status, "resolved");
  });

  it("creates, lists, and admin-manages customer support tickets", async () => {
    const createRes = await request(app)
      .post("/api/v1/support")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        category: "payment",
        subject: "Invoice copy needed",
        description: "Please share GST invoice copy.",
        priority: "high",
      });
    assert.equal(createRes.status, 201);
    const ticketId = createRes.body.data.ticket._id;

    const forbidden = await request(app)
      .get(`/api/v1/support/${ticketId}`)
      .set("Authorization", `Bearer ${otherToken}`);
    assert.equal(forbidden.status, 403);

    const adminRes = await request(app)
      .patch(`/api/v1/support/${ticketId}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ status: "resolved", adminNote: "Invoice sent" });
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.body.data.ticket.status, "resolved");
  });
});
