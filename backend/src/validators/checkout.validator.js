import { body } from "express-validator";

export const checkoutValidator = [
  body("addressId").optional().isMongoId().withMessage("Invalid addressId"),
  body("shippingAddress")
    .optional()
    .isObject()
    .withMessage("shippingAddress must be an object"),
  body().custom((value) => {
    if (!value.addressId && !value.shippingAddress) {
      throw new Error("Either addressId or shippingAddress is required");
    }
    if (value.shippingAddress) {
      const required = ["fullName", "phone", "line1", "city", "state", "postalCode"];
      for (const field of required) {
        if (!String(value.shippingAddress[field] || "").trim()) {
          throw new Error(`shippingAddress.${field} is required`);
        }
      }
    }
    return true;
  }),
  body("gstType")
    .optional()
    .isIn(["cgst_sgst", "igst"])
    .withMessage("gstType must be cgst_sgst or igst"),
  body("paymentMethod")
    .optional()
    .isIn(["razorpay", "cod"])
    .withMessage("paymentMethod must be razorpay or cod"),
  body("deliverySpeed")
    .optional()
    .isIn(["standard", "express"])
    .withMessage("deliverySpeed must be standard or express"),
  body("giftNote")
    .optional()
    .isString()
    .isLength({ max: 500 })
    .withMessage("giftNote must be at most 500 characters"),

];


