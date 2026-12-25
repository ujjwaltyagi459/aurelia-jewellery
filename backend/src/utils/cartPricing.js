import { Product } from "../models/Product.js";
import { MetalRate } from "../models/MetalRate.js";
import { Coupon } from "../models/Coupon.js";
import { ApiError } from "./ApiError.js";
import {
  calculateGstBreakdown,
  calculateProductPrice,
  roundCurrency,
} from "./pricing.js";

export const validateAndCalculateCoupon = ({
  coupon,
  pricedItems,
  subtotal,
  now = new Date(),
}) => {
  if (!coupon || !coupon.isActive) {
    throw new ApiError(400, "Coupon is invalid or inactive");
  }

  if (new Date(coupon.startsAt) > now) {
    throw new ApiError(400, "Coupon is not active yet");
  }

  if (new Date(coupon.expiresAt) <= now) {
    throw new ApiError(400, "Coupon has expired");
  }

  if (
    coupon.usageLimit !== null &&
    coupon.usageLimit !== undefined &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    throw new ApiError(400, "Coupon usage limit has been reached");
  }

  if (subtotal < (coupon.minOrderAmount || 0)) {
    throw new ApiError(
      400,
      `Minimum order amount of ${coupon.minOrderAmount} is required for this coupon`
    );
  }

  let eligibleSubtotal = subtotal;
  const categories = coupon.applicableCategories || [];
  if (categories.length > 0) {
    const allowedSet = new Set(categories.map((c) => String(c)));
    eligibleSubtotal = roundCurrency(
      pricedItems
        .filter((item) => allowedSet.has(String(item.categoryId)))
        .reduce((sum, item) => sum + item.lineSubtotal, 0)
    );

    if (eligibleSubtotal <= 0) {
      throw new ApiError(
        400,
        "Coupon is not applicable to any items in your cart"
      );
    }
  }

  let rawDiscount = 0;
  if (coupon.discountType === "percentage") {
    const pct = Math.min(100, Math.max(0, Number(coupon.discountValue)));
    rawDiscount = (eligibleSubtotal * pct) / 100;
  } else {
    rawDiscount = Number(coupon.discountValue);
  }

  if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) {
    rawDiscount = Math.min(rawDiscount, Number(coupon.maxDiscount));
  }

  const discountAmount = Math.min(
    eligibleSubtotal,
    Math.max(0, roundCurrency(rawDiscount))
  );

  return {
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    discountAmount,
  };
};

export const buildCartSummary = async (cart, gstType = "cgst_sgst") => {
  const pricedItems = [];

  for (const item of cart.items || []) {
    const product = await Product.findOne({ _id: item.product });
    if (!product || product.status !== "active") {
      throw new ApiError(
        400,
        `Product in cart is no longer available`
      );
    }

    const metalRate = await MetalRate.findOne({
      metal: product.metal,
      purity: product.purity,
      isActive: true,
    });
    if (!metalRate) {
      throw new ApiError(
        404,
        `Active metal rate not configured for ${product.metal} ${product.purity}`
      );
    }

    const calc = calculateProductPrice({
      product,
      ratePerGram: metalRate.ratePerGram,
      variantId: item.variantId,
      quantity: item.quantity,
      gstType,
    });

    pricedItems.push({
      _id: item._id,
      productId: product._id,
      sku: product.sku,
      name: product.name,
      slug: product.slug,
      categoryId: product.category,
      variantId: item.variantId || null,
      quantity: item.quantity,
      unitPrice: calc.breakdown.unitSubtotal,
      lineSubtotal: calc.breakdown.subtotal,
      breakdown: calc.breakdown,
    });
  }

  const subtotal = roundCurrency(
    pricedItems.reduce((sum, item) => sum + item.lineSubtotal, 0)
  );

  let discount = 0;
  let appliedCoupon = null;
  let couponError = null;

  if (cart.couponCode && pricedItems.length > 0) {
    const coupon = await Coupon.findOne({ code: cart.couponCode });
    try {
      const result = validateAndCalculateCoupon({
        coupon,
        pricedItems,
        subtotal,
      });
      discount = result.discountAmount;
      appliedCoupon = result;
    } catch (err) {
      couponError = err.message;
    }
  }

  const taxableAmount = roundCurrency(Math.max(0, subtotal - discount));
  const gst = calculateGstBreakdown(taxableAmount, gstType);
  const total = roundCurrency(taxableAmount + gst.totalGst);

  return {
    _id: cart._id,
    user: cart.user,
    items: pricedItems,
    currency: "INR",
    subtotal,
    discount,
    taxableAmount,
    gst,
    total,
    appliedCoupon,
    ...(couponError && { couponError }),
  };
};

