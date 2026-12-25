export const GST_RATE_PERCENT = 3;

export const roundCurrency = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export const calculateMakingCharges = ({ makingCharges, netWeightGrams, metalCost }) => {
  const type = makingCharges?.type || "per_gram";
  const value = Number(makingCharges?.value || 0);

  if (type === "flat") {
    return roundCurrency(value);
  }
  if (type === "percentage") {
    return roundCurrency((metalCost * value) / 100);
  }
  return roundCurrency(netWeightGrams * value);
};

export const calculateStoneCost = (stones = []) => {
  const total = stones.reduce((sum, stone) => {
    const price = Number(stone.price || 0);
    const count = stone.count !== undefined ? Number(stone.count) : 1;
    return sum + price * count;
  }, 0);
  return roundCurrency(total);
};

export const calculateGstBreakdown = (taxableAmount, gstType = "cgst_sgst", gstRatePercent = GST_RATE_PERCENT) => {
  const totalGst = roundCurrency((taxableAmount * gstRatePercent) / 100);

  if (gstType === "igst") {
    return {
      type: "igst",
      ratePercent: gstRatePercent,
      cgst: 0,
      sgst: 0,
      igst: totalGst,
      totalGst,
    };
  }

  const cgst = roundCurrency(totalGst / 2);
  const sgst = roundCurrency(totalGst - cgst);

  return {
    type: "cgst_sgst",
    ratePercent: gstRatePercent,
    cgst,
    sgst,
    igst: 0,
    totalGst,
  };
};

export const calculateProductPrice = ({
  product,
  ratePerGram,
  variantId = null,
  quantity = 1,
  discount = null,
  shippingFee = 0,
  gstType = "cgst_sgst",
}) => {
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  let netWeightGrams = Number(product.weights?.netWeightGrams || 0);

  if (variantId && Array.isArray(product.variants)) {
    const variant = product.variants.find(
      (v) => String(v._id) === String(variantId)
    );
    if (variant && variant.netWeightGrams !== undefined && variant.netWeightGrams !== null) {
      netWeightGrams = Number(variant.netWeightGrams);
    }
  }

  const metalCost = roundCurrency(netWeightGrams * Number(ratePerGram));
  const stoneCost = calculateStoneCost(product.stones || []);
  const makingChargeAmount = calculateMakingCharges({
    makingCharges: product.makingCharges,
    netWeightGrams,
    metalCost,
  });

  const unitSubtotal = roundCurrency(metalCost + stoneCost + makingChargeAmount);
  const subtotal = roundCurrency(unitSubtotal * qty);

  let discountAmount = 0;
  if (discount && Number(discount.value) > 0) {
    if (discount.type === "percentage") {
      const pct = Math.min(100, Math.max(0, Number(discount.value)));
      discountAmount = roundCurrency((subtotal * pct) / 100);
    } else {
      discountAmount = roundCurrency(Number(discount.value));
    }
    discountAmount = Math.min(subtotal, Math.max(0, discountAmount));
  }

  const taxableAmount = roundCurrency(Math.max(0, subtotal - discountAmount));
  const gst = calculateGstBreakdown(taxableAmount, gstType, GST_RATE_PERCENT);
  const shipping = roundCurrency(Math.max(0, Number(shippingFee) || 0));
  const total = roundCurrency(taxableAmount + gst.totalGst + shipping);

  return {
    currency: "INR",
    quantity: qty,
    netWeightGrams,
    ratePerGram: roundCurrency(ratePerGram),
    breakdown: {
      metalCost,
      stoneCost,
      makingCharges: {
        type: product.makingCharges?.type || "per_gram",
        rateOrValue: Number(product.makingCharges?.value || 0),
        amount: makingChargeAmount,
      },
      unitSubtotal,
      subtotal,
      discount: discountAmount,
      taxableAmount,
      gst,
      shipping,
    },
    total,
  };
};
