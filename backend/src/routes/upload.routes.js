import { Router } from "express";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env.js";
import { authenticate, authorizeRoles } from "../middleware/auth.middleware.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const router = Router();

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "video/mp4",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max (supports images & MP4 reels)
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new ApiError(
          422,
          "Invalid file type. Allowed: image/jpeg, image/png, image/webp, image/avif, video/mp4"
        )
      );
    }
    return cb(null, true);
  },
});

const configureCloudinary = () => {
  if (
    !env.cloudinaryCloudName ||
    !env.cloudinaryApiKey ||
    !env.cloudinaryApiSecret
  ) {
    throw new ApiError(500, "Cloudinary credentials are not configured");
  }

  cloudinary.config({
    cloud_name: env.cloudinaryCloudName,
    api_key: env.cloudinaryApiKey,
    api_secret: env.cloudinaryApiSecret,
    secure: true,
  });
};

const uploadBufferToCloudinary = (buffer, options) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (err, result) => {
      if (err) return reject(err);
      return resolve(result);
    });
    stream.end(buffer);
  });

router.post(
  "/",
  authenticate,
  authorizeRoles("admin"),
  upload.single("file"),
  asyncHandler(async (req, res) => {
    configureCloudinary();

    if (!req.file) {
      throw new ApiError(422, "File is required (multipart/form-data field name: 'file')");
    }

    const folder = req.body?.folder
      ? String(req.body.folder).trim().replace(/[^a-zA-Z0-9/_-]/g, "")
      : "aurelia-jewellery";

    const isVideo = req.file.mimetype.startsWith("video/");
    const result = await uploadBufferToCloudinary(req.file.buffer, {
      folder,
      resource_type: isVideo ? "video" : "image",
    });

    res.status(201).json(
      new ApiResponse(
        201,
        {
          url: result.secure_url,
          secureUrl: result.secure_url,
          publicId: result.public_id,
          resourceType: result.resource_type,
          format: result.format,
          bytes: result.bytes,
          width: result.width,
          height: result.height,
        },
        "File uploaded successfully"
      )
    );
  })
);

export default router;
