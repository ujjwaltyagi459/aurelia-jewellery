import { body } from "express-validator";
import { mongoIdValidator } from "./common.validator.js";

const PHONE_REGEX = /^(\+91[\s-]?)?[6-9]\d{9}$/;

export const updateProfileValidator = [
  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Name must be between 2 and 100 characters"),
  body("email")
    .optional()
    .trim()
    .isEmail()
    .withMessage("Valid email is required"),
  body("phone")
    .optional()
    .trim()
    .matches(PHONE_REGEX)
    .withMessage("Valid phone number is required"),
  body("ringSize")
    .optional()
    .trim()
    .isLength({ max: 20 })
    .withMessage("ringSize must be at most 20 characters"),
  body("occasionDate")
    .optional()
    .isObject()
    .withMessage("occasionDate must be an object"),
  body("occasionDate.birthday")
    .optional({ values: "null" })
    .isISO8601()
    .withMessage("birthday must be a valid date"),
  body("occasionDate.anniversary")
    .optional({ values: "null" })
    .isISO8601()
    .withMessage("anniversary must be a valid date"),
  body().custom((value) => {
    if (
      value.name === undefined &&
      value.email === undefined &&
      value.phone === undefined &&
      value.ringSize === undefined &&
      value.occasionDate === undefined
    ) {
      throw new Error("At least one profile field is required");
    }
    return true;
  }),
];

export const addAddressValidator = [
  body("label")
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage("Label must be at most 50 characters"),
  body("fullName")
    .trim()
    .notEmpty()
    .withMessage("Full name is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),
  body("phone")
    .trim()
    .notEmpty()
    .withMessage("Phone number is required")
    .matches(PHONE_REGEX)
    .withMessage("Valid phone number is required"),
  body("line1")
    .trim()
    .notEmpty()
    .withMessage("Address line 1 is required")
    .isLength({ min: 2, max: 200 })
    .withMessage("Address line 1 must be between 2 and 200 characters"),
  body("line2")
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage("Address line 2 must be at most 200 characters"),
  body("city")
    .trim()
    .notEmpty()
    .withMessage("City is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("City must be between 2 and 100 characters"),
  body("state")
    .trim()
    .notEmpty()
    .withMessage("State is required")
    .isLength({ min: 2, max: 100 })
    .withMessage("State must be between 2 and 100 characters"),
  body("postalCode")
    .trim()
    .notEmpty()
    .withMessage("Postal code is required")
    .isLength({ min: 3, max: 20 })
    .withMessage("Postal code must be between 3 and 20 characters"),
  body("country")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Country must be between 2 and 100 characters"),
  body("isDefault").optional().isBoolean().withMessage("isDefault must be a boolean"),
];

export const updateAddressValidator = [
  ...mongoIdValidator("addressId"),
  body("label")
    .optional()
    .trim()
    .isLength({ max: 50 })
    .withMessage("Label must be at most 50 characters"),
  body("fullName")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),
  body("phone")
    .optional()
    .trim()
    .matches(PHONE_REGEX)
    .withMessage("Valid phone number is required"),
  body("line1")
    .optional()
    .trim()
    .isLength({ min: 2, max: 200 })
    .withMessage("Address line 1 must be between 2 and 200 characters"),
  body("line2")
    .optional()
    .trim()
    .isLength({ max: 200 })
    .withMessage("Address line 2 must be at most 200 characters"),
  body("city")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("City must be between 2 and 100 characters"),
  body("state")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("State must be between 2 and 100 characters"),
  body("postalCode")
    .optional()
    .trim()
    .isLength({ min: 3, max: 20 })
    .withMessage("Postal code must be between 3 and 20 characters"),
  body("country")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Country must be between 2 and 100 characters"),
  body("isDefault").optional().isBoolean().withMessage("isDefault must be a boolean"),
];

export const addressIdParamValidator = [...mongoIdValidator("addressId")];

