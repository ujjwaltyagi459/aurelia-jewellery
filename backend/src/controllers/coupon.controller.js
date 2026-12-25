import { Coupon } from "../models/Coupon.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const listCoupons = asyncHandler(async (_req, res) => {
  const coupons = await Coupon.find().sort({ createdAt: -1 });
  res.status(200).json(new ApiResponse(200, { coupons }, "Coupons fetched"));
});

export const createCoupon = asyncHandler(async (req, res) => {
  const {
    code,
    description,
    discountType,
    discountValue,
    maxDiscount,
    minOrderAmount,
    applicableCategories,
    usageLimit,
    startsAt,
    expiresAt,
    isActive,
  } = req.body;

  const normalizedCode = code.trim().toUpperCase();
  const existing = await Coupon.findOne({ code: normalizedCode });
  if (existing) {
    throw new ApiError(409, "A coupon with this code already exists");
  }

  if (new Date(expiresAt) <= new Date(startsAt)) {
    throw new ApiError(422, "expiresAt must be after startsAt");
  }

  if (discountType === "percentage" && Number(discountValue) > 100) {
    throw new ApiError(422, "Percentage discount cannot exceed 100");
  }

  const coupon = new Coupon({
    code: normalizedCode,
    ...(description !== undefined && { description: description.trim() }),
    discountType,
    discountValue,
    ...(maxDiscount !== undefined && { maxDiscount }),
    ...(minOrderAmount !== undefined && { minOrderAmount }),
    ...(applicableCategories !== undefined && { applicableCategories }),
    ...(usageLimit !== undefined && { usageLimit }),
    startsAt: new Date(startsAt),
    expiresAt: new Date(expiresAt),
    ...(isActive !== undefined && { isActive }),
    createdBy: req.user._id,
  });

  await coupon.save();

  res.status(201).json(new ApiResponse(201, { coupon }, "Coupon created"));
});

export const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) {
    throw new ApiError(404, "Coupon not found");
  }

  const {
    code,
    description,
    discountType,
    discountValue,
    maxDiscount,
    minOrderAmount,
    applicableCategories,
    usageLimit,
    startsAt,
    expiresAt,
    isActive,
  } = req.body;

  if (code !== undefined) {
    const normalizedCode = code.trim().toUpperCase();
    if (normalizedCode !== coupon.code) {
      const existing = await Coupon.findOne({
        code: normalizedCode,
        _id: { $ne: coupon._id },
      });
      if (existing) {
        throw new ApiError(409, "A coupon with this code already exists");
      }
      coupon.code = normalizedCode;
    }
  }

  const nextStartsAt = startsAt ? new Date(startsAt) : coupon.startsAt;
  const nextExpiresAt = expiresAt ? new Date(expiresAt) : coupon.expiresAt;
  if (nextExpiresAt <= nextStartsAt) {
    throw new ApiError(422, "expiresAt must be after startsAt");
  }

  const nextType = discountType ?? coupon.discountType;
  const nextValue = discountValue ?? coupon.discountValue;
  if (nextType === "percentage" && Number(nextValue) > 100) {
    throw new ApiError(422, "Percentage discount cannot exceed 100");
  }

  if (description !== undefined) coupon.description = description.trim();
  if (discountType !== undefined) coupon.discountType = discountType;
  if (discountValue !== undefined) coupon.discountValue = discountValue;
  if (maxDiscount !== undefined) coupon.maxDiscount = maxDiscount;
  if (minOrderAmount !== undefined) coupon.minOrderAmount = minOrderAmount;
  if (applicableCategories !== undefined)
    coupon.applicableCategories = applicableCategories;
  if (usageLimit !== undefined) coupon.usageLimit = usageLimit;
  if (startsAt !== undefined) coupon.startsAt = nextStartsAt;
  if (expiresAt !== undefined) coupon.expiresAt = nextExpiresAt;
  if (isActive !== undefined) coupon.isActive = isActive;

  await coupon.save();

  res.status(200).json(new ApiResponse(200, { coupon }, "Coupon updated"));
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id);
  if (!coupon) {
    throw new ApiError(404, "Coupon not found");
  }

  res.status(200).json(new ApiResponse(200, null, "Coupon deleted"));
});


export const listActiveCoupons = asyncHandler(async (_req, res) => {
  const now = new Date();

  const coupons = await Coupon.find({
    isActive: true,
    startsAt: { $lte: now },
    expiresAt: { $gt: now },
    $or: [
      { usageLimit: null },
      { usageLimit: { $exists: false } },
      { $expr: { $lt: ["$usedCount", "$usageLimit"] } }
    ]
  })
    .select("code description discountType discountValue maxDiscount minOrderAmount startsAt expiresAt")
    .sort({ expiresAt: 1 });

  res.status(200).json(
    new ApiResponse(200, { coupons }, "Active coupons fetched")
  );
});
