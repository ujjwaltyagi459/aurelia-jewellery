import { Order } from "../models/Order.js";
import { Payment } from "../models/Payment.js";
import { razorpayClient } from "../utils/razorpay.js";
import { ReturnRequest } from "../models/ReturnRequest.js";
import { ExchangeRequest } from "../models/ExchangeRequest.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { recordAuditLog, releaseOrderStock } from "../utils/inventory.js";
import { releaseCouponUsage } from "../utils/couponUsage.js";

const FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;

const ORDER_TRANSITIONS = {
  pending_payment: ["confirmed", "failed", "cancelled", "expired"],
  confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  failed: [],
  cancelled: [],
  expired: [],
};

const ensureOrderAccess = (order, user) => {
  if (user.role !== "admin" && String(order.user) !== String(user._id)) {
    throw new ApiError(403, "Forbidden: you do not have access to this order");
  }
};

export const listMyOrders = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const skip = (page - 1) * limit;

  const filter = { user: req.user._id };
  if (req.query.status) filter.status = req.query.status;

  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        orders,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
      },
      "Orders fetched"
    )
  );
});

export const listAllOrdersAdmin = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.paymentStatus) filter.paymentStatus = req.query.paymentStatus;

  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        orders,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
      },
      "All orders fetched"
    )
  );
});

export const getOrderAdminById = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }
  res.status(200).json(new ApiResponse(200, { order }, "Order fetched"));
});

export const listReturnsAdmin = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.refundStatus) filter.refundStatus = req.query.refundStatus;

  const [returns, total] = await Promise.all([
    ReturnRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ReturnRequest.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        returns,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
      },
      "Return requests fetched"
    )
  );
});

export const listExchangesAdmin = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const skip = (page - 1) * limit;

  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  const [exchanges, total] = await Promise.all([
    ExchangeRequest.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ExchangeRequest.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        exchanges,
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
      },
      "Exchange requests fetched"
    )
  );
});

export const getOrderById = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }
  ensureOrderAccess(order, req.user);

  res.status(200).json(new ApiResponse(200, { order }, "Order fetched"));
});

export const getOrderTracking = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }
  ensureOrderAccess(order, req.user);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        tracking: order.tracking,
        statusHistory: order.statusHistory,
        deliveredAt: order.deliveredAt,
      },
      "Order tracking fetched"
    )
  );
});

export const getOrderInvoice = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }
  ensureOrderAccess(order, req.user);

  const invoice = {
    invoiceNumber: `INV-${order.orderNumber}`,
    orderNumber: order.orderNumber,
    issuedAt: order.confirmedAt || order.createdAt,
    status: order.status,
    paymentStatus: order.paymentStatus,
    shippingAddress: order.shippingAddress,
    items: (order.items || []).map((item) => ({
      sku: item.sku,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineSubtotal: item.lineSubtotal,
      hallmark: item.hallmark || null,
    })),
    pricing: order.pricing,
  };

  res.status(200).json(new ApiResponse(200, { invoice }, "Invoice generated"));
});

export const cancelMyOrder = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }
  ensureOrderAccess(order, req.user);

  const cancellable = ["pending_payment", "confirmed", "processing"];
  if (!cancellable.includes(order.status)) {
    throw new ApiError(400, `Order in '${order.status}' status cannot be cancelled`);
  }

  const prevStatus = order.status;
  await releaseOrderStock(order);
  await releaseCouponUsage(order);

  order.status = "cancelled";
  order.cancelledAt = new Date();
  if (order.paymentStatus === "paid") {
    order.refundStatus = "pending";
  } else {
    order.paymentStatus = "cancelled";
    order.refundStatus = "none";
  }
  order.statusHistory.push({
    status: "cancelled",
    note: req.body?.reason || "Cancelled by customer",
    changedBy: req.user._id,
    changedAt: new Date(),
  });

  await order.save();
  await recordAuditLog({
    actor: req.user._id,
    action: "order.cancelled",
    entityType: "Order",
    entityId: order._id,
    before: { status: prevStatus },
    after: { status: order.status, refundStatus: order.refundStatus },
  });

  res.status(200).json(new ApiResponse(200, { order }, "Order cancelled"));
});

export const updateOrderStatusAdmin = asyncHandler(async (req, res) => {
  const { status, tracking, note = "" } = req.body;
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }

  const allowed = ORDER_TRANSITIONS[order.status] || [];
  if (!allowed.includes(status)) {
    throw new ApiError(
      400,
      `Invalid status transition from '${order.status}' to '${status}'`
    );
  }

  const prevStatus = order.status;
  if (["failed", "cancelled", "expired"].includes(status)) {
    await releaseOrderStock(order);
    await releaseCouponUsage(order);
    if (status === "cancelled" && order.paymentStatus === "paid") {
      order.refundStatus = "pending";
    }
  }

  order.status = status;
  if (status === "delivered") {
    order.deliveredAt = new Date();
  }
  if (tracking) {
    order.tracking = {
      ...order.tracking,
      ...tracking,
    };
  }
  order.statusHistory.push({
    status,
    note,
    changedBy: req.user._id,
    changedAt: new Date(),
  });

  await order.save();
  await recordAuditLog({
    actor: req.user._id,
    action: "order.status_updated",
    entityType: "Order",
    entityId: order._id,
    before: { status: prevStatus },
    after: { status: order.status, tracking: order.tracking },
  });

  res.status(200).json(new ApiResponse(200, { order }, "Order status updated"));
});

export const requestReturn = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }
  ensureOrderAccess(order, req.user);

  if (order.status !== "delivered" || !order.deliveredAt) {
    throw new ApiError(400, "Returns are only allowed for delivered orders");
  }

  const elapsed = Date.now() - new Date(order.deliveredAt).getTime();
  if (elapsed > FIFTEEN_DAYS_MS) {
    throw new ApiError(400, "15-day return window has expired");
  }

  const returnReq = new ReturnRequest({
    order: order._id,
    user: req.user._id,
    reason: req.body.reason.trim(),
    refundAmount: order.pricing.total,
  });
  await returnReq.save();

  res
    .status(201)
    .json(new ApiResponse(201, { returnRequest: returnReq }, "Return request submitted"));
});

export const processReturnAdmin = asyncHandler(async (req, res) => {
  const { status, refundStatus, adminNote = "" } = req.body;

  const returnReq = await ReturnRequest.findById(req.params.returnId);
  if (!returnReq) {
    throw new ApiError(404, "Return request not found");
  }

  const order = await Order.findById(returnReq.order);
  if (!order) {
    throw new ApiError(404, "Associated order not found");
  }

  const prev = {
    status: returnReq.status,
    refundStatus: returnReq.refundStatus,
  };

  if (status === "refunded" && refundStatus !== "completed") {
    throw new ApiError(400, "A return cannot be marked refunded manually");
  }

  if (refundStatus === "completed") {
    if (order.paymentMethod !== "razorpay") {
      throw new ApiError(400, "Razorpay refund is only available for Razorpay orders");
    }

    const payment = await Payment.findOne({
      order: order._id,
      status: "captured",
    });

    if (!payment || !payment.razorpayPaymentId) {
      throw new ApiError(409, "Captured Razorpay payment not found");
    }

    if (payment.refundStatus === "completed") {
      throw new ApiError(409, "Payment has already been refunded");
    }

    if (payment.refundStatus === "initiated") {
      throw new ApiError(409, "A refund is already in progress");
    }

    const amountInPaise = Math.round(Number(returnReq.refundAmount) * 100);

    if (
      !Number.isSafeInteger(amountInPaise) ||
      amountInPaise <= 0 ||
      amountInPaise > payment.amountInPaise
    ) {
      throw new ApiError(400, "Invalid refund amount");
    }

    payment.refundStatus = "initiated";
    payment.refundAmountInPaise = amountInPaise;
    payment.refundFailureReason = "";
    await payment.save();

    order.refundStatus = "initiated";
    await order.save();

    returnReq.refundStatus = "initiated";
    returnReq.processedBy = req.user._id;
    if (adminNote) returnReq.adminNote = adminNote;
    await returnReq.save();

    try {
      const refund = await razorpayClient.createRefund({
        razorpayPaymentId: payment.razorpayPaymentId,
        amountInPaise,
        notes: {
          orderId: String(order._id),
          returnRequestId: String(returnReq._id),
        },
      });

      payment.razorpayRefundId = refund.id;
      await payment.save();

      returnReq.razorpayRefundId = refund.id;
      await returnReq.save();

      await recordAuditLog({
        actor: req.user._id,
        action: "return.refund_initiated",
        entityType: "ReturnRequest",
        entityId: returnReq._id,
        before: prev,
        after: {
          status: returnReq.status,
          refundStatus: returnReq.refundStatus,
          razorpayRefundId: refund.id,
        },
      });

      return res.status(200).json(
        new ApiResponse(
          200,
          { returnRequest: returnReq, refund },
          "Razorpay refund initiated. Final status will update from webhook."
        )
      );
    } catch (error) {
      payment.refundStatus = "failed";
      payment.refundFailureReason = error.message;
      await payment.save();

      returnReq.refundStatus = "failed";
      await returnReq.save();

      order.refundStatus = "failed";
      await order.save();

      throw error;
    }
  }

  if (refundStatus && refundStatus !== "pending" && refundStatus !== "failed") {
    throw new ApiError(400, "Invalid manual refund status transition");
  }

  if (status) returnReq.status = status;
  if (refundStatus) returnReq.refundStatus = refundStatus;
  if (adminNote) returnReq.adminNote = adminNote;

  returnReq.processedBy = req.user._id;
  await returnReq.save();

  await recordAuditLog({
    actor: req.user._id,
    action: "return.processed",
    entityType: "ReturnRequest",
    entityId: returnReq._id,
    before: prev,
    after: {
      status: returnReq.status,
      refundStatus: returnReq.refundStatus,
    },
  });

  res.status(200).json(
    new ApiResponse(200, { returnRequest: returnReq }, "Return request updated")
  );
});

export const requestExchange = asyncHandler(async (req, res) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    throw new ApiError(404, "Order not found");
  }
  ensureOrderAccess(order, req.user);

  if (order.status !== "delivered") {
    throw new ApiError(400, "Lifetime exchange is only available for delivered orders");
  }

  const exchangeReq = new ExchangeRequest({
    order: order._id,
    user: req.user._id,
    reason: req.body.reason.trim(),
  });
  await exchangeReq.save();

  res
    .status(201)
    .json(
      new ApiResponse(201, { exchangeRequest: exchangeReq }, "Exchange request submitted")
    );
});

export const processExchangeAdmin = asyncHandler(async (req, res) => {
  const { status, valuation } = req.body;
  const exchangeReq = await ExchangeRequest.findById(req.params.exchangeId);
  if (!exchangeReq) {
    throw new ApiError(404, "Exchange request not found");
  }

  const prev = { status: exchangeReq.status };
  if (status) exchangeReq.status = status;
  if (valuation) {
    exchangeReq.valuation = {
      ...exchangeReq.valuation,
      ...valuation,
      valuedBy: req.user._id,
      valuedAt: new Date(),
    };
  }
  await exchangeReq.save();

  await recordAuditLog({
    actor: req.user._id,
    action: "exchange.processed",
    entityType: "ExchangeRequest",
    entityId: exchangeReq._id,
    before: prev,
    after: { status: exchangeReq.status, valuation: exchangeReq.valuation },
  });

  res
    .status(200)
    .json(
      new ApiResponse(200, { exchangeRequest: exchangeReq }, "Exchange request updated")
    );
});




