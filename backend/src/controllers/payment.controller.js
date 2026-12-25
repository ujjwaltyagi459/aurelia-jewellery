import { Cart } from "../models/Cart.js";
import { Order } from "../models/Order.js";
import { Payment } from "../models/Payment.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { releaseOrderStock } from "../utils/inventory.js";
import { releaseCouponUsage } from "../utils/couponUsage.js";
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from "../utils/razorpay.js";

const confirmOrderAndDeductStock = async ({
  order,
  payment,
  razorpayPaymentId,
  razorpaySignature = null,
}) => {
  if (order.status === "confirmed" && payment.status === "captured") {
    return;
  }

  // A capture received after stock/coupon reservations were released
  // must not turn a closed order into a confirmed order.
  const terminalOrderStatuses = ["failed", "cancelled", "expired"];

  if (
    payment.status === "captured" &&
    terminalOrderStatuses.includes(order.status)
  ) {
    return;
  }

  if (
    terminalOrderStatuses.includes(order.status) ||
    order.stockReleased
  ) {
    if (payment.status === "captured") {
      return;
    }

    payment.status = "captured";
    payment.razorpayPaymentId = razorpayPaymentId;
    if (razorpaySignature) payment.razorpaySignature = razorpaySignature;
    payment.paidAt = new Date();
    await payment.save();

    order.paymentStatus = "paid";
    order.refundStatus = "pending";
    order.statusHistory.push({
      status: order.status,
      note: "Payment captured after order closure; refund required",
      changedAt: new Date(),
    });
    await order.save();
    return;
  }

  if (!order.stockReserved) {
    for (const item of order.items || []) {
      const product = await Product.findOne({ _id: item.product });
      if (product) {
        if (item.variantId) {
          const variant = (product.variants || []).find(
            (v) => String(v._id) === String(item.variantId)
          );
          if (variant) {
            variant.stock = Math.max(0, variant.stock - item.quantity);
          }
        }
        product.stock = Math.max(0, product.stock - item.quantity);
        await product.save();
      }
    }
  }

  // Coupon usage was reserved atomically during checkout.
  // Successful payment consumes that reservation without incrementing again.
  order.couponUsageReserved = false;

  const cart = await Cart.findOne({ user: order.user });
  if (cart) {
    cart.items = [];
    cart.couponCode = null;
    await cart.save();
  }

  payment.status = "captured";
  payment.razorpayPaymentId = razorpayPaymentId;
  if (razorpaySignature) payment.razorpaySignature = razorpaySignature;
  payment.paidAt = new Date();
  await payment.save();

  order.status = "confirmed";
  order.paymentStatus = "paid";
  order.confirmedAt = new Date();
  order.statusHistory.push({
    status: "confirmed",
    note: "Payment successfully verified",
    changedAt: new Date(),
  });
  await order.save();
};

export const verifyPayment = asyncHandler(async (req, res) => {
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;

  const payment = await Payment.findOne({ razorpayOrderId });
  if (!payment || String(payment.user) !== String(req.user._id)) {
    throw new ApiError(404, "Payment record not found");
  }

  const order = await Order.findOne({ _id: payment.order });
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (payment.status === "captured" && order.status === "confirmed") {
    return res
      .status(200)
      .json(new ApiResponse(200, { order, payment }, "Payment already verified"));
  }

  if (order.status === "expired" || new Date(order.expiresAt) <= new Date()) {
    payment.status = "expired";
    await payment.save();
    await releaseOrderStock(order);
    await releaseCouponUsage(order);
    order.status = "expired";
    order.paymentStatus = "expired";
    order.statusHistory.push({
      status: "expired",
      note: "Payment window expired",
      changedAt: new Date(),
    });
    await order.save();
    throw new ApiError(400, "Order payment window has expired");
  }

  const isValid = verifyRazorpayPaymentSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });

  if (!isValid) {
    payment.status = "failed";
    payment.failureReason = "Invalid HMAC signature";
    await payment.save();
    await releaseOrderStock(order);
    await releaseCouponUsage(order);
    order.status = "failed";
    order.paymentStatus = "failed";
    order.statusHistory.push({
      status: "failed",
      note: "Payment failed",
      changedAt: new Date(),
    });
    await order.save();
    throw new ApiError(400, "Invalid payment signature");
  }

  await confirmOrderAndDeductStock({
    order,
    payment,
    razorpayPaymentId,
    razorpaySignature,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { order, payment }, "Payment verified and order confirmed"));
});

export const markPaymentFailure = asyncHandler(async (req, res) => {
  const { razorpayOrderId, status, reason = "" } = req.body;

  const payment = await Payment.findOne({ razorpayOrderId });
  if (!payment || String(payment.user) !== String(req.user._id)) {
    throw new ApiError(404, "Payment record not found");
  }

  const order = await Order.findOne({ _id: payment.order });
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  if (payment.status === "captured" || order.status === "confirmed") {
    throw new ApiError(409, "Cannot mark a confirmed order as failed or cancelled");
  }

  if (["failed", "cancelled", "expired"].includes(order.status)) {
    throw new ApiError(409, "Order is already in a terminal state");
  }

  payment.status = status;
  payment.failureReason = reason;
  await payment.save();

  await releaseOrderStock(order);
  await releaseCouponUsage(order);

  order.status = status;
  order.paymentStatus = status;
  order.statusHistory.push({
    status,
    note: reason || `Payment marked as ${status}`,
    changedAt: new Date(),
  });
  await order.save();

  res
    .status(200)
    .json(new ApiResponse(200, { order, payment }, `Order marked as ${status}`));
});

export const handleRazorpayWebhook = asyncHandler(async (req, res) => {
  const signature = req.headers["x-razorpay-signature"];
  const isValid = verifyRazorpayWebhookSignature({
    rawBody: req.rawBody,
    signature,
  });

  if (!isValid) {
    throw new ApiError(401, "Invalid webhook signature");
  }

  const event = req.body?.event;
  const paymentEntity = req.body?.payload?.payment?.entity;
  const razorpayOrderId = paymentEntity?.order_id;
  const razorpayPaymentId = paymentEntity?.id;
  const eventId =
    req.headers["x-razorpay-event-id"] ||
    `${event}:${razorpayPaymentId || razorpayOrderId || "unknown"}`;

  if (!razorpayOrderId) {
    return res
      .status(200)
      .json(new ApiResponse(200, { received: true }, "Webhook ignored"));
  }

  const payment = await Payment.findOne({ razorpayOrderId });
  if (!payment) {
    return res
      .status(200)
      .json(new ApiResponse(200, { received: true }, "Payment not found"));
  }

  if ((payment.webhookEvents || []).includes(eventId)) {
    return res
      .status(200)
      .json(new ApiResponse(200, { received: true, duplicate: true }, "Duplicate webhook ignored"));
  }

  const order = await Order.findOne({ _id: payment.order });
  if (!order) {
    return res
      .status(200)
      .json(new ApiResponse(200, { received: true }, "Order not found"));
  }

  payment.webhookEvents = [...(payment.webhookEvents || []), eventId];

  if (event === "payment.captured" || event === "order.paid") {
    await confirmOrderAndDeductStock({
      order,
      payment,
      razorpayPaymentId,
    });
  } else if (event === "payment.failed" && payment.status !== "captured") {
    payment.status = "failed";
    payment.failureReason =
      paymentEntity?.error_description || "Payment failed via webhook";
    await payment.save();
    await releaseOrderStock(order);
    await releaseCouponUsage(order);
    order.status = "failed";
    order.paymentStatus = "failed";
    order.statusHistory.push({
      status: "failed",
      note: "Payment failed",
      changedAt: new Date(),
    });
    await order.save();
  } else {
    await payment.save();
  }

  res
    .status(200)
    .json(new ApiResponse(200, { received: true }, "Webhook processed"));
});








