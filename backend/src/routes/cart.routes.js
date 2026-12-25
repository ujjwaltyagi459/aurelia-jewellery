import { Router } from "express";
import {
  addToCart,
  applyCoupon,
  clearCart,
  getCart,
  mergeCart,
  removeCartItem,
  removeCoupon,
  updateCartItem,
} from "../controllers/cart.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  addToCartValidator,
  applyCouponValidator,
  cartItemIdValidator,
  gstTypeQueryValidator,
  mergeCartValidator,
  updateCartItemValidator,
} from "../validators/cart.validator.js";

const router = Router();

router.use(authenticate);

router.get("/", gstTypeQueryValidator, validate, getCart);
router.post("/merge", mergeCart);
router.post("/items", addToCartValidator, validate, addToCart);
router.patch("/items/:itemId", updateCartItemValidator, validate, updateCartItem);
router.delete("/items/:itemId", cartItemIdValidator, validate, removeCartItem);
router.delete("/", gstTypeQueryValidator, validate, clearCart);

router.post("/coupon", applyCouponValidator, validate, applyCoupon);
router.delete("/coupon", gstTypeQueryValidator, validate, removeCoupon);

export default router;

