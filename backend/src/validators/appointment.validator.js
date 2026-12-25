import { body } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

export const appointmentIdValidator = [...mongoIdValidator("id")];

export const bookAppointmentValidator = [
  body("type")
    .optional()
    .isIn(["in_store", "virtual_consultation"])
    .withMessage("type must be in_store or virtual_consultation"),
  body("preferredDate")
    .isISO8601()
    .withMessage("preferredDate must be a valid ISO8601 date"),
  body("timeSlot")
    .trim()
    .notEmpty()
    .withMessage("timeSlot is required")
    .isLength({ max: 50 })
    .withMessage("timeSlot must be at most 50 characters"),
  body("storeLocation")
    .optional()
    .trim()
    .isLength({ max: 150 })
    .withMessage("storeLocation must be at most 150 characters"),
  body("notes")
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage("notes must be at most 500 characters"),
];

export const manageAppointmentValidator = [
  ...mongoIdValidator("id"),
  body("status")
    .optional()
    .isIn(["scheduled", "confirmed", "completed", "cancelled"])
    .withMessage("Invalid appointment status"),
  body("adminNote")
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage("adminNote must be at most 500 characters"),
];
