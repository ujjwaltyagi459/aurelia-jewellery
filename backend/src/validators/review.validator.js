import { body } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

export const reviewProductIdValidator = [...mongoIdValidator("productId")];
export const reviewIdValidator = [...mongoIdValidator("id")];

export const createReviewValidator = [
  body("productId")
    .notEmpty()
    .withMessage("productId is required")
    .isMongoId()
    .withMessage("Invalid productId"),
  body("rating")
    .isInt({ min: 1, max: 5 })
    .withMessage("rating must be between 1 and 5"),
  body("title")
    .optional()
    .trim()
    .isLength({ max: 150 })
    .withMessage("title must be at most 150 characters"),
  body("comment")
    .trim()
    .notEmpty()
    .withMessage("comment is required")
    .isLength({ max: 2000 })
    .withMessage("comment must be at most 2000 characters"),
];

export const updateReviewValidator = [
  ...mongoIdValidator("id"),
  body("rating")
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage("rating must be between 1 and 5"),
  body("title")
    .optional()
    .trim()
    .isLength({ max: 150 })
    .withMessage("title must be at most 150 characters"),
  body("comment")
    .optional()
    .trim()
    .notEmpty()
    .withMessage("comment cannot be empty")
    .isLength({ max: 2000 })
    .withMessage("comment must be at most 2000 characters"),
];
