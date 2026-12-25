import crypto from "node:crypto";
import { ContactEnquiry } from "../models/ContactEnquiry.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const submitEnquiry = asyncHandler(async (req, res) => {
  const { name, email, phone, subject, message } = req.body;
  const ticketNumber = `ENQ-${Date.now()}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const enquiry = new ContactEnquiry({
    ticketNumber,
    name: name.trim(),
    email: email.trim().toLowerCase(),
    ...(phone !== undefined && { phone: phone.trim() }),
    subject: subject.trim(),
    message: message.trim(),
  });

  await enquiry.save();

  res
    .status(201)
    .json(new ApiResponse(201, { enquiry }, "Enquiry submitted"));
});

export const trackEnquiry = asyncHandler(async (req, res) => {
  const ticketNumber = req.params.ticketNumber.trim().toUpperCase();
  const email = req.query.email?.trim().toLowerCase();

  const enquiry = await ContactEnquiry.findOne({ ticketNumber, email });
  if (!enquiry) {
    throw new ApiError(404, "Enquiry not found");
  }

  res.status(200).json(new ApiResponse(200, { enquiry }, "Enquiry fetched"));
});

export const listEnquiriesAdmin = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  const enquiries = await ContactEnquiry.find(filter).sort({ createdAt: -1 });
  res
    .status(200)
    .json(new ApiResponse(200, { enquiries }, "Enquiries fetched"));
});

export const manageEnquiryAdmin = asyncHandler(async (req, res) => {
  const enquiry = await ContactEnquiry.findById(req.params.id);
  if (!enquiry) {
    throw new ApiError(404, "Enquiry not found");
  }

  const { status, adminResponse } = req.body;
  if (status !== undefined) enquiry.status = status;
  if (adminResponse !== undefined) enquiry.adminResponse = adminResponse.trim();
  enquiry.resolvedBy = req.user._id;

  await enquiry.save();

  res
    .status(200)
    .json(new ApiResponse(200, { enquiry }, "Enquiry updated"));
});

export const deleteEnquiryAdmin = asyncHandler(async (req, res) => {
  const enquiry = await ContactEnquiry.findByIdAndDelete(req.params.id);
  if (!enquiry) {
    throw new ApiError(404, "Enquiry not found");
  }
  res.status(200).json(new ApiResponse(200, null, "Enquiry deleted"));
});
