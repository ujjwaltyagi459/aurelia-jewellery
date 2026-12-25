import { body, query } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

export const enquiryIdValidator = [...mongoIdValidator("id")];

export const submitEnquiryValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("name is required")
    .isLength({ max: 100 })
    .withMessage("name must be at most 100 characters"),
  body("email")
    .trim()
    .notEmpty()
    .withMessage("email is required")
    .isEmail()
    .withMessage("Valid email is required"),
  body("subject")
    .trim()
    .notEmpty()
    .withMessage("subject is required")
    .isLength({ max: 200 })
    .withMessage("subject must be at most 200 characters"),
  body("message")
    .trim()
    .notEmpty()
    .withMessage("message is required")
    .isLength({ max: 2000 })
    .withMessage("message must be at most 2000 characters"),
];

export const trackEnquiryValidator = [
  query("email")
    .trim()
    .notEmpty()
    .withMessage("email query parameter is required")
    .isEmail()
    .withMessage("Valid email is required"),
];

export const manageEnquiryValidator = [
  ...mongoIdValidator("id"),
  body("status")
    .optional()
    .isIn(["open", "in_progress", "resolved", "closed"])
    .withMessage("Invalid enquiry status"),
  body("adminResponse")
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage("adminResponse must be at most 2000 characters"),
];
