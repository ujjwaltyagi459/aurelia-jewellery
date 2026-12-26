import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { Review } from "../models/Review.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const listProductReviews = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
  const skip = (page - 1) * limit;

  const filter = { product: productId, isVisible: true };
  const [reviews, total] = await Promise.all([
    Review.find(filter)
      .populate("user", "name")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Review.countDocuments(filter),
  ]);

  const averageRating =
    reviews.length > 0
      ? Math.round(
          (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length) * 10
        ) / 10
      : 0;

  res.status(200).json(
    new ApiResponse(
      200,
      {
        reviews,
        summary: { averageRating, totalReviews: total },
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
      },
      "Product reviews fetched"
    )
  );
});

export const createReview = asyncHandler(async (req, res) => {
  const { productId, rating, title = "", comment } = req.body;

  const product = await Product.findOne({ _id: productId, status: "active" });
  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  const existing = await Review.findOne({
    product: productId,
    user: req.user._id,
  });
  if (existing) {
    throw new ApiError(409, "You have already reviewed this product");
  }

  const verifiedOrder = await Order.exists({
    user: req.user._id,
    status: "delivered",
    "items.product": productId,
  });

  if (!verifiedOrder) {
    throw new ApiError(
      403,
      "Only customers who have purchased and received this product can submit a review"
    );
  }

  const review = new Review({
    product: productId,
    user: req.user._id,
    rating: Number(rating),
    title: title.trim(),
    comment: comment.trim(),
    isVerifiedPurchase: true,
  });

  await review.save();

  res.status(201).json(new ApiResponse(201, { review }, "Review created"));
});

export const updateReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) {
    throw new ApiError(404, "Review not found");
  }

  if (String(review.user) !== String(req.user._id)) {
    throw new ApiError(403, "Forbidden: you can only update your own review");
  }

  const { rating, title, comment } = req.body;
  if (rating !== undefined) review.rating = Number(rating);
  if (title !== undefined) review.title = title.trim();
  if (comment !== undefined) review.comment = comment.trim();

  await review.save();

  res.status(200).json(new ApiResponse(200, { review }, "Review updated"));
});

export const deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) {
    throw new ApiError(404, "Review not found");
  }

  if (
    req.user.role !== "admin" &&
    String(review.user) !== String(req.user._id)
  ) {
    throw new ApiError(403, "Forbidden: you cannot delete this review");
  }

  await Review.findByIdAndDelete(review._id);

  res.status(200).json(new ApiResponse(200, null, "Review deleted"));
});
