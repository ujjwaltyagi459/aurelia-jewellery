import { Router } from "express";
import {
  deleteEnquiryAdmin,
  listEnquiriesAdmin,
  manageEnquiryAdmin,
  submitEnquiry,
  trackEnquiry,
} from "../controllers/enquiry.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  enquiryIdValidator,
  manageEnquiryValidator,
  submitEnquiryValidator,
  trackEnquiryValidator,
} from "../validators/enquiry.validator.js";

const router = Router();

router.post("/", submitEnquiryValidator, validate, submitEnquiry);
router.get(
  "/track/:ticketNumber",
  trackEnquiryValidator,
  validate,
  trackEnquiry
);
router.get("/admin", authenticate, authorizeRoles("admin"), listEnquiriesAdmin);
router.patch(
  "/:id",
  authenticate,
  authorizeRoles("admin"),
  manageEnquiryValidator,
  validate,
  manageEnquiryAdmin
);
router.delete(
  "/:id",
  authenticate,
  authorizeRoles("admin"),
  enquiryIdValidator,
  validate,
  deleteEnquiryAdmin
);

export default router;
