import crypto from "node:crypto";
import { Order } from "../models/Order.js";
import { SupportTicket } from "../models/SupportTicket.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const createSupportTicket = asyncHandler(async (req, res) => {
  const { orderId, category, subject, description, priority } = req.body;

  if (orderId) {
    const order = await Order.findById(orderId);
    if (!order || String(order.user) !== String(req.user._id)) {
      throw new ApiError(404, "Order not found");
    }
  }

  const ticketNumber = `SUP-${Date.now()}-${crypto
    .randomBytes(2)
    .toString("hex")
    .toUpperCase()}`;

  const ticket = new SupportTicket({
    ticketNumber,
    user: req.user._id,
    order: orderId || null,
    ...(category !== undefined && { category }),
    subject: subject.trim(),
    description: description.trim(),
    ...(priority !== undefined && { priority }),
  });

  await ticket.save();

  res
    .status(201)
    .json(new ApiResponse(201, { ticket }, "Support request created"));
});

export const listMySupportTickets = asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({ user: req.user._id }).sort({
    createdAt: -1,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { tickets }, "Support requests fetched"));
});

export const getSupportTicketById = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) {
    throw new ApiError(404, "Support request not found");
  }

  if (
    req.user.role !== "admin" &&
    String(ticket.user) !== String(req.user._id)
  ) {
    throw new ApiError(403, "Forbidden: you do not have access to this ticket");
  }

  res
    .status(200)
    .json(new ApiResponse(200, { ticket }, "Support request fetched"));
});

export const listAllSupportTicketsAdmin = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;

  const tickets = await SupportTicket.find(filter).sort({ createdAt: -1 });
  res
    .status(200)
    .json(new ApiResponse(200, { tickets }, "All support requests fetched"));
});

export const manageSupportTicketAdmin = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findById(req.params.id);
  if (!ticket) {
    throw new ApiError(404, "Support request not found");
  }

  const { status, priority, adminNote } = req.body;
  if (status !== undefined) ticket.status = status;
  if (priority !== undefined) ticket.priority = priority;
  if (adminNote !== undefined) ticket.adminNote = adminNote.trim();
  ticket.resolvedBy = req.user._id;

  await ticket.save();

  res
    .status(200)
    .json(new ApiResponse(200, { ticket }, "Support request updated"));
});

export const deleteSupportTicketAdmin = asyncHandler(async (req, res) => {
  const ticket = await SupportTicket.findByIdAndDelete(req.params.id);
  if (!ticket) {
    throw new ApiError(404, "Support request not found");
  }
  res.status(200).json(new ApiResponse(200, null, "Support request deleted"));
});
