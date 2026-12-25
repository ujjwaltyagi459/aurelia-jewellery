import { Cart } from "../models/Cart.js";
import { Coupon } from "../models/Coupon.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  buildCartSummary,
  validateAndCalculateCoupon,
} from "../utils/cartPricing.js";

const getOrCreateCart = async (userId) => {
  let cart = await Cart.findOne({ user: userId });
  if (!cart) {
    cart = new Cart({ user: userId, items: [], couponCode: null });
    await cart.save();
  }
  return cart;
};

const validateProductAndStock = async (productId, variantId, requestedQty) => {
  const product = await Product.findOne({ _id: productId });
  if (!product) {
    throw new ApiError(404, "Product not found");
  }
  if (product.status !== "active") {
    throw new ApiError(400, "Product is not available for purchase");
  }

  let availableStock = product.stock;
  if (variantId) {
    const variant = (product.variants || []).find(
      (v) => String(v._id) === String(variantId)
    );
    if (!variant) {
      throw new ApiError(404, "Product variant not found");
    }
    if (!variant.isActive) {
      throw new ApiError(400, "Product variant is not available");
    }
    availableStock = variant.stock;
  }

  if (requestedQty > availableStock) {
    throw new ApiError(400, `Insufficient stock. Available: ${availableStock}`);
  }

  return product;
};

export const getCart = asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  const summary = await buildCartSummary(cart, req.query.gstType);
  res.status(200).json(new ApiResponse(200, { cart: summary }, "Cart fetched"));
});

export const addToCart = asyncHandler(async (req, res) => {
  const { productId, variantId = null, quantity = 1 } = req.body;
  const cart = await getOrCreateCart(req.user._id);

  const existingItem = cart.items.find(
    (item) =>
      String(item.product) === String(productId) &&
      String(item.variantId || "") === String(variantId || "")
  );

  const newQty = existingItem ? existingItem.quantity + quantity : quantity;
  await validateProductAndStock(productId, variantId, newQty);

  if (existingItem) {
    existingItem.quantity = newQty;
  } else {
    cart.items.push({ product: productId, variantId, quantity: newQty });
  }

  await cart.save();
  const summary = await buildCartSummary(cart, req.query.gstType);

  res
    .status(200)
    .json(new ApiResponse(200, { cart: summary }, "Item added to cart"));
});

export const updateCartItem = asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  const { quantity } = req.body;
  const cart = await getOrCreateCart(req.user._id);

  const item = cart.items.id(itemId);
  if (!item) {
    throw new ApiError(404, "Cart item not found");
  }

  await validateProductAndStock(item.product, item.variantId, quantity);
  item.quantity = quantity;

  await cart.save();
  const summary = await buildCartSummary(cart, req.query.gstType);

  res
    .status(200)
    .json(new ApiResponse(200, { cart: summary }, "Cart item updated"));
});

export const removeCartItem = asyncHandler(async (req, res) => {
  const { itemId } = req.params;
  const cart = await getOrCreateCart(req.user._id);

  const item = cart.items.id(itemId);
  if (!item) {
    throw new ApiError(404, "Cart item not found");
  }

  item.deleteOne();
  await cart.save();
  const summary = await buildCartSummary(cart, req.query.gstType);

  res
    .status(200)
    .json(new ApiResponse(200, { cart: summary }, "Cart item removed"));
});

export const clearCart = asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  cart.items = [];
  cart.couponCode = null;
  await cart.save();

  const summary = await buildCartSummary(cart, req.query.gstType);
  res.status(200).json(new ApiResponse(200, { cart: summary }, "Cart cleared"));
});

export const applyCoupon = asyncHandler(async (req, res) => {
  const code = req.body.code.trim().toUpperCase();
  const cart = await getOrCreateCart(req.user._id);

  if (!cart.items || cart.items.length === 0) {
    throw new ApiError(400, "Cannot apply coupon to an empty cart");
  }

  const coupon = await Coupon.findOne({ code });
  if (!coupon) {
    throw new ApiError(404, "Coupon not found");
  }

  const baseSummary = await buildCartSummary(
    { ...cart.toObject(), items: cart.items, couponCode: null },
    req.query.gstType
  );

  validateAndCalculateCoupon({
    coupon,
    pricedItems: baseSummary.items,
    subtotal: baseSummary.subtotal,
  });

  cart.couponCode = coupon.code;
  await cart.save();

  const summary = await buildCartSummary(cart, req.query.gstType);
  res
    .status(200)
    .json(new ApiResponse(200, { cart: summary }, "Coupon applied"));
});

export const removeCoupon = asyncHandler(async (req, res) => {
  const cart = await getOrCreateCart(req.user._id);
  cart.couponCode = null;
  await cart.save();

  const summary = await buildCartSummary(cart, req.query.gstType);
  res
    .status(200)
    .json(new ApiResponse(200, { cart: summary }, "Coupon removed"));
});


export const mergeCart = asyncHandler(async (req, res) => {
  const guestItems = req.body.items;

  if (!Array.isArray(guestItems) || guestItems.length > 100) {
    throw new ApiError(422, "items must be an array with at most 100 entries");
  }

  const cart = await getOrCreateCart(req.user._id);

  for (const guestItem of guestItems) {
    const productId = guestItem.productId || guestItem.product;
    const variantId = guestItem.variantId || null;
    const quantity = Number(guestItem.quantity);

    if (!productId || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      throw new ApiError(422, "Each item needs productId and quantity between 1 and 100");
    }

    const existing = cart.items.find(
      (item) =>
        String(item.product) === String(productId) &&
        String(item.variantId || "") === String(variantId || "")
    );

    const mergedQuantity = (existing?.quantity || 0) + quantity;
    await validateProductAndStock(productId, variantId, mergedQuantity);

    if (existing) {
      existing.quantity = mergedQuantity;
    } else {
      cart.items.push({ product: productId, variantId, quantity });
    }
  }

  await cart.save();
  const summary = await buildCartSummary(cart, req.query.gstType);

  res.status(200).json(
    new ApiResponse(200, { cart: summary }, "Guest cart merged successfully")
  );
});
