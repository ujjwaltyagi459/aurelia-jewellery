import mongoose from "mongoose";
import { Category } from "../models/Category.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { slugify } from "../utils/slug.js";

export const listCategories = asyncHandler(async (_req, res) => {
  const categories = await Category.find({ isActive: true }).sort({
    displayOrder: 1,
    name: 1,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { categories }, "Categories fetched"));
});

export const listAllCategoriesAdmin = asyncHandler(async (_req, res) => {
  const categories = await Category.find().sort({
    displayOrder: 1,
    name: 1,
  });

  res
    .status(200)
    .json(new ApiResponse(200, { categories }, "All categories fetched"));
});

export const getCategory = asyncHandler(async (req, res) => {
  const { idOrSlug } = req.params;
  const query = mongoose.isValidObjectId(idOrSlug)
    ? { _id: idOrSlug, isActive: true }
    : { slug: idOrSlug.toLowerCase(), isActive: true };

  const category = await Category.findOne(query);
  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  res.status(200).json(new ApiResponse(200, { category }, "Category fetched"));
});

export const createCategory = asyncHandler(async (req, res) => {
  const { name, slug, description, image, parent, isActive, displayOrder } = req.body;
  const normalizedSlug = slugify(slug || name);

  if (!normalizedSlug) {
    throw new ApiError(422, "Valid category slug or name is required");
  }

  const existing = await Category.findOne({ slug: normalizedSlug });
  if (existing) {
    throw new ApiError(409, "A category with this slug already exists");
  }

  if (parent) {
    const parentCategory = await Category.findById(parent);
    if (!parentCategory) {
      throw new ApiError(404, "Parent category not found");
    }
  }

  const category = new Category({
    name: name.trim(),
    slug: normalizedSlug,
    ...(description !== undefined && { description: description.trim() }),
    ...(image !== undefined && { image }),
    ...(parent !== undefined && { parent: parent || null }),
    ...(isActive !== undefined && { isActive }),
    ...(displayOrder !== undefined && { displayOrder }),
  });

  await category.save();

  res
    .status(201)
    .json(new ApiResponse(201, { category }, "Category created"));
});

export const updateCategory = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const category = await Category.findById(id);

  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  const { name, slug, description, image, parent, isActive, displayOrder } = req.body;

  if (slug !== undefined) {
    const normalizedSlug = slugify(slug);
    if (!normalizedSlug) {
      throw new ApiError(422, "Valid category slug is required");
    }
    if (normalizedSlug !== category.slug) {
      const existing = await Category.findOne({
        slug: normalizedSlug,
        _id: { $ne: category._id },
      });
      if (existing) {
        throw new ApiError(409, "A category with this slug already exists");
      }
      category.slug = normalizedSlug;
    }
  }

  if (parent !== undefined) {
    if (parent && String(parent) === String(category._id)) {
      throw new ApiError(400, "Category cannot be its own parent");
    }
    if (parent) {
      const parentCategory = await Category.findById(parent);
      if (!parentCategory) {
        throw new ApiError(404, "Parent category not found");
      }
    }
    category.parent = parent || null;
  }

  if (name !== undefined) category.name = name.trim();
  if (description !== undefined) category.description = description.trim();
  if (image !== undefined) category.image = image;
  if (isActive !== undefined) category.isActive = isActive;
  if (displayOrder !== undefined) category.displayOrder = displayOrder;

  await category.save();

  res
    .status(200)
    .json(new ApiResponse(200, { category }, "Category updated"));
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const category = await Category.findById(id);

  if (!category) {
    throw new ApiError(404, "Category not found");
  }

  const hasProducts = await Product.exists({ category: category._id });
  if (hasProducts) {
    throw new ApiError(409, "Cannot delete category with associated products");
  }

  const hasChildren = await Category.exists({ parent: category._id });
  if (hasChildren) {
    throw new ApiError(409, "Cannot delete category with child categories");
  }

  await Category.findByIdAndDelete(category._id);

  res.status(200).json(new ApiResponse(200, null, "Category deleted"));
});
