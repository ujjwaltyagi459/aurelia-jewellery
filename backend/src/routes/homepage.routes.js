import { Router } from "express";
import {
  listBanners,
  listReels,
  listOccasions,
  createHomepageContent,
  updateHomepageContent,
  deleteHomepageContent
} from "../controllers/homepage.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";

const router = Router();

router.get("/banners", listBanners);
router.get("/reels", listReels);
router.get("/stories", listReels);
router.get("/occasions", listOccasions);

router.post("/admin/:type(banners|reels|stories|occasions)", authenticate, authorizeRoles("admin"), createHomepageContent);
router.patch("/admin/:type(banners|reels|stories|occasions)/:id", authenticate, authorizeRoles("admin"), updateHomepageContent);
router.delete("/admin/:type(banners|reels|stories|occasions)/:id", authenticate, authorizeRoles("admin"), deleteHomepageContent);

export default router;

