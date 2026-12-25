import crypto from "node:crypto";
import mongoose from "mongoose";
import { Cart } from "../models/Cart.js";
import { Order } from "../models/Order.js";
import { Payment } from "../models/Payment.js";
import { Coupon } from "../models/Coupon.js";
import { Product } from "../models/Product.js";
import { env } from "../config/env.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { buildCartSummary } from "../utils/cartPricing.js";
import { releaseOrderStock, reserveOrderStock } from "../utils/inventory.js";
import { releaseCouponUsage } from "../utils/couponUsage.js";
import { roundCurrency } from "../utils/pricing.js";
import { razorpayClient } from "../utils/razorpay.js";

const calculateShippingFee = (deliverySpeed = "standard") => {
  if (deliverySpeed === "express") {
    return roundCurrency(Math.max(0, env.expressDeliveryFee));
  }
  return roundCurrency(Math.max(0, env.standardDeliveryFee));
};
const validateShippingServiceability = ({ postalCode, paymentMethod }) => {
  const pincode = String(postalCode || "").trim();

  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    throw new ApiError(400, "Enter a valid 6-digit Indian delivery pincode");
  }

  const configured = env.serviceablePincodes
    .split(",").map((value) => value.trim()).filter(Boolean);

  const blocked = env.blockedPincodes
    .split(",").map((value) => value.trim()).filter(Boolean);

  const serviceabilityConfigured = configured.length > 0 || blocked.length > 0;

  const serviceable = configured.length > 0
    ? configured.includes(pincode)
    : serviceabilityConfigured
      ? !blocked.includes(pincode)
      : null;

  if (serviceable === false) {
    throw new ApiError(400, "Delivery is not available for this pincode");
  }

  if (paymentMethod === "cod") {
    if (!env.codEnabled) {
      throw new ApiError(400, "Cash on Delivery is currently unavailable");
    }

    if (serviceable !== true) {
      throw new ApiError(400, "COD is unavailable because pincode serviceability is not configured or verified");
    }
  }
};

const resolveShippingAddress = (user, { addressId, shippingAddress }) => {
  if (addressId) {
    const saved = user.addresses.id(addressId);
    if (!saved) {
      throw new ApiError(404, "Saved shipping address not found");
    }
    return {
      label: saved.label || "Home",
      fullName: saved.fullName,
      phone: saved.phone,
      line1: saved.line1,
      line2: saved.line2 || "",
      city: saved.city,
      state: saved.state,
      postalCode: saved.postalCode,
      country: saved.country || "India",
    };
  }

  return {
    label: shippingAddress.label?.trim() || "Home",
    fullName: shippingAddress.fullName.trim(),
    phone: shippingAddress.phone.trim(),
    line1: shippingAddress.line1.trim(),
    line2: shippingAddress.line2?.trim() || "",
    city: shippingAddress.city.trim(),
    state: shippingAddress.state.trim(),
    postalCode: shippingAddress.postalCode.trim(),
    country: shippingAddress.country?.trim() || "India",
  };
};

const validateCartStock = async (cart) => {
  if (!cart || !cart.items || cart.items.length === 0) {
    throw new ApiError(400, "Cart is empty");
  }

  for (const item of cart.items) {
    const product = await Product.findOne({ _id: item.product });
    if (!product || product.status !== "active") {
      throw new ApiError(400, "One or more products in cart are unavailable");
    }

    let availableStock = product.stock;
    if (item.variantId) {
      const variant = (product.variants || []).find(
        (v) => String(v._id) === String(item.variantId)
      );
      if (!variant || !variant.isActive) {
        throw new ApiError(400, "Selected product variant is unavailable");
      }
      availableStock = variant.stock;
    }

    if (item.quantity > availableStock) {
      throw new ApiError(
        400,
        `Insufficient stock for ${product.name}. Available: ${availableStock}`
      );
    }
  }
};

export const getCheckoutSummary = asyncHandler(async (req, res) => {
  const {
    addressId,
    shippingAddress,
    gstType = "cgst_sgst",
    deliverySpeed = "standard",
    paymentMethod = "razorpay",
  } = req.body;

  if (paymentMethod === "cod" && !env.codEnabled) {
    throw new ApiError(400, "Cash on Delivery is currently unavailable");
  }

  const resolvedAddress = resolveShippingAddress(req.user, {
    addressId,
    shippingAddress,
  });
  validateShippingServiceability({
    postalCode: resolvedAddress.postalCode,
    paymentMethod,
  });

  const cart = await Cart.findOne({ user: req.user._id });
  await validateCartStock(cart);

  const summary = await buildCartSummary(cart, gstType);

  if (summary.couponError) {
    throw new ApiError(400, summary.couponError);
  }

  const shipping = calculateShippingFee(deliverySpeed);
  const total = roundCurrency(summary.total + shipping);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        shippingAddress: resolvedAddress,
        items: summary.items,
        pricing: {
          currency: summary.currency,
          subtotal: summary.subtotal,
          discount: summary.discount,
          taxableAmount: summary.taxableAmount,
          gst: summary.gst,
          shipping,
          deliverySpeed,
          total,
          appliedCoupon: summary.appliedCoupon,
        },
      },
      "Checkout summary calculated"
    )
  );
});

export const createCheckoutOrder = asyncHandler(async (req, res) => {
  const {
    addressId,
    shippingAddress,
    gstType = "cgst_sgst",
    deliverySpeed = "standard",
    paymentMethod = "razorpay",
    giftNote = "",
  } = req.body;
  const idempotencyKey =
    req.headers["idempotency-key"] || req.body.idempotencyKey || null;

  if (idempotencyKey) {
    const existingOrder = await Order.findOne({
      user: req.user._id,
      idempotencyKey: String(idempotencyKey),
    });
    if (existingOrder) {
      const existingPayment = await Payment.findOne({ order: existingOrder._id });
      return res.status(200).json(
        new ApiResponse(
          200,
          {
            order: existingOrder,
            payment: existingPayment
              ? {
                  razorpayOrderId: existingPayment.razorpayOrderId,
                  amount: existingPayment.amount,
                  amountInPaise: existingPayment.amountInPaise,
                  currency: existingPayment.currency,
                  keyId: env.razorpayKeyId,
                }
              : null,
          },
          "Existing checkout order returned"
        )
      );
    }
  }

  if (paymentMethod === "cod" && !env.codEnabled) {
    throw new ApiError(400, "Cash on Delivery is currently unavailable");
  }

  const resolvedAddress = resolveShippingAddress(req.user, {
    addressId,
    shippingAddress,
  });
  validateShippingServiceability({
    postalCode: resolvedAddress.postalCode,
    paymentMethod,
  });

  const cart = await Cart.findOne({ user: req.user._id });
  await validateCartStock(cart);

  const summary = await buildCartSummary(cart, gstType);

  if (summary.couponError) {
    throw new ApiError(400, summary.couponError);
  }

  const shipping = calculateShippingFee(deliverySpeed);
  const total = roundCurrency(summary.total + shipping);
  const amountInPaise = Math.round(total * 100);

  if (amountInPaise < 100) {
    throw new ApiError(400, "Order total must be at least 1 INR");
  }

  const orderNumber = `AUR-${Date.now()}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const order = new Order({
    orderNumber,
    user: req.user._id,
    idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
    paymentMethod,
    deliverySpeed,
    giftNote: String(giftNote || "").trim(),
    items: summary.items.map((item) => ({
      product: item.productId,
      variantId: item.variantId,
      sku: item.sku,
      name: item.name,
      slug: item.slug,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lineSubtotal: item.lineSubtotal,
      breakdown: item.breakdown,
      hallmark: item.hallmark || {},
    })),
    shippingAddress: resolvedAddress,
    pricing: {
      currency: summary.currency,
      subtotal: summary.subtotal,
      discount: summary.discount,
      taxableAmount: summary.taxableAmount,
      gst: summary.gst,
      shipping,
      total,
      appliedCoupon: summary.appliedCoupon,
    },
    status: paymentMethod === "cod" ? "confirmed" : "pending_payment",
    paymentStatus: "pending",
    stockReserved: true,
    stockReleased: false,
    statusHistory: [
      {
        status: paymentMethod === "cod" ? "confirmed" : "pending_payment",
        note: paymentMethod === "cod"
          ? "COD order confirmed and stock reserved"
          : "Online payment order created and stock reserved",
        changedBy: req.user._id,
        changedAt: new Date(),
      },
    ],
    confirmedAt: paymentMethod === "cod" ? new Date() : null,
    expiresAt: new Date(Date.now() + (paymentMethod === "cod" ? 30 * 24 * 60 * 60 * 1000 : env.paymentExpiryMinutes * 60 * 1000)),
  });

  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      if (summary.appliedCoupon?.code) {
        const now = new Date();

        const coupon = await Coupon.findOneAndUpdate(
          {
            code: summary.appliedCoupon.code,
            isActive: true,
            startsAt: { $lte: now },
            expiresAt: { $gt: now },
            $or: [
              { usageLimit: null },
              { usageLimit: { $exists: false } },
              { $expr: { $lt: ["$usedCount", "$usageLimit"] } },
            ],
          },
          { $inc: { usedCount: 1 } },
          { new: true, session }
        );

        if (!coupon) {
          throw new ApiError(
            409,
            "Coupon is no longer available. Please refresh your cart and try again."
          );
        }

        order.couponUsageReserved = true;
      }

      await reserveOrderStock(summary.items, session);

      // COD order is confirmed immediately, so coupon usage is consumed now.
      if (paymentMethod === "cod") {
        order.couponUsageReserved = false;
      }

      await order.save({ session });
    });
  } finally {
    await session.endSession();
  }

  if (paymentMethod === "cod") {
    const cartForCod = await Cart.findOne({ user: req.user._id });
    if (cartForCod) {
      cartForCod.items = [];
      cartForCod.couponCode = null;
      await cartForCod.save();
    }


    return res.status(201).json(
      new ApiResponse(201, { order, payment: null }, "COD order created successfully")
    );
  }
  let rzpOrder;
  try {
    rzpOrder = await razorpayClient.createOrder({
      amountInPaise,
      currency: "INR",
      receipt: orderNumber,
      notes: {
        orderNumber,
        userId: req.user._id.toString(),
      },
    });
  } catch (err) {
    await releaseOrderStock(order);
    await releaseCouponUsage(order);

    order.status = "failed";
    order.paymentStatus = "failed";
    order.statusHistory.push({
      status: "failed",
      note: "Razorpay order creation failed",
      changedAt: new Date(),
    });

    await order.save();
    throw err;
  }

  const payment = new Payment({
    order: order._id,
    user: req.user._id,
    provider: "razorpay",
    razorpayOrderId: rzpOrder.id,
    amount: total,
    amountInPaise,
    currency: "INR",
    status: "created",
  });

  await payment.save();

  res.status(201).json(
    new ApiResponse(
      201,
      {
        order,
        payment: {
          razorpayOrderId: payment.razorpayOrderId,
          amount: payment.amount,
          amountInPaise: payment.amountInPaise,
          currency: payment.currency,
          keyId: env.razorpayKeyId,
        },
      },
      "Checkout order created"
    )
  );
});




















