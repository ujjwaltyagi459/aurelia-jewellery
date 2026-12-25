# AURELIA JEWELLERY — FRONTEND API HANDOFF

## 1. API Configuration

**Base URL**
`http://localhost:5000/api/v1`

**Production URL:** Backend deployment URL confirm hone ke baad yahan update karein.

**Content-Type:** `application/json`

**Authentication:** Protected endpoints ke liye:
`Authorization: Bearer <accessToken>`

All IDs are MongoDB ObjectIds unless stated otherwise.

## 2. Standard Response Format

Success response generally follows:

```json
{
  "statusCode": 200,
  "data": {},
  "message": "Success",
  "success": true
}
```

Error response generally follows:

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Error message"
}
```

Validation errors may include an `errors` array.

Use the actual returned response fields. Do not assume every endpoint returns identical data.

---

# 3. PUBLIC / CUSTOMER APIs

## A. Homepage

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/` | No | Homepage data |
| GET | `/banners` | No | Homepage banners |
| GET | `/reels` | No | Homepage reels |
| GET | `/stories` | No | Stories (same handler as reels) |
| GET | `/occasions` | No | Occasion listings |

## B. Authentication

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/auth/register` | No | Register customer |
| POST | `/auth/login` | No | Customer/admin login |
| POST | `/auth/refresh` | No | Refresh access token |
| POST | `/auth/logout` | No | Logout |
| POST | `/auth/forgot-password` | No | Forgot password |
| POST | `/auth/reset-password` | No | Reset password |

### Register request

```json
{
  "name": "Customer Name",
  "email": "customer@example.com",
  "phone": "+919876543210",
  "password": "Password@123"
}
```

- name: required, 2–100 characters
- email: required, valid email
- phone: optional
- password: required, 8–128 characters

### Login request

```json
{
  "email": "customer@example.com",
  "password": "Password@123"
}
```

### Forgot password

```json
{
  "email": "customer@example.com"
}
```

### Reset password

```json
{
  "token": "RESET_TOKEN",
  "password": "NewPassword@123"
}
```

**Important:** Token response structure, cookie behavior and refresh/logout payload must be taken from the actual auth controller.

## C. User Profile & Addresses

All endpoints require authentication.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/users/me` | Get logged-in profile |
| PATCH | `/users/me` | Update profile |
| GET | `/users/me/addresses` | List addresses |
| POST | `/users/me/addresses` | Add address |
| PATCH | `/users/me/addresses/:addressId` | Update address |
| DELETE | `/users/me/addresses/:addressId` | Delete address |
| GET | `/users/` | List users (admin only) |

### Update profile

```json
{
  "name": "Customer Name",
  "email": "customer@example.com",
  "phone": "+919876543210",
  "ringSize": "12",
  "occasionDate": {
    "birthday": "2000-01-01",
    "anniversary": "2025-02-14"
  }
}
```

Send only fields being updated. At least one field is required.

### Add address

```json
{
  "label": "Home",
  "fullName": "Customer Name",
  "phone": "+919876543210",
  "line1": "House 10, Main Road",
  "line2": "Near Market",
  "city": "Delhi",
  "state": "Delhi",
  "postalCode": "110001",
  "country": "India",
  "isDefault": true
}
```

Required: fullName, phone, line1, city, state, postalCode.

## D. Categories

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/categories/` | No | List categories |
| GET | `/categories/:idOrSlug` | No | Category details |
| GET | `/categories/admin` | Admin | Admin category listing |
| POST | `/categories/` | Admin | Create category |
| PATCH | `/categories/:id` | Admin | Update category |
| DELETE | `/categories/:id` | Admin | Delete category |

### Create category

```json
{
  "name": "Gold Rings",
  "slug": "gold-rings",
  "description": "Gold ring collection",
  "parent": null,
  "isActive": true,
  "displayOrder": 1
}
```

## E. Products

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/products/` | No | Product listing |
| GET | `/products/:slug` | No | Product details |
| GET | `/products/:slug/related` | No | Related products |
| GET | `/products/admin` | Admin | Admin product listing |
| POST | `/products/` | Admin | Create product |
| PATCH | `/products/:id` | Admin | Update product |
| DELETE | `/products/:id` | Admin | Delete product |

### Product listing query parameters

| Parameter | Purpose |
|---|---|
| page | Page number |
| limit | Results per page (1–100) |
| category | Category ID |
| metal | Metal filter |
| purity | Purity filter |
| search / q | Search products |
| occasion | Occasion filter |
| sort | Sorting |
| minWeight / maxWeight | Weight range |
| minPrice / maxPrice | Price range |
| isFeatured | Featured filter |
| isBestSeller | Bestseller filter |
| isBridal | Bridal filter |
| isNew | New product filter |
| inStock | Stock availability |
| isBisHallmarked | BIS hallmark filter |

Supported sort values:
`newest`, `oldest`, `name`, `weight`, `date`, `name_asc`, `name_desc`, `weight_asc`, `weight_desc`, `price_asc`, `price_desc`, `rating`.

### Product create/update

Product creation validator supports fields including:

- sku, name, category, metal, purity
- weight-related fields
- makingCharges
- stones, images, variants
- stock
- status: draft, active, inactive, archived
- isFeatured, isBestSeller, isBridal, isNew
- occasions

**Note:** Use the exact Product model/controller structure for complete nested object formats. Do not invent variant or stone payload formats.

## F. Live Metal Rates

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/rates/` | No | Get live rates |
| GET | `/rates/:metal/:purity/history` | No | Rate history |
| PUT | `/rates/` | Admin | Add/update metal rate |

Supported metals:
`gold`, `silver`, `platinum`, `rose_gold`, `white_gold`, `mixed`.

### Update rate

```json
{
  "metal": "gold",
  "purity": "22K",
  "ratePerGram": 7500,
  "source": "Admin",
  "effectiveDate": "2026-12-24T00:00:00.000Z",
  "isActive": true,
  "note": "Updated market rate"
}
```

## G. Product Pricing

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/pricing/breakup` | No | Calculate product price breakup |

### Request

Either productId or slug is required.

```json
{
  "productId": "PRODUCT_MONGODB_ID",
  "variantId": "VARIANT_MONGODB_ID",
  "quantity": 1,
  "shippingFee": 0,
  "gstType": "cgst_sgst",
  "discount": {
    "type": "flat",
    "value": 100
  }
}
```

`gstType`: `cgst_sgst` or `igst`.

Discount type: `flat` or `percentage`.

## H. Cart

All cart endpoints require authentication.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/cart/` | Get cart |
| POST | `/cart/merge` | Merge guest cart |
| POST | `/cart/items` | Add cart item |
| PATCH | `/cart/items/:itemId` | Update quantity |
| DELETE | `/cart/items/:itemId` | Remove item |
| DELETE | `/cart/` | Clear cart |
| POST | `/cart/coupon` | Apply coupon |
| DELETE | `/cart/coupon` | Remove coupon |

### Add cart item

```json
{
  "productId": "PRODUCT_MONGODB_ID",
  "variantId": "VARIANT_MONGODB_ID",
  "quantity": 1
}
```

### Update quantity

```json
{
  "quantity": 2
}
```

### Apply coupon

```json
{
  "code": "WELCOME10"
}
```

Cart GET/DELETE may accept query parameter:
`gstType=cgst_sgst` or `gstType=igst`.

Guest cart merge payload should be confirmed from cart controller before integration.

## I. Wishlist

All endpoints require authentication.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/wishlist/` | Get wishlist |
| POST | `/wishlist/items` | Add wishlist item |
| DELETE | `/wishlist/items/:productId` | Remove wishlist item |

### Add wishlist item

```json
{
  "productId": "PRODUCT_MONGODB_ID"
}
```

## J. Coupons

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/coupons/active` | No | Active coupons |
| GET | `/coupons/` | Admin | List all coupons |
| POST | `/coupons/` | Admin | Create coupon |
| PATCH | `/coupons/:id` | Admin | Update coupon |
| DELETE | `/coupons/:id` | Admin | Delete coupon |

### Create coupon

```json
{
  "code": "WELCOME10",
  "description": "Welcome discount",
  "discountType": "percentage",
  "discountValue": 10,
  "maxDiscount": 500,
  "minOrderAmount": 1000,
  "applicableCategories": [],
  "usageLimit": 100,
  "startsAt": "2026-12-24T00:00:00.000Z",
  "expiresAt": "2027-12-24T00:00:00.000Z",
  "isActive": true
}
```

Discount type: `percentage` or `fixed`.

## K. Shipping Availability

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/shipping/check` | No | Check shipping availability |

**Note:** Confirm exact query parameter names and response fields from shipping controller.

## L. Checkout

All endpoints require authentication.

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/checkout/summary` | Calculate checkout summary |
| POST | `/checkout/orders` | Create checkout order |

### Checkout request

Either addressId or shippingAddress is required.

```json
{
  "addressId": "ADDRESS_MONGODB_ID",
  "gstType": "cgst_sgst",
  "paymentMethod": "razorpay",
  "deliverySpeed": "standard",
  "giftNote": "Happy Anniversary"
}
```

Alternative shippingAddress:

```json
{
  "shippingAddress": {
    "fullName": "Customer Name",
    "phone": "+919876543210",
    "line1": "House 10, Main Road",
    "city": "Delhi",
    "state": "Delhi",
    "postalCode": "110001"
  },
  "gstType": "cgst_sgst",
  "paymentMethod": "razorpay",
  "deliverySpeed": "standard"
}
```

Allowed:
- gstType: `cgst_sgst`, `igst`
- paymentMethod: `razorpay`, `cod`
- deliverySpeed: `standard`, `express`

## M. Payments

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/payments/verify` | Yes | Verify Razorpay payment |
| POST | `/payments/failure` | Yes | Report payment failure |
| POST | `/payments/webhook` | No (signature verified) | Razorpay webhook |

### Verify payment

```json
{
  "razorpayOrderId": "order_xxxxx",
  "razorpayPaymentId": "pay_xxxxx",
  "razorpaySignature": "RAZORPAY_SIGNATURE"
}
```

### Payment failure

```json
{
  "razorpayOrderId": "order_xxxxx",
  "status": "failed",
  "reason": "Payment failed"
}
```

Allowed status: `failed`, `cancelled`.

**Important:** Webhook is server-to-server. Frontend should not call it. Frontend should use checkout order response and payment verification flow.

## N. Orders

All order routes require authentication. Admin-specific routes require admin role.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/orders/` | Customer | My orders |
| GET | `/orders/:id` | Customer | Order details |
| GET | `/orders/:id/tracking` | Customer | Order tracking |
| GET | `/orders/:id/invoice` | Customer | Invoice |
| POST | `/orders/:id/cancel` | Customer | Cancel order |
| POST | `/orders/:id/return` | Customer | Request return |
| POST | `/orders/:id/exchange` | Customer | Request exchange |
| GET | `/orders/admin` | Admin | All orders |
| PATCH | `/orders/:id/status` | Admin | Update order status |
| PATCH | `/orders/returns/:returnId` | Admin | Process return/refund |
| PATCH | `/orders/exchanges/:exchangeId` | Admin | Process exchange |

### Return request

```json
{
  "reason": "Product received damaged"
}
```

### Exchange request

```json
{
  "reason": "Need a different size"
}
```

### Admin update order status

```json
{
  "status": "shipped",
  "note": "Dispatched",
  "tracking": {}
}
```

Allowed status:
`confirmed`, `processing`, `shipped`, `delivered`, `failed`, `cancelled`, `expired`.

### Admin process return

```json
{
  "status": "approved",
  "refundStatus": "pending"
}
```

Return status:
`requested`, `approved`, `rejected`, `picked_up`, `refunded`.

Refund status:
`pending`, `initiated`, `completed`, `failed`.

### Admin process exchange

```json
{
  "status": "valued",
  "valuation": {
    "exchangeValue": 1000
  }
}
```

Exchange status:
`requested`, `valued`, `approved`, `rejected`, `completed`.

## O. Reviews

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/reviews/product/:productId` | No | Product reviews |
| POST | `/reviews/` | Yes | Add review |
| PATCH | `/reviews/:id` | Yes | Update review |
| DELETE | `/reviews/:id` | Yes | Delete review |

### Create review

```json
{
  "productId": "PRODUCT_MONGODB_ID",
  "rating": 5,
  "title": "Excellent quality",
  "comment": "Beautiful jewellery and great finishing."
}
```

Rating: 1–5.

## P. Appointments

All appointment routes require authentication. Admin routes require admin role.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/appointments/` | Customer | Book appointment |
| GET | `/appointments/` | Customer | My appointments |
| POST | `/appointments/:id/cancel` | Customer | Cancel appointment |
| GET | `/appointments/admin` | Admin | All appointments |
| PATCH | `/appointments/:id` | Admin | Manage appointment |

### Book appointment

```json
{
  "type": "in_store",
  "preferredDate": "2027-01-15",
  "timeSlot": "11:00 AM - 12:00 PM",
  "storeLocation": "Delhi Store",
  "notes": "Gold ring consultation"
}
```

Type:
`in_store`, `virtual_consultation`.

### Admin manage appointment

```json
{
  "status": "confirmed",
  "adminNote": "Appointment confirmed"
}
```

Status:
`scheduled`, `confirmed`, `completed`, `cancelled`.

## Q. Enquiries

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/enquiries/` | No | Submit enquiry |
| GET | `/enquiries/track/:ticketNumber` | No | Track enquiry |
| GET | `/enquiries/admin` | Admin | List enquiries |
| PATCH | `/enquiries/:id` | Admin | Manage enquiry |

### Submit enquiry

```json
{
  "name": "Customer Name",
  "email": "customer@example.com",
  "subject": "Custom jewellery",
  "message": "I need a custom design."
}
```

### Admin manage enquiry

```json
{
  "status": "in_progress",
  "adminResponse": "We are reviewing your request."
}
```

Status:
`open`, `in_progress`, `resolved`, `closed`.

## R. Customer Support

All support routes require authentication. Admin routes require admin role.

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/support/` | Customer | Create support ticket |
| GET | `/support/` | Customer | My tickets |
| GET | `/support/:id` | Customer | Ticket details |
| GET | `/support/admin` | Admin | All support tickets |
| PATCH | `/support/:id` | Admin | Manage support ticket |

### Create support ticket

```json
{
  "orderId": "ORDER_MONGODB_ID",
  "category": "order",
  "subject": "Order status",
  "description": "Please update my order status.",
  "priority": "medium"
}
```

Category:
`order`, `payment`, `product`, `return_exchange`, `general`.

Priority:
`low`, `medium`, `high`.

### Admin manage ticket

```json
{
  "status": "in_progress",
  "priority": "high",
  "adminNote": "Checking with dispatch team"
}
```

Status:
`open`, `in_progress`, `resolved`, `closed`.

## S. Health

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| GET | `/health` | No | Backend health check |

---

# 4. ADMIN APIs

All admin APIs require:
`Authorization: Bearer <adminAccessToken>`

## A. Dashboard & Reports

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/admin/dashboard` | Dashboard statistics |
| GET | `/admin/reports/sales` | Sales report |

Query filters for reports must be confirmed from controller implementation.

## B. Admin Users

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/admin/users` | List customers |
| GET | `/admin/users/:userId` | Customer details |
| PATCH | `/admin/users/:userId/status` | Activate/deactivate customer |

## C. Inventory Management

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/admin/inventory/low-stock` | Low-stock products |
| GET | `/admin/inventory/audit-logs` | Inventory adjustment history |
| PATCH | `/admin/inventory/:productId/stock` | Adjust stock |

### Low-stock query parameters

| Parameter | Default | Description |
|---|---:|---|
| threshold | 5 | Maximum stock considered low |
| page | 1 | Page number |
| limit | 20 | Results per page, max 100 |

Example:
`GET /admin/inventory/low-stock?threshold=5&page=1&limit=20`

### Adjust stock

```json
{
  "quantityChange": 10,
  "reason": "New stock received",
  "variantId": "VARIANT_MONGODB_ID"
}
```

- quantityChange: required non-zero integer
- reason: required, 1–500 characters
- variantId: optional MongoDB ObjectId

Use a negative quantityChange to decrease stock.

### Audit log query parameters

| Parameter | Description |
|---|---|
| page | Page number |
| limit | Results per page, max 100 |
| productId | Optional product filter |

Example:
`GET /admin/inventory/audit-logs?page=1&limit=20&productId=PRODUCT_ID`

## D. Homepage Content Management

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/admin/:type` | Create homepage content |
| PATCH | `/admin/:type/:id` | Update homepage content |
| DELETE | `/admin/:type/:id` | Delete homepage content |

The `type` value and payload structure must be confirmed from homepage controller.

---

# 5. FRONTEND PAGE → API MAPPING

| Frontend Page / Feature | APIs |
|---|---|
| Home | `/`, `/banners`, `/reels`, `/stories`, `/occasions` |
| Register | `/auth/register` |
| Login | `/auth/login` |
| Forgot Password | `/auth/forgot-password` |
| Reset Password | `/auth/reset-password` |
| My Account | `/users/me` |
| Address Book | `/users/me/addresses` |
| Category Listing | `/categories/` |
| Category Details | `/categories/:idOrSlug` |
| Product Listing | `/products/` |
| Product Details | `/products/:slug` |
| Related Products | `/products/:slug/related` |
| Metal Rates | `/rates/` |
| Price Calculator | `/pricing/breakup` |
| Cart | `/cart/` |
| Wishlist | `/wishlist/` |
| Coupons | `/coupons/active` |
| Checkout Summary | `/checkout/summary` |
| Place Order | `/checkout/orders` |
| Payment | `/payments/verify`, `/payments/failure` |
| My Orders | `/orders/` |
| Order Details | `/orders/:id` |
| Tracking | `/orders/:id/tracking` |
| Invoice | `/orders/:id/invoice` |
| Return / Exchange | `/orders/:id/return`, `/orders/:id/exchange` |
| Product Reviews | `/reviews/product/:productId` |
| Book Appointment | `/appointments/` |
| Enquiry Form | `/enquiries/` |
| Enquiry Tracking | `/enquiries/track/:ticketNumber` |
| Customer Support | `/support/` |

---

# 6. IMPORTANT INTEGRATION NOTES

1. Use the base URL from the environment configuration. Do not hardcode localhost in production.
2. Attach the access token to every protected API request.
3. On authentication expiry, use `/auth/refresh` according to the backend refresh-token implementation.
4. Show validation errors returned by the backend near the corresponding form fields.
5. Use server-calculated product prices, GST, discounts and checkout totals. Do not calculate final payable totals independently in the frontend.
6. Never expose Razorpay secret keys in frontend code.
7. Razorpay webhook is backend-to-backend. Frontend must not call the webhook endpoint.
8. Use the returned order/payment identifiers during payment verification.
9. Use pagination metadata returned by listing endpoints.
10. For stock changes, use the admin stock adjustment endpoint rather than directly editing product stock through the product form.
11. Admin screens must be protected by role-based frontend routing as well as backend authorization.
12. For endpoints with unspecified payloads or query parameters, confirm the controller implementation before final integration.

---

# 7. ITEMS TO CONFIRM WITH BACKEND BEFORE FINAL UI INTEGRATION

These details are not fully established by the route and validator inventory alone:

- Exact homepage response and content payloads.
- Shipping availability query parameters and response.
- Refresh token and logout request/response behavior.
- Guest cart merge payload.
- Full product create/update nested variant and stone structure.
- Exact checkout summary and create-order response.
- Razorpay order creation details and payment response.
- Admin dashboard and sales report filters/response.
- Admin user listing filters and status update payload.
- Homepage admin content types and payloads.
- Exact invoice response format.
- Exact support, appointment and enquiry response fields.

**This document is based on the currently inspected route definitions and validators. Where a controller-specific contract is not confirmed, it is explicitly marked for verification rather than guessed.**
