import { Order } from "../models/Order.js";
import { User } from "../models/User.js";
import { Product } from "../models/Product.js";
import { AuditLog } from "../models/AuditLog.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { recordAuditLog } from "../utils/inventory.js";

export const getAdminDashboard = asyncHandler(async (_req, res) => {
  const [
    totalOrders,
    orderStatusBreakdown,
    revenueResult,
    totalCustomers,
    totalProducts,
    activeProducts,
    lowStockCount,
    lowStockProducts,
  ] = await Promise.all([
    Order.countDocuments(),
    Order.aggregate([
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ]),
    Order.aggregate([
      { $match: { paymentStatus: "paid" } },
      {
        $group: {
          _id: null,
          revenue: { $sum: "$pricing.total" },
          paidOrders: { $sum: 1 },
        },
      },
    ]),
    User.countDocuments({ role: "customer" }),
    Product.countDocuments(),
    Product.countDocuments({ status: "active" }),
    Product.countDocuments({ status: "active", stock: { $lte: 5 } }),
    Product.find({
      status: "active",
      stock: { $lte: 5 },
    })
      .select("name sku stock")
      .sort({ stock: 1 })
      .limit(10)
      .lean(),
  ]);

  const revenue = revenueResult[0] || {
    revenue: 0,
    paidOrders: 0,
  };

  const statusCounts = {};
  for (const item of orderStatusBreakdown) {
    statusCounts[item._id] = item.count;
  }

  res.status(200).json(
    new ApiResponse(
      200,
      {
        overview: {
          totalOrders,
          paidOrders: revenue.paidOrders,
          revenue: revenue.revenue,
          totalCustomers,
          totalProducts,
          activeProducts,
          lowStockCount,
        },
        orderStatusBreakdown: statusCounts,
        lowStockProducts,
      },
      "Admin dashboard data fetched"
    )
  );
});

export const getAdminSalesReport = asyncHandler(async (req, res) => {
  const { from, to } = req.query;

  const isValidDate = (value) => {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
      return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value;
  };

  if (!isValidDate(from) || !isValidDate(to)) {
    throw new ApiError(
      400,
      "Valid from and to dates are required in YYYY-MM-DD format"
    );
  }

  const startDate = new Date(`${from}T00:00:00.000Z`);
  const endDate = new Date(`${to}T00:00:00.000Z`);

  if (startDate > endDate) {
    throw new ApiError(400, "from date cannot be after to date");
  }

  const endExclusive = new Date(endDate);
  endExclusive.setUTCDate(endExclusive.getUTCDate() + 1);

  const report = await Order.aggregate([
    {
      $match: {
        paymentStatus: "paid",
        createdAt: {
          $gte: startDate,
          $lt: endExclusive,
        },
      },
    },
    {
      $facet: {
        summary: [
          {
            $group: {
              _id: null,
              revenue: { $sum: "$pricing.total" },
              paidOrders: { $sum: 1 },
            },
          },
        ],
        dailySales: [
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: "$createdAt",
                  timezone: "UTC",
                },
              },
              revenue: { $sum: "$pricing.total" },
              orders: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
          {
            $project: {
              _id: 0,
              date: "$_id",
              revenue: 1,
              orders: 1,
            },
          },
        ],
        topSellingProducts: [
          { $unwind: "$items" },
          {
            $group: {
              _id: {
                sku: "$items.sku",
                name: "$items.name",
              },
              unitsSold: { $sum: "$items.quantity" },
              revenue: { $sum: "$items.lineSubtotal" },
            },
          },
          { $sort: { unitsSold: -1, revenue: -1 } },
          { $limit: 10 },
          {
            $project: {
              _id: 0,
              sku: "$_id.sku",
              name: "$_id.name",
              unitsSold: 1,
              revenue: 1,
            },
          },
        ],
      },
    },
  ]);

  const result = report[0] || {};
  const summary = result.summary?.[0] || {
    revenue: 0,
    paidOrders: 0,
  };

  res.status(200).json(
    new ApiResponse(
      200,
      {
        dateRange: { from, to },
        summary: {
          revenue: summary.revenue,
          paidOrders: summary.paidOrders,
          averageOrderValue: summary.paidOrders
            ? Number((summary.revenue / summary.paidOrders).toFixed(2))
            : 0,
        },
        dailySales: result.dailySales || [],
        topSellingProducts: result.topSellingProducts || [],
      },
      "Admin sales report fetched"
    )
  );
});

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const getAdminUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;

  const filter = {};

  if (req.query.role) {
    if (!["customer", "admin"].includes(req.query.role)) {
      throw new ApiError(400, "Invalid role filter");
    }
    filter.role = req.query.role;
  }

  if (req.query.status) {
    if (!["active", "inactive"].includes(req.query.status)) {
      throw new ApiError(400, "Status must be active or inactive");
    }
    filter.isActive = req.query.status === "active";
  }

  if (typeof req.query.search === "string" && req.query.search.trim()) {
    const search = escapeRegex(req.query.search.trim());
    filter.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { phone: { $regex: search, $options: "i" } },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("-passwordHash -refreshTokens -passwordResetTokenHash -passwordResetExpiresAt")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        users,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      "Admin users fetched"
    )
  );
});

export const getAdminUserById = asyncHandler(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.userId)) {
    throw new ApiError(400, "Invalid user ID");
  }

  const user = await User.findById(req.params.userId)
    .select("-passwordHash -refreshTokens -passwordResetTokenHash -passwordResetExpiresAt")
    .lean();

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  res.status(200).json(
    new ApiResponse(200, { user }, "User details fetched")
  );
});

export const updateAdminUserStatus = asyncHandler(async (req, res) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.userId)) {
    throw new ApiError(400, "Invalid user ID");
  }

  if (typeof req.body.isActive !== "boolean") {
    throw new ApiError(400, "isActive must be a boolean");
  }

  if (String(req.params.userId) === String(req.user._id)) {
    throw new ApiError(400, "You cannot deactivate your own account");
  }

  const user = await User.findById(req.params.userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (user.role !== "customer") {
    throw new ApiError(403, "Only customer accounts can be managed here");
  }

  user.isActive = req.body.isActive;
  await user.save();

  res.status(200).json(
    new ApiResponse(
      200,
      {
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
        },
      },
      `Customer account ${user.isActive ? "activated" : "deactivated"}`
    )
  );
});

// ==================== INVENTORY MANAGEMENT ====================

export const getAdminLowStockProducts = asyncHandler(async (req, res) => {
  const threshold = Number(req.query.threshold ?? 5);
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));

  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 1000) {
    throw new ApiError(400, "threshold must be an integer between 0 and 1000");
  }

  const filter = {
    status: "active",
    stock: { $lte: threshold },
  };

  const [products, total] = await Promise.all([
    Product.find(filter)
      .select("sku name stock status variants images")
      .sort({ stock: 1, name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        products,
        threshold,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      "Low-stock inventory fetched"
    )
  );
});

export const adjustAdminProductStock = asyncHandler(async (req, res) => {
  const { productId } = req.params;
  const { quantityChange, stock, reason, note, variantId } = req.body;
  const effectiveReason = reason ?? note;

  if (!/^[a-f\d]{24}$/i.test(productId)) {
    throw new ApiError(400, "Invalid product ID");
  }

  const hasQuantityChange = quantityChange !== undefined;
  const hasAbsoluteStock = stock !== undefined;

  if (!hasQuantityChange && !hasAbsoluteStock) {
    throw new ApiError(400, "quantityChange must be a non-zero integer");
  }

  if (
    hasQuantityChange &&
    (!Number.isInteger(quantityChange) || quantityChange === 0)
  ) {
    throw new ApiError(400, "quantityChange must be a non-zero integer");
  }

  if (hasAbsoluteStock && (!Number.isInteger(stock) || stock < 0)) {
    throw new ApiError(400, "stock must be a non-negative integer");
  }

  if (
    typeof effectiveReason !== "string" ||
    !effectiveReason.trim() ||
    effectiveReason.trim().length > 500
  ) {
    throw new ApiError(400, "A reason of 1 to 500 characters is required");
  }

  if (variantId !== undefined && !/^[a-f\d]{24}$/i.test(variantId)) {
    throw new ApiError(400, "Invalid variant ID");
  }

  const product = await Product.findById(productId);

  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  const before = {
    stock: product.stock,
    variantStock: null,
  };

  let variant = null;

  if (variantId) {
    variant = product.variants.id(variantId);

    if (!variant) {
      throw new ApiError(404, "Product variant not found");
    }

    if (variant.isActive === false) {
      throw new ApiError(400, "Cannot adjust stock for an inactive variant");
    }

    before.variantStock = variant.stock;

    const delta = hasQuantityChange ? quantityChange : stock - variant.stock;
    const nextVariantStock = variant.stock + delta;
    const nextProductStock = product.stock + delta;

    if (nextVariantStock < 0 || nextProductStock < 0) {
      throw new ApiError(400, "Stock adjustment cannot result in negative stock");
    }

    variant.stock = nextVariantStock;
    product.stock = nextProductStock;
  } else {
    const delta = hasQuantityChange ? quantityChange : stock - product.stock;
    const nextStock = product.stock + delta;

    if (nextStock < 0) {
      throw new ApiError(400, "Stock adjustment cannot result in negative stock");
    }

    product.stock = nextStock;
  }

  await product.save();

  const after = {
    stock: product.stock,
    variantStock: variant ? variant.stock : null,
  };

  await recordAuditLog({
    actor: req.user._id,
    action: "inventory.stock_adjusted",
    entityType: "Product",
    entityId: product._id,
    before,
    after,
    metadata: {
      quantityChange: hasQuantityChange ? quantityChange : product.stock - before.stock,
      reason: effectiveReason.trim(),
      variantId: variant ? String(variant._id) : null,
      sku: product.sku,
    },
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        productId: product._id,
        sku: product.sku,
        stock: product.stock,
        variant: variant
          ? {
              _id: variant._id,
              sku: variant.sku,
              stock: variant.stock,
            }
          : null,
        quantityChange,
      },
      "Inventory stock adjusted successfully"
    )
  );
});

export const getAdminInventoryAuditLogs = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));

  const filter = {
    entityType: "Product",
    action: "inventory.stock_adjusted",
  };

  if (req.query.productId !== undefined) {
    if (!/^[a-f\d]{24}$/i.test(req.query.productId)) {
      throw new ApiError(400, "Invalid product ID");
    }
    filter.entityId = req.query.productId;
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate("actor", "name email")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        logs,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      },
      "Inventory audit logs fetched"
    )
  );
});
