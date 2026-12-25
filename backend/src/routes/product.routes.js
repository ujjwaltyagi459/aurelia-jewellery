import { Router } from "express";
import {
  createProduct,
  deleteProduct,
  getProductBySlug,
  getRelatedProducts,
  listAllProductsAdmin,
  listProducts,
  updateProduct,
} from "../controllers/product.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  createProductValidator,
  listProductsQueryValidator,
  productIdParamValidator,
  updateProductValidator,
} from "../validators/product.validator.js";

const router = Router();

router.get(
  "/admin",
  authenticate,
  authorizeRoles("admin"),
  listProductsQueryValidator,
  validate,
  listAllProductsAdmin
);
router.get("/", listProductsQueryValidator, validate, listProducts);
router.get("/:slug/related", getRelatedProducts);
router.get("/:slug", getProductBySlug);

router.post(
  "/",
  authenticate,
  authorizeRoles("admin"),
  createProductValidator,
  validate,
  createProduct
);
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("admin"),
  updateProductValidator,
  validate,
  updateProduct
);
router.delete(
  "/:id",
  authenticate,
  authorizeRoles("admin"),
  productIdParamValidator,
  validate,
  deleteProduct
);

export default router;

