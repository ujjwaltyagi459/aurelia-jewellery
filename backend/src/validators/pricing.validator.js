import { body, param } from "express-validator";

const METALS = ["gold", "silver", "platinum", "rose_gold", "white_gold", "mixed"];

export const upsertRateValidator = [
  body("metal")
    .trim()
    .notEmpty()
    .withMessage("metal is required")
    .isIn(METALS)
    .withMessage(`metal must be one of: ${METALS.join(", ")}`),
  body("purity")
    .trim()
    .notEmpty()
    .withMessage("purity is required")
    .isLength({ max: 30 })
    .withMessage("purity must be at most 30 characters"),
  body("ratePerGram")
    .isFloat({ gt: 0 })
    .withMessage("ratePerGram must be a positive number greater than 0"),
  body("source")
    .optional()
    .trim()
    .isLength({ max: 100 })
    .withMessage("source must be at most 100 characters"),
  body("effectiveDate")
    .optional()
    .isISO8601()
    .withMessage("effectiveDate must be a valid ISO8601 date"),
  body("isActive").optional().isBoolean().withMessage("isActive must be a boolean"),
  body("note")
    .optional()
    .trim()
    .isLength({ max: 300 })
    .withMessage("note must be at most 300 characters"),
];

export const rateHistoryParamsValidator = [
  param("metal")
    .trim()
    .isIn(METALS)
    .withMessage(`metal must be one of: ${METALS.join(", ")}`),
  param("purity").trim().notEmpty().withMessage("purity is required"),
];

export const priceBreakupValidator = [
  body("productId").optional().isMongoId().withMessage("Invalid productId"),
  body("slug").optional().trim().notEmpty().withMessage("slug cannot be empty"),
  body().custom((value) => {
    if (!value.productId && !value.slug) {
      throw new Error("Either productId or slug is required");
    }
    return true;
  }),
  body("variantId").optional().isMongoId().withMessage("Invalid variantId"),
  body("quantity")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("quantity must be between 1 and 100"),
  body("shippingFee")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("shippingFee must be >= 0"),
  body("gstType")
    .optional()
    .isIn(["cgst_sgst", "igst"])
    .withMessage("gstType must be cgst_sgst or igst"),
  body("discount").optional().isObject().withMessage("discount must be an object"),
  body("discount.type")
    .optional()
    .isIn(["flat", "percentage"])
    .withMessage("discount.type must be flat or percentage"),
  body("discount.value")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("discount.value must be >= 0"),
];
