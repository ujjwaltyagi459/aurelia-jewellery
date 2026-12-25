import { User } from "../models/User.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

const ADDRESS_FIELDS = [
  "label",
  "fullName",
  "phone",
  "line1",
  "line2",
  "city",
  "state",
  "postalCode",
  "country",
  "isDefault",
];

const setOnlyDefaultAddress = (addresses, targetId) => {
  for (const addr of addresses) {
    addr.isDefault = addr._id.equals(targetId);
  }
};

export const getProfile = asyncHandler(async (req, res) => {
  res
    .status(200)
    .json(new ApiResponse(200, { user: req.user.toJSON() }, "Profile fetched"));
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, email, phone, ringSize, occasionDate } = req.body;
  const user = req.user;

  if (email !== undefined) {
    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail !== user.email) {
      const existingEmail = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: user._id },
      });
      if (existingEmail) {
        throw new ApiError(409, "An account with this email already exists");
      }
      user.email = normalizedEmail;
      user.isVerified = false;
    }
  }

  if (phone !== undefined) {
    const normalizedPhone = phone.trim();
    if (normalizedPhone !== user.phone) {
      const existingPhone = await User.findOne({
        phone: normalizedPhone,
        _id: { $ne: user._id },
      });
      if (existingPhone) {
        throw new ApiError(409, "An account with this phone number already exists");
      }
      user.phone = normalizedPhone;
    }
  }

  if (name !== undefined) {
    user.name = name.trim();
  }
  if (req.body.ringSize !== undefined) {
    user.ringSize = String(req.body.ringSize).trim();
  }
  if (req.body.occasionDate !== undefined) {
    user.occasionDate = req.body.occasionDate ? new Date(req.body.occasionDate) : null;
  }

  if (ringSize !== undefined) {
    user.ringSize = ringSize.trim();
  }

  if (occasionDate !== undefined) {
    const currentOccasionDate = user.occasionDate?.toObject
      ? user.occasionDate.toObject()
      : (user.occasionDate || {});

    user.occasionDate = {
      birthday: occasionDate.birthday !== undefined
        ? (occasionDate.birthday ? new Date(occasionDate.birthday) : null)
        : (currentOccasionDate.birthday || null),
      anniversary: occasionDate.anniversary !== undefined
        ? (occasionDate.anniversary ? new Date(occasionDate.anniversary) : null)
        : (currentOccasionDate.anniversary || null),
    };
  }

  await user.save();

  res
    .status(200)
    .json(new ApiResponse(200, { user: user.toJSON() }, "Profile updated"));
});

export const getAddresses = asyncHandler(async (req, res) => {
  res
    .status(200)
    .json(new ApiResponse(200, { addresses: req.user.addresses }, "Addresses fetched"));
});

export const addAddress = asyncHandler(async (req, res) => {
  const user = req.user;
  const payload = {};

  for (const field of ADDRESS_FIELDS) {
    if (req.body[field] !== undefined) {
      payload[field] =
        typeof req.body[field] === "string" ? req.body[field].trim() : req.body[field];
    }
  }

  const shouldBeDefault = Boolean(payload.isDefault) || user.addresses.length === 0;
  payload.isDefault = shouldBeDefault;

  user.addresses.push(payload);
  const createdAddress = user.addresses[user.addresses.length - 1];

  if (shouldBeDefault) {
    setOnlyDefaultAddress(user.addresses, createdAddress._id);
  }

  await user.save();

  res.status(201).json(
    new ApiResponse(
      201,
      {
        address: createdAddress,
        addresses: user.addresses,
      },
      "Address added"
    )
  );
});

export const updateAddress = asyncHandler(async (req, res) => {
  const user = req.user;
  const address = user.addresses.id(req.params.addressId);

  if (!address) {
    throw new ApiError(404, "Address not found");
  }

  for (const field of ADDRESS_FIELDS) {
    if (req.body[field] !== undefined && field !== "isDefault") {
      address[field] =
        typeof req.body[field] === "string" ? req.body[field].trim() : req.body[field];
    }
  }

  if (req.body.isDefault === true) {
    setOnlyDefaultAddress(user.addresses, address._id);
  } else if (req.body.isDefault === false) {
    address.isDefault = false;
  }

  await user.save();

  res.status(200).json(
    new ApiResponse(
      200,
      {
        address,
        addresses: user.addresses,
      },
      "Address updated"
    )
  );
});

export const deleteAddress = asyncHandler(async (req, res) => {
  const user = req.user;
  const address = user.addresses.id(req.params.addressId);

  if (!address) {
    throw new ApiError(404, "Address not found");
  }

  const wasDefault = address.isDefault;
  address.deleteOne();

  if (wasDefault && user.addresses.length > 0) {
    user.addresses[0].isDefault = true;
  }

  await user.save();

  res
    .status(200)
    .json(new ApiResponse(200, { addresses: user.addresses }, "Address deleted"));
});

export const listUsers = asyncHandler(async (_req, res) => {
  const users = await User.find().sort({ createdAt: -1 }).limit(50);
  res.status(200).json(new ApiResponse(200, { users }, "Users fetched"));
});



