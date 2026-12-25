import { body } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

export const orderIdParamValidator = [...mongoIdValidator("id")];

export const updateOrderStatusValidator = [
  ...mongoIdValidator("id"),
  body("status")
    .isIn([
      "confirmed",
      "processing",
      "shipped",
      "delivered",
      "failed",
      "cancelled",
      "expired",
    ])
    .withMessage("Invalid order status"),
  body("note").optional().isString().withMessage("note must be a string"),
  body("tracking").optional().isObject().withMessage("tracking must be an object"),
];

export const returnRequestValidator = [
  ...mongoIdValidator("id"),
  body("reason")
    .trim()
    .notEmpty()
    .withMessage("Return reason is required")
    .isLength({ max: 500 })
    .withMessage("Return reason must be at most 500 characters"),
];

export const processReturnValidator = [
  ...mongoIdValidator("returnId"),
  body("status")
    .optional()
    .isIn(["requested", "approved", "rejected", "picked_up", "refunded"])
    .withMessage("Invalid return status"),
  body("refundStatus")
    .optional()
    .isIn(["pending", "initiated", "completed", "failed"])
    .withMessage("Invalid refundStatus"),
];

export const exchangeRequestValidator = [
  ...mongoIdValidator("id"),
  body("reason")
    .trim()
    .notEmpty()
    .withMessage("Exchange reason is required")
    .isLength({ max: 500 })
    .withMessage("Exchange reason must be at most 500 characters"),
];

export const processExchangeValidator = [
  ...mongoIdValidator("exchangeId"),
  body("status")
    .optional()
    .isIn(["requested", "valued", "approved", "rejected", "completed"])
    .withMessage("Invalid exchange status"),
  body("valuation").optional().isObject().withMessage("valuation must be an object"),
  body("valuation.exchangeValue")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("exchangeValue must be >= 0"),
];
