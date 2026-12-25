import { body, query } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

const METALS = ["gold", "silver", "platinum", "rose_gold", "white_gold", "mixed"];
const MAKING_TYPES = ["flat", "per_gram", "percentage"];
const STATUSES = ["draft", "active", "inactive", "archived"];
const SORTS = [
  "newest", "oldest", "name", "weight", "date", "name_asc", "name_desc",
  "weight_asc", "weight_desc", "price_asc", "price_desc", "rating"
];

export const listProductsQueryValidator = [
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 100 }),
  query("category").optional().trim().notEmpty(),
  query("metal").optional().isIn(METALS),
  query("purity").optional().trim().notEmpty(),
  query("search").optional().trim().isLength({ max: 150 }),
  query("q").optional().trim().isLength({ max: 150 }),
  query("occasion").optional().trim().isLength({ max: 100 }),
  query("sort").optional().isIn(SORTS),
  query("minWeight").optional().isFloat({ min: 0 }),
  query("maxWeight").optional().isFloat({ min: 0 }),
  query("minPrice").optional().isFloat({ min: 0 }),
  query("maxPrice").optional().isFloat({ min: 0 }),
  query("isFeatured").optional().isBoolean(),
  query("isBestSeller").optional().isBoolean(),
  query("isBridal").optional().isBoolean(),
  query("isNew").optional().isBoolean(),
  query("inStock").optional().isBoolean(),
  query("isBisHallmarked").optional().isBoolean(),
];

const productFields = [
  body("isFeatured").optional().isBoolean(),
  body("isBestSeller").optional().isBoolean(),
  body("isBridal").optional().isBoolean(),
  body("isNew").optional().isBoolean(),
  body("occasion").optional().isArray(),
  body("occasion.*").optional().isString().trim().isLength({ min: 1, max: 100 }),
];

export const createProductValidator = [
  body("sku").trim().notEmpty(),
  body("name").trim().notEmpty().isLength({ min: 2, max: 200 }),
  body("slug").optional().trim().isLength({ min: 2, max: 220 }),
  body("category").notEmpty().isMongoId(),
  body("metal").trim().notEmpty().isIn(METALS),
  body("purity").trim().notEmpty().isLength({ max: 30 }),
  body("weights").isObject(),
  body("weights.grossWeightGrams").isFloat({ min: 0 }),
  body("weights.netWeightGrams").isFloat({ min: 0 }),
  body("weights.stoneWeightGrams").optional().isFloat({ min: 0 }),
  body("makingCharges").isObject(),
  body("makingCharges.type").optional().isIn(MAKING_TYPES),
  body("makingCharges.value").isFloat({ min: 0 }),
  body("stones").optional().isArray(),
  body("images").optional().isArray(),
  body("variants").optional().isArray(),
  body("stock").optional().isInt({ min: 0 }),
  body("status").optional().isIn(STATUSES),
  ...productFields,
];

export const updateProductValidator = [
  ...mongoIdValidator("id"),
  body("sku").optional().trim().notEmpty(),
  body("name").optional().trim().isLength({ min: 2, max: 200 }),
  body("slug").optional().trim().isLength({ min: 2, max: 220 }),
  body("category").optional().isMongoId(),
  body("metal").optional().trim().isIn(METALS),
  body("purity").optional().trim().notEmpty().isLength({ max: 30 }),
  body("weights.grossWeightGrams").optional().isFloat({ min: 0 }),
  body("weights.netWeightGrams").optional().isFloat({ min: 0 }),
  body("weights.stoneWeightGrams").optional().isFloat({ min: 0 }),
  body("makingCharges.type").optional().isIn(MAKING_TYPES),
  body("makingCharges.value").optional().isFloat({ min: 0 }),
  body("stones").optional().isArray(),
  body("images").optional().isArray(),
  body("variants").optional().isArray(),
  body("stock").optional().isInt({ min: 0 }),
  body("status").optional().isIn(STATUSES),
  ...productFields,
];

export const productIdParamValidator = [...mongoIdValidator("id")];

