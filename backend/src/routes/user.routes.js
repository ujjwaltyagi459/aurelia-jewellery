import { Router } from "express";
import {
  addAddress,
  deleteAddress,
  getAddresses,
  getProfile,
  listUsers,
  updateAddress,
  updateProfile,
} from "../controllers/user.controller.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { validate } from "../middleware/validate.middleware.js";
import {
  addAddressValidator,
  addressIdParamValidator,
  updateAddressValidator,
  updateProfileValidator,
} from "../validators/user.validator.js";

const router = Router();

router.use(authenticate);

router.get("/me", getProfile);
router.patch("/me", updateProfileValidator, validate, updateProfile);

router.get("/me/addresses", getAddresses);
router.post("/me/addresses", addAddressValidator, validate, addAddress);
router.patch(
  "/me/addresses/:addressId",
  updateAddressValidator,
  validate,
  updateAddress
);
router.delete(
  "/me/addresses/:addressId",
  addressIdParamValidator,
  validate,
  deleteAddress
);

router.get("/", authorizeRoles("admin"), listUsers);

export default router;
