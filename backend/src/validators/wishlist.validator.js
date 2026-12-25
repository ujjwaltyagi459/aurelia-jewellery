import { body } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

export const addToWishlistValidator = [
  body("productId")
    .notEmpty()
    .withMessage("productId is required")
    .isMongoId()
    .withMessage("Invalid productId"),
];

export const wishlistProductIdValidator = [...mongoIdValidator("productId")];
