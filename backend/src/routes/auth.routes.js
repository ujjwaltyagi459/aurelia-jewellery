import { Router } from "express";
import {
  forgotPassword,
  login,
  logout,
  refresh,
  register,
  resetPassword,
} from "../controllers/auth.controller.js";
import { authenticate } from "../middleware/auth.middleware.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  forgotPasswordValidator,
  loginValidator,
  registerValidator,
  resetPasswordValidator,
} from "../validators/auth.validator.js";

const router = Router();

router.get("/me", authenticate, (req, res) => {
  res
    .status(200)
    .json(new ApiResponse(200, { user: req.user.toJSON() }, "Current user fetched"));
});
router.post("/register", registerValidator, validate, register);
router.post("/login", loginValidator, validate, login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/forgot-password", forgotPasswordValidator, validate, forgotPassword);
router.post("/reset-password", resetPasswordValidator, validate, resetPassword);

export default router;
