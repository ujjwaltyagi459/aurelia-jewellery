import { Router } from "express";
import { checkShippingAvailability } from "../controllers/shipping.controller.js";

const router = Router();

router.get("/check", checkShippingAvailability);

export default router;