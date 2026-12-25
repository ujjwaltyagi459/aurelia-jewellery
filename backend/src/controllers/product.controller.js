import mongoose from "mongoose";
import { Category } from "../models/Category.js";
import { Product } from "../models/Product.js";
import { MetalRate } from "../models/MetalRate.js";
import { Review } from "../models/Review.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { slugify } from "../utils/slug.js";
import { calculateProductPrice } from "../utils/pricing.js";

const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  name_asc: { name: 1 },
  name_desc: { name: -1 },
  weight_asc: { "weights.netWeightGrams": 1 },
  weight_desc: { "weights.netWeightGrams": -1 },
};

const escapeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const asBoolean = (value) => value === "true";

const buildProductFilter = async (query, { includeInactive = false } = {}) => {
  const filter = {};

  if (!includeInactive) {
    filter.status = "active";
  } else if (query.status) {
    filter.status = query.status;
  }

  const term = String(query.q ?? query.search ?? "").trim();
  if (term) {
    const regex = new RegExp(escapeRegex(term), "i");
    filter.$or = [
      { name: regex },
      { sku: regex },
      { description: regex },
    ];
  }

  if (query.category) {
    const categoryValue = String(query.category).trim();
    let category = null;

    if (mongoose.Types.ObjectId.isValid(categoryValue)) {
      category = await Category.findById(categoryValue).select("_id");
    }

    if (!category) {
      category = await Category.findOne({
        slug: categoryValue.toLowerCase(),
        isActive: true,
      }).select("_id");
    }

    if (!category) return { _id: null };
    filter.category = category._id;
  }

  if (query.metal) filter.metal = String(query.metal).toLowerCase();
  if (query.purity) {
    filter.purity = new RegExp(`^${escapeRegex(String(query.purity).trim())}$`, "i");
  }

  for (const field of ["isFeatured", "isBestSeller", "isBridal", "isNew"]) {
    if (query[field] === "true" || query[field] === "false") {
      filter[field] = asBoolean(query[field]);
    }
  }

  if (query.isBisHallmarked === "true" || query.isBisHallmarked === "false") {
    filter["hallmark.isBisHallmarked"] = asBoolean(query.isBisHallmarked);
  }

  if (query.inStock === "true") filter.stock = { $gt: 0 };

  if (query.occasion) {
    const occasions = String(query.occasion)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (occasions.length) {
      filter.occasion = {
        $in: occasions.map((item) => new RegExp(`^${escapeRegex(item)}$`, "i")),
      };
    }
  }

  if (query.minWeight !== undefined || query.maxWeight !== undefined) {
    filter["weights.netWeightGrams"] = {};
    if (query.minWeight !== undefined) {
      filter["weights.netWeightGrams"].$gte = Number(query.minWeight);
    }
    if (query.maxWeight !== undefined) {
      filter["weights.netWeightGrams"].$lte = Number(query.maxWeight);
    }
  }

  return filter;
};

const fetchPaginatedProducts = async (query, options) => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 12));
  const skip = (page - 1) * limit;
  const filter = await buildProductFilter(query, options);

  const needsCalculatedPrice =
    query.minPrice !== undefined ||
    query.maxPrice !== undefined ||
    ["price_asc", "price_desc"].includes(query.sort);

  const needsRating = query.sort === "rating";

  if (!needsCalculatedPrice && !needsRating) {
    const sort = SORT_OPTIONS[query.sort] || SORT_OPTIONS.newest;
    const [products, total] = await Promise.all([
      Product.find(filter)
        .populate("category", "name slug")
        .sort(sort)
        .skip(skip)
        .limit(limit),
      Product.countDocuments(filter),
    ]);

    return {
      products,
      pagination: {
        page, limit, total, totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  const [allProducts, rates, reviewStats] = await Promise.all([
    Product.find(filter).populate("category", "name slug").lean(),
    MetalRate.find({ isActive: true }).lean(),
    needsRating
      ? Review.aggregate([
          { $match: { isVisible: true } },
          {
            $group: {
              _id: "$product",
              averageRating: { $avg: "$rating" },
              reviewCount: { $sum: 1 },
            },
          },
        ])
      : Promise.resolve([]),
  ]);

  const rateMap = new Map(
    rates.map((rate) => [
      `${rate.metal.toLowerCase()}|${rate.purity.toLowerCase()}`,
      Number(rate.ratePerGram),
    ])
  );

  const ratingMap = new Map(
    reviewStats.map((item) => [
      String(item._id),
      { averageRating: Number(item.averageRating), reviewCount: item.reviewCount },
    ])
  );

  let enriched = allProducts.map((product) => {
    const key = `${String(product.metal).toLowerCase()}|${String(product.purity).toLowerCase()}`;
    const ratePerGram = rateMap.get(key);

    let price = null;
    if (Number.isFinite(ratePerGram)) {
      price = calculateProductPrice({ product, ratePerGram }).total;
    }

    const rating = ratingMap.get(String(product._id)) || {
      averageRating: 0,
      reviewCount: 0,
    };

    return { ...product, currentPrice: price, rating };
  });

  if (query.minPrice !== undefined) {
    enriched = enriched.filter(
      (product) => product.currentPrice !== null &&
        product.currentPrice >= Number(query.minPrice)
    );
  }

  if (query.maxPrice !== undefined) {
    enriched = enriched.filter(
      (product) => product.currentPrice !== null &&
        product.currentPrice <= Number(query.maxPrice)
    );
  }

  if (query.sort === "price_asc") {
    enriched.sort((a, b) => (a.currentPrice ?? Infinity) - (b.currentPrice ?? Infinity));
  } else if (query.sort === "price_desc") {
    enriched.sort((a, b) => (b.currentPrice ?? -Infinity) - (a.currentPrice ?? -Infinity));
  } else if (query.sort === "rating") {
    enriched.sort((a, b) =>
      b.rating.averageRating - a.rating.averageRating ||
      b.rating.reviewCount - a.rating.reviewCount
    );
  }

  const total = enriched.length;
  const products = enriched.slice(skip, skip + limit);

  return {
    products,
    pagination: {
      page, limit, total, totalPages: Math.ceil(total / limit) || 1,
    },
  };
};

export const listProducts = asyncHandler(async (req, res) => {
  const data = await fetchPaginatedProducts(req.query, { includeInactive: false });
  res.status(200).json(new ApiResponse(200, data, "Products fetched"));
});

export const listAllProductsAdmin = asyncHandler(async (req, res) => {
  const data = await fetchPaginatedProducts(req.query, { includeInactive: true });
  res.status(200).json(new ApiResponse(200, data, "All products fetched"));
});

export const getProductBySlug = asyncHandler(async (req, res) => {
  const slug = req.params.slug.trim().toLowerCase();
  const product = await Product.findOne({ slug, status: "active" })
    .populate("category", "name slug");

  if (!product) throw new ApiError(404, "Product not found");

  res.status(200).json(new ApiResponse(200, { product }, "Product fetched"));
});

export const createProduct = asyncHandler(async (req, res) => {
  const {
    sku, name, slug, description, category, metal, purity, weights,
    makingCharges, stones, hallmark, images, variants, stock, status,
    isFeatured, isBestSeller, isBridal, isNew, occasion,
  } = req.body;

  const normalizedSku = sku.trim().toUpperCase();
  const normalizedSlug = slugify(slug || name);

  if (!normalizedSlug) throw new ApiError(422, "Valid product slug or name is required");
  if (weights.netWeightGrams > weights.grossWeightGrams) {
    throw new ApiError(422, "Net weight cannot exceed gross weight");
  }

  const categoryExists = await Category.findById(category);
  if (!categoryExists) throw new ApiError(404, "Category not found");

  if (await Product.findOne({ sku: normalizedSku })) {
    throw new ApiError(409, "A product with this SKU already exists");
  }
  if (await Product.findOne({ slug: normalizedSlug })) {
    throw new ApiError(409, "A product with this slug already exists");
  }

  const product = new Product({
    sku: normalizedSku,
    name: name.trim(),
    slug: normalizedSlug,
    ...(description !== undefined && { description: description.trim() }),
    category,
    metal: metal.toLowerCase(),
    purity: purity.trim(),
    weights,
    makingCharges,
    ...(stones !== undefined && { stones }),
    ...(hallmark !== undefined && { hallmark }),
    ...(images !== undefined && { images }),
    ...(variants !== undefined && { variants }),
    ...(stock !== undefined && { stock }),
    ...(status !== undefined && { status }),
    ...(isFeatured !== undefined && { isFeatured }),
    ...(isBestSeller !== undefined && { isBestSeller }),
    ...(isBridal !== undefined && { isBridal }),
    ...(isNew !== undefined && { isNew }),
    ...(occasion !== undefined && { occasion }),
  });

  await product.save();
  res.status(201).json(new ApiResponse(201, { product }, "Product created"));
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id);
  if (!product) throw new ApiError(404, "Product not found");

  const {
    sku, name, slug, description, category, metal, purity, weights,
    makingCharges, stones, hallmark, images, variants, stock, status,
    isFeatured, isBestSeller, isBridal, isNew, occasion,
  } = req.body;

  if (sku !== undefined) {
    const normalizedSku = sku.trim().toUpperCase();
    if (normalizedSku !== product.sku && await Product.findOne({
      sku: normalizedSku, _id: { $ne: product._id },
    })) throw new ApiError(409, "A product with this SKU already exists");
    product.sku = normalizedSku;
  }

  if (slug !== undefined) {
    const normalizedSlug = slugify(slug);
    if (!normalizedSlug) throw new ApiError(422, "Valid product slug is required");
    if (normalizedSlug !== product.slug && await Product.findOne({
      slug: normalizedSlug, _id: { $ne: product._id },
    })) throw new ApiError(409, "A product with this slug already exists");
    product.slug = normalizedSlug;
  }

  if (category !== undefined) {
    const categoryExists = await Category.findById(category);
    if (!categoryExists) throw new ApiError(404, "Category not found");
    product.category = category;
  }

  if (weights !== undefined) {
    const merged = {
      grossWeightGrams: weights.grossWeightGrams ?? product.weights.grossWeightGrams,
      netWeightGrams: weights.netWeightGrams ?? product.weights.netWeightGrams,
      stoneWeightGrams: weights.stoneWeightGrams ?? product.weights.stoneWeightGrams,
    };
    if (merged.netWeightGrams > merged.grossWeightGrams) {
      throw new ApiError(422, "Net weight cannot exceed gross weight");
    }
    product.weights = merged;
  }

  if (name !== undefined) product.name = name.trim();
  if (description !== undefined) product.description = description.trim();
  if (metal !== undefined) product.metal = metal.toLowerCase();
  if (purity !== undefined) product.purity = purity.trim();
  if (makingCharges !== undefined) product.makingCharges = makingCharges;
  if (stones !== undefined) product.stones = stones;
  if (hallmark !== undefined) product.hallmark = hallmark;
  if (images !== undefined) product.images = images;
  if (variants !== undefined) product.variants = variants;
  if (stock !== undefined) product.stock = stock;
  if (status !== undefined) product.status = status;
  if (isFeatured !== undefined) product.isFeatured = isFeatured;
  if (isBestSeller !== undefined) product.isBestSeller = isBestSeller;
  if (isBridal !== undefined) product.isBridal = isBridal;
  if (isNew !== undefined) product.isNew = isNew;
  if (occasion !== undefined) product.occasion = occasion;
  if (req.body.bisHallmark !== undefined && hallmark === undefined) {
    product.hallmark = {
      ...(product.hallmark || {}),
      isBisHallmarked: true,
      bisLicenseNumber: req.body.bisHallmark,
    };
  }
  if (isBestSeller !== undefined) product.isBestSeller = isBestSeller;
  if (isBridal !== undefined) product.isBridal = isBridal;
  if (isNew !== undefined) product.isNew = isNew;
  if (occasion !== undefined) product.occasion = occasion;

  await product.save();
  res.status(200).json(new ApiResponse(200, { product }, "Product updated"));
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findByIdAndDelete(req.params.id);
  if (!product) throw new ApiError(404, "Product not found");
  res.status(200).json(new ApiResponse(200, null, "Product deleted"));
});


// GET /products/:slug/related
export const getRelatedProducts = asyncHandler(async (req, res) => {
  const currentProduct = await Product.findOne({
    slug: String(req.params.slug).trim().toLowerCase(),
    status: "active",
  }).select("_id category metal purity");

  if (!currentProduct) {
    throw new ApiError(404, "Product not found");
  }

  const requestedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Number.isInteger(requestedLimit)
    ? Math.min(Math.max(requestedLimit, 1), 20)
    : 8;

  let products = await Product.find({
    _id: { $ne: currentProduct._id },
    category: currentProduct.category,
    status: "active",
  })
    .populate("category", "name slug")
    .sort({ isFeatured: -1, isBestSeller: -1, createdAt: -1 })
    .limit(limit)
    .lean();

  if (products.length < limit) {
    const existingIds = [
      currentProduct._id,
      ...products.map((product) => product._id),
    ];

    const remaining = await Product.find({
      _id: { $nin: existingIds },
      metal: currentProduct.metal,
      status: "active",
    })
      .populate("category", "name slug")
      .sort({ isFeatured: -1, isBestSeller: -1, createdAt: -1 })
      .limit(limit - products.length)
      .lean();

    products = [...products, ...remaining];
  }

  const [rates, reviewStats] = await Promise.all([
    MetalRate.find({ isActive: true }).lean(),
    Review.aggregate([
      {
        $match: {
          isVisible: true,
          product: { $in: products.map((product) => product._id) },
        },
      },
      {
        $group: {
          _id: "$product",
          averageRating: { $avg: "$rating" },
          reviewCount: { $sum: 1 },
        },
      },
    ]),
  ]);

  const rateMap = new Map(
    rates.map((rate) => [
      `${rate.metal.toLowerCase()}|${rate.purity.toLowerCase()}`,
      Number(rate.ratePerGram),
    ])
  );

  const ratingMap = new Map(
    reviewStats.map((item) => [
      String(item._id),
      {
        averageRating: Number(item.averageRating),
        reviewCount: item.reviewCount,
      },
    ])
  );

  const enrichedProducts = products.map((product) => {
    const key = `${String(product.metal).toLowerCase()}|${String(product.purity).toLowerCase()}`;
    const ratePerGram = rateMap.get(key);

    const currentPrice = Number.isFinite(ratePerGram)
      ? calculateProductPrice({ product, ratePerGram }).total
      : null;

    const rating = ratingMap.get(String(product._id)) || {
      averageRating: 0,
      reviewCount: 0,
    };

    return {
      ...product,
      currentPrice,
      rating,
    };
  });

  res.status(200).json(
    new ApiResponse(
      200,
      { products: enrichedProducts },
      "Related products fetched"
    )
  );
});
