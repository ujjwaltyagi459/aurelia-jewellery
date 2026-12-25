import { Router } from "express";
import {
  createCoupon,
  deleteCoupon,
  listCoupons,
  listActiveCoupons,
  updateCoupon,
} from "../controllers/coupon.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  couponIdParamValidator,
  createCouponValidator,
  updateCouponValidator,
} from "../validators/coupon.validator.js";

const router = Router();

router.get("/active", listActiveCoupons);
router.use(authenticate, authorizeRoles("admin"));

router.get("/", listCoupons);
router.post("/", createCouponValidator, validate, createCoupon);
router.patch("/:id", updateCouponValidator, validate, updateCoupon);
router.delete("/:id", couponIdParamValidator, validate, deleteCoupon);

export default router;

