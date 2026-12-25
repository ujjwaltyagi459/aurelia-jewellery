import { Appointment } from "../models/Appointment.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const bookAppointment = asyncHandler(async (req, res) => {
  const { type, preferredDate, timeSlot, storeLocation, notes } = req.body;
  const dateObj = new Date(preferredDate);

  if (dateObj <= new Date()) {
    throw new ApiError(422, "preferredDate must be in the future");
  }

  const appointment = new Appointment({
    user: req.user._id,
    ...(type !== undefined && { type }),
    preferredDate: dateObj,
    timeSlot: timeSlot.trim(),
    ...(storeLocation !== undefined && { storeLocation: storeLocation.trim() }),
    ...(notes !== undefined && { notes: notes.trim() }),
  });

  await appointment.save();

  res
    .status(201)
    .json(new ApiResponse(201, { appointment }, "Appointment booked"));
});

export const listMyAppointments = asyncHandler(async (req, res) => {
  const appointments = await Appointment.find({ user: req.user._id }).sort({
    preferredDate: 1,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { appointments }, "Appointments fetched"));
});

export const cancelAppointment = asyncHandler(async (req, res) => {
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) {
    throw new ApiError(404, "Appointment not found");
  }

  if (
    req.user.role !== "admin" &&
    String(appointment.user) !== String(req.user._id)
  ) {
    throw new ApiError(403, "Forbidden: you do not have access to this appointment");
  }

  if (["completed", "cancelled"].includes(appointment.status)) {
    throw new ApiError(
      400,
      `Appointment in '${appointment.status}' status cannot be cancelled`
    );
  }

  appointment.status = "cancelled";
  appointment.cancelledAt = new Date();
  await appointment.save();

  res
    .status(200)
    .json(new ApiResponse(200, { appointment }, "Appointment cancelled"));
});

export const listAllAppointmentsAdmin = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  const appointments = await Appointment.find(filter).sort({
    preferredDate: 1,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { appointments }, "All appointments fetched"));
});

export const manageAppointmentAdmin = asyncHandler(async (req, res) => {
  const appointment = await Appointment.findById(req.params.id);
  if (!appointment) {
    throw new ApiError(404, "Appointment not found");
  }

  const { status, adminNote } = req.body;
  if (status !== undefined) appointment.status = status;
  if (adminNote !== undefined) appointment.adminNote = adminNote.trim();

  await appointment.save();

  res
    .status(200)
    .json(new ApiResponse(200, { appointment }, "Appointment updated"));
});

export const deleteAppointmentAdmin = asyncHandler(async (req, res) => {
  const appointment = await Appointment.findByIdAndDelete(req.params.id);
  if (!appointment) {
    throw new ApiError(404, "Appointment not found");
  }
  res.status(200).json(new ApiResponse(200, null, "Appointment deleted"));
});
