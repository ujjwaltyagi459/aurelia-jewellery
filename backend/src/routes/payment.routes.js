import { Router } from "express";
import {
  handleRazorpayWebhook,
  markPaymentFailure,
  verifyPayment,
} from "../controllers/payment.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  paymentFailureValidator,
  verifyPaymentValidator,
} from "../validators/payment.validator.js";

const router = Router();

router.post("/webhook", handleRazorpayWebhook);
router.post("/verify", authenticate, verifyPaymentValidator, validate, verifyPayment);
router.post("/failure", authenticate, paymentFailureValidator, validate, markPaymentFailure);

export default router;
