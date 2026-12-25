import mongoose from "mongoose";
import { Order } from "../models/Order.js";
import { Payment } from "../models/Payment.js";
import { Coupon } from "../models/Coupon.js";
import { releaseOrderStock } from "./inventory.js";

let running = false;

export const expirePendingOrders = async () => {
  if (mongoose.connection.readyState !== 1 || running) return;

  running = true;

  try {
    const candidates = await Order.find({
      status: "pending_payment",
      expiresAt: { $lte: new Date() },
    })
      .select("_id")
      .limit(50)
      .lean();

    for (const candidate of candidates) {
      const session = await mongoose.startSession();

      try {
        await session.withTransaction(async () => {
          const order = await Order.findOne({
            _id: candidate._id,
            status: "pending_payment",
            expiresAt: { $lte: new Date() },
          }).session(session);

          if (!order) return;

          await releaseOrderStock(order, session);

          if (order.couponUsageReserved) {
            const couponCode = order.pricing?.appliedCoupon?.code;

            if (!couponCode) {
              throw new Error(
                `Coupon reservation missing code for order ${order.orderNumber}`
              );
            }

            const couponUpdate = await Coupon.updateOne(
              {
                code: couponCode,
                usedCount: { $gt: 0 },
              },
              {
                $inc: { usedCount: -1 },
              },
              { session }
            );

            if (couponUpdate.modifiedCount !== 1) {
              throw new Error(
                `Coupon usage release failed for order ${order.orderNumber}`
              );
            }

            order.couponUsageReserved = false;
          }

          order.status = "expired";
          order.paymentStatus = "expired";
          order.statusHistory.push({
            status: "expired",
            note: "Payment window expired automatically",
            changedAt: new Date(),
          });

          await order.save({ session });

          await Payment.updateMany(
            {
              order: order._id,
              status: "created",
            },
            {
              $set: { status: "expired" },
            },
            { session }
          );
        });

        console.log(`Expired pending order: ${candidate._id}`);
      } catch (error) {
        console.error(
          `Order expiry failed (${candidate._id}): ${error.message}`
        );
      } finally {
        await session.endSession();
      }
    }
  } catch (error) {
    console.error(`Order expiry worker error: ${error.message}`);
  } finally {
    running = false;
  }
};

export const startOrderExpiryWorker = () => {
  const interval = setInterval(() => {
    void expirePendingOrders();
  }, 60 * 1000);

  interval.unref();

  void expirePendingOrders();

  console.log("Order expiry worker started (60-second interval).");

  return interval;
};
