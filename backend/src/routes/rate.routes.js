import { Router } from "express";
import {
  getLiveRates,
  getRateHistory,
  upsertRate,
} from "../controllers/pricing.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  rateHistoryParamsValidator,
  upsertRateValidator,
} from "../validators/pricing.validator.js";

const router = Router();

router.get("/", getLiveRates);
router.get("/:metal/:purity/history", rateHistoryParamsValidator, validate, getRateHistory);
router.put(
  "/",
  authenticate,
  authorizeRoles("admin"),
  upsertRateValidator,
  validate,
  upsertRate
);

export default router;
