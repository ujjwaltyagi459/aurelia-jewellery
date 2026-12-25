import { Router } from "express";
import homepageRoutes from "./homepage.routes.js";
import healthRoutes from "./health.routes.js";
import shippingRoutes from "./shipping.routes.js";
import {
  listBanners,
  listOccasions,
  listReels,
} from "../controllers/cms.controller.js";
import authRoutes from "./auth.routes.js";
import userRoutes from "./user.routes.js";
import categoryRoutes from "./category.routes.js";
import productRoutes from "./product.routes.js";
import rateRoutes from "./rate.routes.js";
import pricingRoutes from "./pricing.routes.js";
import cartRoutes from "./cart.routes.js";
import wishlistRoutes from "./wishlist.routes.js";
import couponRoutes from "./coupon.routes.js";
import checkoutRoutes from "./checkout.routes.js";
import paymentRoutes from "./payment.routes.js";
import orderRoutes from "./order.routes.js";
import reviewRoutes from "./review.routes.js";
import appointmentRoutes from "./appointment.routes.js";
import enquiryRoutes from "./enquiry.routes.js";
import supportRoutes from "./support.routes.js";
import cmsRoutes from "./cms.routes.js";
import adminCmsRoutes from "./adminCms.routes.js";
import uploadRoutes from "./upload.routes.js";
import adminRoutes from "./admin.routes.js";

const router = Router();

router.use("/", homepageRoutes);
router.use("/health", healthRoutes);
router.use("/shipping", shippingRoutes);
router.get("/banners", listBanners);
router.get("/reels", listReels);
router.get("/stories", listReels);
router.get("/occasions", listOccasions);
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/categories", categoryRoutes);
router.use("/products", productRoutes);
router.use("/rates", rateRoutes);
router.use("/pricing", pricingRoutes);
router.use("/cart", cartRoutes);
router.use("/wishlist", wishlistRoutes);
router.use("/coupons", couponRoutes);
router.use("/checkout", checkoutRoutes);
router.use("/payments", paymentRoutes);
router.use("/orders", orderRoutes);
router.use("/reviews", reviewRoutes);
router.use("/appointments", appointmentRoutes);
router.use("/enquiries", enquiryRoutes);
router.use("/support", supportRoutes);
router.use("/cms", cmsRoutes);
router.use("/admin/cms", adminCmsRoutes);
router.use("/uploads", uploadRoutes);
router.use("/admin", adminRoutes);

export default router;




