import { Router } from "express";
import {
  getPublicStorefront,
  listPublicCmsByType,
} from "../controllers/cms.controller.js";

const router = Router();

router.get("/storefront", getPublicStorefront);
router.get("/:type", listPublicCmsByType);

export default router;
