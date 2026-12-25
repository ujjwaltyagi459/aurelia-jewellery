import { Banner } from "../models/Banner.js";
import { Reel } from "../models/Reel.js";
import { Occasion } from "../models/Occasion.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const models = { banners: Banner, reels: Reel, occasions: Occasion };

const getPublicLimit = (value, fallback = 20, maximum = 50) => {
  const parsed = Number.parseInt(value, 10);

  if (!Number.isInteger(parsed) || parsed < 1) return fallback;

  return Math.min(parsed, maximum);
};

export const listBanners = asyncHandler(async (req, res) => {
  const now = new Date();
  const placement = req.query.placement;

  if (placement && !["hero", "promo"].includes(placement)) {
    throw new ApiError(422, "placement must be hero or promo");
  }

  const filter = {
    isActive: true,
    ...(placement ? { placement } : {}),
    $and: [
      { $or: [{ startsAt: null }, { startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
      { $or: [{ expiresAt: null }, { expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }] }
    ]
  };

  const banners = await Banner.find(filter)
    .sort({ displayOrder: 1, createdAt: -1 })
    .limit(getPublicLimit(req.query.limit, 10, 30));

  res.status(200).json(new ApiResponse(200, { banners }, "Banners fetched"));
});

export const listReels = asyncHandler(async (req, res) => {
  const reels = await Reel.find({ isActive: true })
    .populate("product", "name slug images currentPrice")
    .sort({ displayOrder: 1, createdAt: -1 })
    .limit(getPublicLimit(req.query.limit, 12, 30));

  res.status(200).json(new ApiResponse(200, { reels }, "Reels fetched"));
});

export const listOccasions = asyncHandler(async (req, res) => {
  const occasions = await Occasion.find({ isActive: true })
    .sort({ displayOrder: 1, name: 1 })
    .limit(getPublicLimit(req.query.limit, 20, 50));

  res.status(200).json(new ApiResponse(200, { occasions }, "Occasions fetched"));
});

export const createHomepageContent = asyncHandler(async (req, res) => {
  const Model = models[req.params.type];
  if (!Model) throw new ApiError(404, "Content type not found");

  const document = await Model.create(req.body);
  res.status(201).json(new ApiResponse(201, { item: document }, "Content created"));
});

export const updateHomepageContent = asyncHandler(async (req, res) => {
  const Model = models[req.params.type];
  if (!Model) throw new ApiError(404, "Content type not found");

  const document = await Model.findByIdAndUpdate(
    req.params.id,
    { $set: req.body },
    { new: true, runValidators: true }
  );
  if (!document) throw new ApiError(404, "Content not found");

  res.status(200).json(new ApiResponse(200, { item: document }, "Content updated"));
});

export const deleteHomepageContent = asyncHandler(async (req, res) => {
  const Model = models[req.params.type];
  if (!Model) throw new ApiError(404, "Content type not found");

  const document = await Model.findByIdAndDelete(req.params.id);
  if (!document) throw new ApiError(404, "Content not found");

  res.status(200).json(new ApiResponse(200, null, "Content deleted"));
});

