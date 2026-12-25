import { env } from "../config/env.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const checkShippingAvailability = asyncHandler(async (req, res) => {
  const pincode = String(req.query.pincode || "").trim();

  if (!/^[1-9][0-9]{5}$/.test(pincode)) {
    return res.status(200).json(
      new ApiResponse(
        200,
        {
          pincode,
          valid: false,
          serviceable: false,
          codAvailable: false,
          verificationRequired: false,
          message: "Enter a valid 6-digit Indian pincode",
        },
        "Pincode validation completed"
      )
    );
  }

  const configured = env.serviceablePincodes
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const blocked = env.blockedPincodes
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const configuredList = configured.length > 0 || blocked.length > 0;

  const serviceable = configured.length
    ? configured.includes(pincode)
    : configuredList
      ? !blocked.includes(pincode)
      : null;

  const codAvailable = serviceable === true && env.codEnabled;

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        pincode,
        valid: true,
        serviceable,
        codAvailable,
        verificationRequired: !configuredList,
        message:
          serviceable === null
            ? "Pincode is valid; courier serviceability is not configured"
            : serviceable
              ? "Delivery is available"
              : "Delivery is unavailable",
      },
      "Shipping availability checked"
    )
  );
});