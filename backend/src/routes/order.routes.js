import { Router } from "express";
import {
  cancelMyOrder,
  getOrderAdminById,
  getOrderById,
  getOrderInvoice,
  getOrderTracking,
  listAllOrdersAdmin,
  listExchangesAdmin,
  listMyOrders,
  listReturnsAdmin,
  processExchangeAdmin,
  processReturnAdmin,
  requestExchange,
  requestReturn,
  updateOrderStatusAdmin,
} from "../controllers/order.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  exchangeRequestValidator,
  orderIdParamValidator,
  processExchangeValidator,
  processReturnValidator,
  returnRequestValidator,
  updateOrderStatusValidator,
} from "../validators/order.validator.js";

const router = Router();

router.use(authenticate);

router.get("/admin", authorizeRoles("admin"), listAllOrdersAdmin);
router.get("/returns/admin", authorizeRoles("admin"), listReturnsAdmin);
router.get("/exchanges/admin", authorizeRoles("admin"), listExchangesAdmin);
router.get(
  "/admin/:id",
  authorizeRoles("admin"),
  orderIdParamValidator,
  validate,
  getOrderAdminById
);
router.patch(
  "/returns/:returnId",
  authorizeRoles("admin"),
  processReturnValidator,
  validate,
  processReturnAdmin
);
router.patch(
  "/exchanges/:exchangeId",
  authorizeRoles("admin"),
  processExchangeValidator,
  validate,
  processExchangeAdmin
);

router.get("/", listMyOrders);
router.get("/:id", orderIdParamValidator, validate, getOrderById);
router.get("/:id/tracking", orderIdParamValidator, validate, getOrderTracking);
router.get("/:id/invoice", orderIdParamValidator, validate, getOrderInvoice);
router.post("/:id/cancel", orderIdParamValidator, validate, cancelMyOrder);
router.post("/:id/return", returnRequestValidator, validate, requestReturn);
router.post("/:id/exchange", exchangeRequestValidator, validate, requestExchange);

router.patch(
  "/:id/status",
  authorizeRoles("admin"),
  updateOrderStatusValidator,
  validate,
  updateOrderStatusAdmin
);

export default router;
