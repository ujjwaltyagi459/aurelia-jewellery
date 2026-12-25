import { body, query } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

export const gstTypeQueryValidator = [
  query("gstType")
    .optional()
    .isIn(["cgst_sgst", "igst"])
    .withMessage("gstType must be cgst_sgst or igst"),
];

export const addToCartValidator = [
  ...gstTypeQueryValidator,
  body("productId")
    .notEmpty()
    .withMessage("productId is required")
    .isMongoId()
    .withMessage("Invalid productId"),
  body("variantId")
    .optional({ values: "null" })
    .isMongoId()
    .withMessage("Invalid variantId"),
  body("quantity")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("quantity must be between 1 and 100"),
];

export const updateCartItemValidator = [
  ...gstTypeQueryValidator,
  ...mongoIdValidator("itemId"),
  body("quantity")
    .isInt({ min: 1, max: 100 })
    .withMessage("quantity must be between 1 and 100"),
];

export const cartItemIdValidator = [
  ...gstTypeQueryValidator,
  ...mongoIdValidator("itemId"),
];

export const applyCouponValidator = [
  ...gstTypeQueryValidator,
  body("code")
    .trim()
    .notEmpty()
    .withMessage("Coupon code is required")
    .isLength({ min: 3, max: 30 })
    .withMessage("Coupon code must be between 3 and 30 characters"),
];

export const mergeCartValidator = [
  ...gstTypeQueryValidator,
  body("items").isArray().withMessage("items must be an array"),
  body("items.*.productId").isMongoId().withMessage("Invalid productId"),
  body("items.*.variantId")
    .optional({ values: "null" })
    .isMongoId()
    .withMessage("Invalid variantId"),
  body("items.*.quantity")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("quantity must be between 1 and 100"),
];
