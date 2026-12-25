import { Router } from "express";
import { getProductPriceBreakup } from "../controllers/pricing.controller.js";
import { validate } from "../middleware/validate.middleware.js";
import { priceBreakupValidator } from "../validators/pricing.validator.js";

const router = Router();

router.post("/breakup", priceBreakupValidator, validate, getProductPriceBreakup);

export default router;
