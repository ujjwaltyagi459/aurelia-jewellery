import { Router } from "express";
import {
  getAdminDashboard,
  getAdminSalesReport,
  getAdminUsers,
  getAdminUserById,
  updateAdminUserStatus,
  getAdminLowStockProducts,
  adjustAdminProductStock,
  getAdminInventoryAuditLogs,
} from "../controllers/admin.controller.js";
import {
  adminLogin,
  getAdminMe,
  getStoreSettings,
  updateStoreSettings,
} from "../controllers/adminAuth.controller.js";
import {
  authenticate,
  authorizeRoles,
} from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import { loginValidator } from "../validators/auth.validator.js";

const router = Router();

router.post("/login", loginValidator, validate, adminLogin);

router.use(authenticate);
router.use(authorizeRoles("admin"));

router.get("/me", getAdminMe);
router.get("/settings", getStoreSettings);
router.patch("/settings", updateStoreSettings);

router.get("/dashboard", getAdminDashboard);
router.get("/reports/sales", getAdminSalesReport);

router.get("/users", getAdminUsers);
router.get("/users/:userId", getAdminUserById);
router.patch("/users/:userId/status", updateAdminUserStatus);

router.get("/inventory/low-stock", getAdminLowStockProducts);
router.get("/inventory/audit-logs", getAdminInventoryAuditLogs);
router.patch("/inventory/:productId/stock", adjustAdminProductStock);

export default router;
