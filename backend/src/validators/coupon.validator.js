import { body } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

export const createCouponValidator = [
  body("code")
    .trim()
    .notEmpty()
    .withMessage("Coupon code is required")
    .isLength({ min: 3, max: 30 })
    .withMessage("Coupon code must be between 3 and 30 characters"),
  body("description")
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage("description must be at most 300 characters"),
  body("discountType")
    .isIn(["percentage", "fixed"])
    .withMessage("discountType must be percentage or fixed"),
  body("discountValue")
    .isFloat({ gt: 0 })
    .withMessage("discountValue must be greater than 0"),
  body("maxDiscount")
    .optional({ values: "null" })
    .isFloat({ min: 0 })
    .withMessage("maxDiscount must be >= 0"),
  body("minOrderAmount")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("minOrderAmount must be >= 0"),
  body("applicableCategories")
    .optional()
    .isArray()
    .withMessage("applicableCategories must be an array"),
  body("applicableCategories.*")
    .optional()
    .isMongoId()
    .withMessage("Each applicableCategory must be a valid MongoId"),
  body("usageLimit")
    .optional({ values: "null" })
    .isInt({ min: 1 })
    .withMessage("usageLimit must be >= 1"),
  body("startsAt")
    .isISO8601()
    .withMessage("startsAt must be a valid ISO8601 date"),
  body("expiresAt")
    .isISO8601()
    .withMessage("expiresAt must be a valid ISO8601 date"),
  body("isActive").optional().isBoolean().withMessage("isActive must be a boolean"),
];

export const updateCouponValidator = [
  ...mongoIdValidator("id"),
  body("code")
    .optional()
    .trim()
    .isLength({ min: 3, max: 30 })
    .withMessage("Coupon code must be between 3 and 30 characters"),
  body("discountType")
    .optional()
    .isIn(["percentage", "fixed"])
    .withMessage("discountType must be percentage or fixed"),
  body("discountValue")
    .optional()
    .isFloat({ gt: 0 })
    .withMessage("discountValue must be greater than 0"),
  body("maxDiscount")
    .optional({ values: "null" })
    .isFloat({ min: 0 })
    .withMessage("maxDiscount must be >= 0"),
  body("minOrderAmount")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("minOrderAmount must be >= 0"),
  body("usageLimit")
    .optional({ values: "null" })
    .isInt({ min: 1 })
    .withMessage("usageLimit must be >= 1"),
  body("startsAt")
    .optional()
    .isISO8601()
    .withMessage("startsAt must be a valid ISO8601 date"),
  body("expiresAt")
    .optional()
    .isISO8601()
    .withMessage("expiresAt must be a valid ISO8601 date"),
  body("isActive").optional().isBoolean().withMessage("isActive must be a boolean"),
];

export const couponIdParamValidator = [...mongoIdValidator("id")];
