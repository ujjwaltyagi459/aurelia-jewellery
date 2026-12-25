import { Router } from "express";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "video/mp4",
]);

router.post(
  "/",
  authenticate,
  authorizeRoles("admin"),
  asyncHandler(async (req, res) => {
    const { mimeType, filename } = req.body || {};

    if (!mimeType || !ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new ApiError(
        422,
        "Valid mimeType is required (image/jpeg, image/png, image/webp, image/avif, video/mp4)"
      );
    }

    if (!filename) {
      throw new ApiError(422, "filename is required");
    }

    throw new ApiError(
      501,
      "Media storage provider (Cloudinary/S3) is not configured yet"
    );
  })
);

export default router;
