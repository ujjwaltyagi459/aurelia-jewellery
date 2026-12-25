import { Router } from "express";
import {
  addToWishlist,
  getWishlist,
  removeFromWishlist,
} from "../controllers/wishlist.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  addToWishlistValidator,
  wishlistProductIdValidator,
} from "../validators/wishlist.validator.js";

const router = Router();

router.use(authenticate);

router.get("/", getWishlist);
router.post("/items", addToWishlistValidator, validate, addToWishlist);
router.delete(
  "/items/:productId",
  wishlistProductIdValidator,
  validate,
  removeFromWishlist
);

export default router;
