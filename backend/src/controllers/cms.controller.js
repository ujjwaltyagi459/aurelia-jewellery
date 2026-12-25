import { CMS_TYPES, CmsItem } from "../models/CmsItem.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const assertValidType = (type) => {
  if (!CMS_TYPES.includes(type)) {
    throw new ApiError(
      400,
      `Invalid CMS type '${type}'. Allowed: ${CMS_TYPES.join(", ")}`
    );
  }
};

export const getPublicStorefront = asyncHandler(async (_req, res) => {
  const items = await CmsItem.find({ isActive: true }).sort({
    displayOrder: 1,
    createdAt: -1,
  });

  const storefront = {};
  for (const type of CMS_TYPES) {
    storefront[type] = items.filter((item) => item.type === type);
  }

  res
    .status(200)
    .json(new ApiResponse(200, { storefront }, "Storefront CMS fetched"));
});

export const listPublicCmsByType = asyncHandler(async (req, res) => {
  const { type } = req.params;
  assertValidType(type);

  const items = await CmsItem.find({ type, isActive: true }).sort({
    displayOrder: 1,
    createdAt: -1,
  });

  res.status(200).json(new ApiResponse(200, { items }, "CMS items fetched"));
});

export const listBanners = asyncHandler(async (req, res) => {
  const { placement } = req.query;
  const typeFilter =
    placement === "hero"
      ? "hero-banners"
      : placement === "promo"
        ? "promo-banners"
        : { $in: ["hero-banners", "promo-banners"] };

  const banners = await CmsItem.find({ type: typeFilter, isActive: true }).sort({
    displayOrder: 1,
    createdAt: -1,
  });

  res.status(200).json(new ApiResponse(200, { banners }, "Banners fetched"));
});

export const listReels = asyncHandler(async (_req, res) => {
  const reels = await CmsItem.find({
    type: "style-stories",
    isActive: true,
  }).sort({ displayOrder: 1, createdAt: -1 });

  res.status(200).json(new ApiResponse(200, { reels }, "Style reels fetched"));
});

export const listOccasions = asyncHandler(async (_req, res) => {
  const occasions = await CmsItem.find({
    type: "occasions",
    isActive: true,
  }).sort({ displayOrder: 1, createdAt: -1 });

  res
    .status(200)
    .json(new ApiResponse(200, { occasions }, "Occasions fetched"));
});

export const listAdminCmsByType = asyncHandler(async (req, res) => {
  const { type } = req.params;
  assertValidType(type);

  const items = await CmsItem.find({ type }).sort({
    displayOrder: 1,
    createdAt: -1,
  });

  res.status(200).json(new ApiResponse(200, { items }, "Admin CMS items fetched"));
});

export const createAdminCmsItem = asyncHandler(async (req, res) => {
  const { type } = req.params;
  assertValidType(type);

  const item = new CmsItem({
    ...req.body,
    type,
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });

  await item.save();

  res.status(201).json(new ApiResponse(201, { item }, "CMS item created"));
});

export const updateAdminCmsItem = asyncHandler(async (req, res) => {
  const { type, id } = req.params;
  assertValidType(type);

  const item = await CmsItem.findOne({ _id: id, type });
  if (!item) {
    throw new ApiError(404, "CMS item not found");
  }

  const allowed = [
    "title",
    "subtitle",
    "description",
    "imageUrl",
    "videoUrl",
    "linkUrl",
    "ctaText",
    "badge",
    "icon",
    "displayOrder",
    "isActive",
    "metadata",
  ];
  for (const field of allowed) {
    if (req.body[field] !== undefined) {
      item[field] = req.body[field];
    }
  }
  item.updatedBy = req.user._id;
  await item.save();

  res.status(200).json(new ApiResponse(200, { item }, "CMS item updated"));
});

export const deleteAdminCmsItem = asyncHandler(async (req, res) => {
  const { type, id } = req.params;
  assertValidType(type);

  const item = await CmsItem.findOneAndDelete({ _id: id, type });
  if (!item) {
    throw new ApiError(404, "CMS item not found");
  }

  res.status(200).json(new ApiResponse(200, null, "CMS item deleted"));
});
