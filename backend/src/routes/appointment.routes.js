import { Router } from "express";
import {
  bookAppointment,
  cancelAppointment,
  deleteAppointmentAdmin,
  listAllAppointmentsAdmin,
  listMyAppointments,
  manageAppointmentAdmin,
} from "../controllers/appointment.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  appointmentIdValidator,
  bookAppointmentValidator,
  manageAppointmentValidator,
} from "../validators/appointment.validator.js";

const router = Router();

router.use(authenticate);

router.get("/admin", authorizeRoles("admin"), listAllAppointmentsAdmin);
router.post("/", bookAppointmentValidator, validate, bookAppointment);
router.get("/", listMyAppointments);
router.post("/:id/cancel", appointmentIdValidator, validate, cancelAppointment);
router.patch(
  "/:id",
  authorizeRoles("admin"),
  manageAppointmentValidator,
  validate,
  manageAppointmentAdmin
);
router.delete(
  "/:id",
  authorizeRoles("admin"),
  appointmentIdValidator,
  validate,
  deleteAppointmentAdmin
);

export default router;
