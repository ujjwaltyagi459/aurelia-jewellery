import { Router } from "express";
import {
  createSupportTicket,
  deleteSupportTicketAdmin,
  getSupportTicketById,
  listAllSupportTicketsAdmin,
  listMySupportTickets,
  manageSupportTicketAdmin,
} from "../controllers/support.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  createSupportValidator,
  manageSupportValidator,
  supportIdValidator,
} from "../validators/support.validator.js";

const router = Router();

router.use(authenticate);

router.get("/admin", authorizeRoles("admin"), listAllSupportTicketsAdmin);
router.post("/", createSupportValidator, validate, createSupportTicket);
router.get("/", listMySupportTickets);
router.get("/:id", supportIdValidator, validate, getSupportTicketById);
router.patch(
  "/:id",
  authorizeRoles("admin"),
  manageSupportValidator,
  validate,
  manageSupportTicketAdmin
);
router.delete(
  "/:id",
  authorizeRoles("admin"),
  supportIdValidator,
  validate,
  deleteSupportTicketAdmin
);

export default router;
