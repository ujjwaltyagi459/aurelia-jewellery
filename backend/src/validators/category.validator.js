import { body } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

export const createCategoryValidator = [
  body("name")
    .trim()
    .notEmpty()
    .withMessage("Category name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Category name must be between 2 and 100 characters"),
  body("slug")
    .optional()
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage("Slug must be between 2 and 120 characters"),
  body("description")
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage("Description must be at most 500 characters"),
  body("parent")
    .optional({ values: "null" })
    .isMongoId()
    .withMessage("Invalid parent category ID"),
  body("isActive").optional().isBoolean().withMessage("isActive must be a boolean"),
  body("displayOrder")
    .optional()
    .isInt({ min: 0 })
    .withMessage("displayOrder must be a non-negative integer"),
];

export const updateCategoryValidator = [
  ...mongoIdValidator("id"),
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Category name must be between 2 and 100 characters"),
  body("slug")
    .optional()
    .trim()
    .isLength({ min: 2, max: 120 })
    .withMessage("Slug must be between 2 and 120 characters"),
  body("description")
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage("Description must be at most 500 characters"),
  body("parent")
    .optional({ values: "null" })
    .isMongoId()
    .withMessage("Invalid parent category ID"),
  body("isActive").optional().isBoolean().withMessage("isActive must be a boolean"),
  body("displayOrder")
    .optional()
    .isInt({ min: 0 })
    .withMessage("displayOrder must be a non-negative integer"),
];

export const categoryIdParamValidator = [...mongoIdValidator("id")];
