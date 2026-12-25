import { Router } from "express";
import {
  createAdminCmsItem,
  deleteAdminCmsItem,
  listAdminCmsByType,
  updateAdminCmsItem,
} from "../controllers/cms.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { mongoIdValidator } from "../validators/common.validator.js";

const router = Router();

router.use(authenticate, authorizeRoles("admin"));

router.get("/:type", listAdminCmsByType);
router.post("/:type", createAdminCmsItem);
router.patch("/:type/:id", mongoIdValidator("id"), validate, updateAdminCmsItem);
router.delete("/:type/:id", mongoIdValidator("id"), validate, deleteAdminCmsItem);

export default router;
