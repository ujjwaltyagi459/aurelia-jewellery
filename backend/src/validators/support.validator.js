import { body } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

export const supportIdValidator = [...mongoIdValidator("id")];

export const createSupportValidator = [
  body("orderId")
    .optional({ values: "null" })
    .isMongoId()
    .withMessage("Invalid orderId"),
  body("category")
    .optional()
    .isIn(["order", "payment", "product", "return_exchange", "general"])
    .withMessage("Invalid support category"),
  body("subject")
    .trim()
    .notEmpty()
    .withMessage("subject is required")
    .isLength({ max: 200 })
    .withMessage("subject must be at most 200 characters"),
  body("description")
    .trim()
    .notEmpty()
    .withMessage("description is required")
    .isLength({ max: 2000 })
    .withMessage("description must be at most 2000 characters"),
  body("priority")
    .optional()
    .isIn(["low", "medium", "high"])
    .withMessage("priority must be low, medium, or high"),
];

export const manageSupportValidator = [
  ...mongoIdValidator("id"),
  body("status")
    .optional()
    .isIn(["open", "in_progress", "resolved", "closed"])
    .withMessage("Invalid support status"),
  body("priority")
    .optional()
    .isIn(["low", "medium", "high"])
    .withMessage("priority must be low, medium, or high"),
  body("adminNote")
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage("adminNote must be at most 2000 characters"),
];
