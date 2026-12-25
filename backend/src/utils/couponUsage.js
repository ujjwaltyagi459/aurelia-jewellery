import mongoose from "mongoose";
import { Order } from "../models/Order.js";
import { Coupon } from "../models/Coupon.js";

export const releaseCouponUsage = async (order) => {
  if (!order?._id || !order.couponUsageReserved) {
    return false;
  }

  const session = await mongoose.startSession();
  let released = false;

  try {
    await session.withTransaction(async () => {
      const reservation = await Order.findOneAndUpdate(
        {
          _id: order._id,
          couponUsageReserved: true,
        },
        {
          $set: { couponUsageReserved: false },
        },
        {
          new: true,
          session,
        }
      );

      if (!reservation) {
        return;
      }

      const couponCode = order.pricing?.appliedCoupon?.code;

      if (couponCode) {
        await Coupon.updateOne(
          {
            code: couponCode,
            usedCount: { $gt: 0 },
          },
          {
            $inc: { usedCount: -1 },
          },
          { session }
        );
      }

      released = true;
    });

    if (released) {
      order.couponUsageReserved = false;
    }

    return released;
  } finally {
    await session.endSession();
  }
};
