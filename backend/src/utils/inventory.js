import { Product } from "../models/Product.js";
import { AuditLog } from "../models/AuditLog.js";
import { ApiError } from "./ApiError.js";

export const reserveOrderStock = async (items, session = null) => {
  for (const item of items) {
    const productId = item.productId || item.product;
    const qty = item.quantity;

    const filter = {
      _id: productId,
      status: "active",
      stock: { $gte: qty },
    };

    const update = { $inc: { stock: -qty } };

    if (item.variantId) {
      filter["variants"] = {
        $elemMatch: {
          _id: item.variantId,
          isActive: true,
          stock: { $gte: qty },
        },
      };
      update.$inc["variants.$.stock"] = -qty;
    }

    const updated = await Product.findOneAndUpdate(filter, update, {
      new: true,
      ...(session && { session }),
    });

    if (!updated) {
      throw new ApiError(
        400,
        `Insufficient stock for ${item.name || "product"}`
      );
    }
  }
};

export const releaseOrderStock = async (order, session = null) => {
  if (!order.stockReserved || order.stockReleased) {
    return false;
  }

  for (const item of order.items || []) {
    const update = { $inc: { stock: item.quantity } };
    const filter = { _id: item.product };

    if (item.variantId) {
      filter["variants._id"] = item.variantId;
      update.$inc["variants.$.stock"] = item.quantity;
    }

    await Product.findOneAndUpdate(filter, update, {
      ...(session && { session }),
    });
  }

  order.stockReleased = true;
  return true;
};

export const recordAuditLog = async ({
  actor = null,
  action,
  entityType,
  entityId,
  before = null,
  after = null,
  metadata = null,
}) => {
  const log = new AuditLog({
    actor,
    action,
    entityType,
    entityId,
    before,
    after,
    metadata,
  });
  await log.save();
  return log;
};
