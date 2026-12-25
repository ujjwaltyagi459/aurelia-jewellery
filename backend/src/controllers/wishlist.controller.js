import { Wishlist } from "../models/Wishlist.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const getOrCreateWishlist = async (userId) => {
  let wishlist = await Wishlist.findOne({ user: userId });
  if (!wishlist) {
    wishlist = new Wishlist({ user: userId, items: [] });
    await wishlist.save();
  }
  return wishlist;
};

export const getWishlist = asyncHandler(async (req, res) => {
  const wishlist = await getOrCreateWishlist(req.user._id);
  res
    .status(200)
    .json(new ApiResponse(200, { wishlist }, "Wishlist fetched"));
});

export const addToWishlist = asyncHandler(async (req, res) => {
  const { productId } = req.body;
  const product = await Product.findOne({ _id: productId });
  if (!product) {
    throw new ApiError(404, "Product not found");
  }
  if (product.status !== "active") {
    throw new ApiError(400, "Inactive product cannot be added to wishlist");
  }

  const wishlist = await getOrCreateWishlist(req.user._id);
  const exists = wishlist.items.some(
    (item) => String(item.product) === String(productId)
  );
  if (exists) {
    throw new ApiError(409, "Product is already in your wishlist");
  }

  wishlist.items.push({ product: productId, addedAt: new Date() });
  await wishlist.save();

  res
    .status(201)
    .json(new ApiResponse(201, { wishlist }, "Product added to wishlist"));
});

export const removeFromWishlist = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const wishlist = await getOrCreateWishlist(req.user._id);

  const initialLength = wishlist.items.length;
  wishlist.items = wishlist.items.filter(
    (item) => String(item.product) !== String(productId)
  );

  if (wishlist.items.length === initialLength) {
    throw new ApiError(404, "Product not found in wishlist");
  }

  await wishlist.save();

  res
    .status(200)
    .json(new ApiResponse(200, { wishlist }, "Product removed from wishlist"));
});
