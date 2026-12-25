import { Router } from "express";
import {
  createReview,
  deleteReview,
  listProductReviews,
  updateReview,
} from "../controllers/review.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  createReviewValidator,
  reviewIdValidator,
  reviewProductIdValidator,
  updateReviewValidator,
} from "../validators/review.validator.js";

const router = Router();

router.get(
  "/product/:productId",
  reviewProductIdValidator,
  validate,
  listProductReviews
);
router.post("/", authenticate, createReviewValidator, validate, createReview);
router.patch("/:id", authenticate, updateReviewValidator, validate, updateReview);
router.delete("/:id", authenticate, reviewIdValidator, validate, deleteReview);

export default router;
