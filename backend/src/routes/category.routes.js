import { Router } from "express";
import {
  createCategory,
  deleteCategory,
  getCategory,
  listAllCategoriesAdmin,
  listCategories,
  updateCategory,
} from "../controllers/category.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  categoryIdParamValidator,
  createCategoryValidator,
  updateCategoryValidator,
} from "../validators/category.validator.js";

const router = Router();

router.get("/admin", authenticate, authorizeRoles("admin"), listAllCategoriesAdmin);
router.get("/", listCategories);
router.get("/:idOrSlug", getCategory);

router.post(
  "/",
  authenticate,
  authorizeRoles("admin"),
  createCategoryValidator,
  validate,
  createCategory
);
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("admin"),
  updateCategoryValidator,
  validate,
  updateCategory
);
router.delete(
  "/:id",
  authenticate,
  authorizeRoles("admin"),
  categoryIdParamValidator,
  validate,
  deleteCategory
);

export default router;
