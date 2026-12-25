import { MetalRate } from "../models/MetalRate.js";
import { Product } from "../models/Product.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { calculateProductPrice } from "../utils/pricing.js";

export const getLiveRates = asyncHandler(async (req, res) => {
  const filter = { isActive: true };
  if (req.query.metal) {
    filter.metal = req.query.metal.trim().toLowerCase();
  }
  if (req.query.purity) {
    filter.purity = req.query.purity.trim();
  }

  const rates = await MetalRate.find(filter)
    .select("-history")
    .sort({ metal: 1, purity: 1 });

  res.status(200).json(new ApiResponse(200, { rates }, "Live metal rates fetched"));
});

export const getRateHistory = asyncHandler(async (req, res) => {
  const metal = req.params.metal.trim().toLowerCase();
  const purity = req.params.purity.trim();

  const rate = await MetalRate.findOne({ metal, purity });
  if (!rate) {
    throw new ApiError(404, `Metal rate not found for ${metal} ${purity}`);
  }

  const history = [...(rate.history || [])].sort(
    (a, b) => new Date(b.changedAt) - new Date(a.changedAt)
  );

  res.status(200).json(
    new ApiResponse(
      200,
      {
        metal: rate.metal,
        purity: rate.purity,
        currentRatePerGram: rate.ratePerGram,
        history,
      },
      "Metal rate history fetched"
    )
  );
});

export const upsertRate = asyncHandler(async (req, res) => {
  const { metal, purity, ratePerGram, source, effectiveDate, isActive, note } =
    req.body;

  const normalizedMetal = metal.trim().toLowerCase();
  const normalizedPurity = purity.trim();
  const numericRate = Number(ratePerGram);
  const effective = effectiveDate ? new Date(effectiveDate) : new Date();
  const rateSource = source ? source.trim() : "manual";

  let rate = await MetalRate.findOne({
    metal: normalizedMetal,
    purity: normalizedPurity,
  });

  const auditEntry = {
    ratePerGram: numericRate,
    source: rateSource,
    effectiveDate: effective,
    updatedBy: req.user._id,
    note: note ? note.trim() : "",
    changedAt: new Date(),
  };

  const isNew = !rate;
  if (!rate) {
    rate = new MetalRate({
      metal: normalizedMetal,
      purity: normalizedPurity,
      ratePerGram: numericRate,
      source: rateSource,
      effectiveDate: effective,
      isActive: isActive !== undefined ? isActive : true,
      updatedBy: req.user._id,
      history: [auditEntry],
    });
  } else {
    rate.ratePerGram = numericRate;
    rate.source = rateSource;
    rate.effectiveDate = effective;
    if (isActive !== undefined) rate.isActive = isActive;
    rate.updatedBy = req.user._id;
    rate.history.push(auditEntry);
  }

  await rate.save();

  res
    .status(isNew ? 201 : 200)
    .json(
      new ApiResponse(
        isNew ? 201 : 200,
        { rate },
        isNew ? "Metal rate created" : "Metal rate updated"
      )
    );
});

export const getProductPriceBreakup = asyncHandler(async (req, res) => {
  const { productId, slug, variantId, quantity, discount, shippingFee, gstType } =
    req.body;

  const query = productId
    ? { _id: productId, status: "active" }
    : { slug: slug.trim().toLowerCase(), status: "active" };

  const product = await Product.findOne(query);
  if (!product) {
    throw new ApiError(404, "Product not found");
  }

  if (variantId) {
    const variant = (product.variants || []).find(
      (v) => String(v._id) === String(variantId)
    );
    if (!variant) {
      throw new ApiError(404, "Product variant not found");
    }
  }

  const metalRate = await MetalRate.findOne({
    metal: product.metal,
    purity: product.purity,
    isActive: true,
  });

  if (!metalRate) {
    throw new ApiError(
      404,
      `Active metal rate not configured for ${product.metal} ${product.purity}`
    );
  }

  const pricing = calculateProductPrice({
    product,
    ratePerGram: metalRate.ratePerGram,
    variantId,
    quantity,
    discount,
    shippingFee,
    gstType,
  });

  res.status(200).json(
    new ApiResponse(
      200,
      {
        product: {
          _id: product._id,
          sku: product.sku,
          name: product.name,
          slug: product.slug,
          metal: product.metal,
          purity: product.purity,
        },
        rate: {
          ratePerGram: metalRate.ratePerGram,
          source: metalRate.source,
          effectiveDate: metalRate.effectiveDate,
        },
        pricing,
      },
      "Price breakup calculated"
    )
  );
});
