import { Router } from "express";
import {
  createCheckoutOrder,
  getCheckoutSummary,
} from "../controllers/checkout.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { checkoutValidator } from "../validators/checkout.validator.js";

const router = Router();

router.use(authenticate);

router.post("/summary", checkoutValidator, validate, getCheckoutSummary);
router.post("/orders", checkoutValidator, validate, createCheckoutOrder);

export default router;
