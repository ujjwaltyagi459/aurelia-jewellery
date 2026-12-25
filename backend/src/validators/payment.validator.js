import { body } from "express-validator";

export const verifyPaymentValidator = [
  body("razorpayOrderId")
    .trim()
    .notEmpty()
    .withMessage("razorpayOrderId is required"),
  body("razorpayPaymentId")
    .trim()
    .notEmpty()
    .withMessage("razorpayPaymentId is required"),
  body("razorpaySignature")
    .trim()
    .notEmpty()
    .withMessage("razorpaySignature is required"),
];

export const paymentFailureValidator = [
  body("razorpayOrderId")
    .trim()
    .notEmpty()
    .withMessage("razorpayOrderId is required"),
  body("status")
    .isIn(["failed", "cancelled"])
    .withMessage("status must be failed or cancelled"),
  body("reason").optional().isString().withMessage("reason must be a string"),
];
