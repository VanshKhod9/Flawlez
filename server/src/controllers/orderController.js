import prisma from "../config/prisma.js";
import {
  parsePrice,
  getRazorpayClient,
  verifyRazorpaySignature,
  verifyWebhookSignature,
} from "../utils/payment.js";
import { cleanText, isValidEmail } from "../utils/validation.js";

const MAX_CART_LINES = 50;
const GRIND_OPTIONS = ["Whole Bean", "Espresso", "Pour-over", "French Press"];

// These messages are written for customers; anything else stays in the server log.
class CheckoutError extends Error {}

const requiredShippingFields = [
  "fullName",
  "email",
  "mobileNumber",
  "address",
  "city",
  "state",
  "zipCode",
  "country",
];

const roundCurrency = (value) => Number(Number(value).toFixed(2));

const normalizeOrderResponse = (order) => ({
  ...order,
  subtotal: Number(order.subtotal ?? 0),
  discountAmount: Number(order.discountAmount ?? 0),
  total: Number(order.total),
  orderData: Array.isArray(order.orderData) ? order.orderData : [],
});

// "address" can hold both saved address lines (200 characters each) plus the ", " between them.
const pickShippingAddress = (body) =>
  Object.fromEntries(
    requiredShippingFields.map((field) => [
      field,
      cleanText(body[field], field === "address" ? 402 : 200),
    ])
  );

const validateShipping = (shippingAddress) =>
  requiredShippingFields.find((field) => !String(shippingAddress[field] || "").trim());

const normalizeCartItems = async (cart) => {
  if (cart.length > MAX_CART_LINES || cart.some((item) => !item || typeof item !== "object")) {
    throw new CheckoutError("Your cart could not be read. Please refresh and try again.");
  }

  const numericIds = [];
  const slugs = [];

  for (const item of cart) {
    const rawId = item.productId ?? item.slug ?? item.id;
    if (rawId == null) continue;

    if (/^\d{1,9}$/.test(String(rawId))) {
      numericIds.push(Number(rawId));
    } else {
      slugs.push(String(rawId));
    }
  }

  const products = await prisma.product.findMany({
    where: {
      isActive: true,
      OR: [
        numericIds.length > 0 ? { id: { in: numericIds } } : undefined,
        slugs.length > 0 ? { slug: { in: slugs } } : undefined,
      ].filter(Boolean),
    },
  });

  const byId = new Map(products.map((product) => [String(product.id), product]));
  const bySlug = new Map(products.map((product) => [product.slug, product]));

  const requestedByProduct = new Map();

  return cart.map((item) => {
    const rawId = String(item.productId ?? item.slug ?? item.id ?? "");
    const product = bySlug.get(rawId) || byId.get(rawId);

    if (!product) {
      throw new CheckoutError(`Product unavailable: ${cleanText(item.name, 80) || "unknown item"}`);
    }

    const quantity = Math.max(1, Math.floor(Number(item.quantity)) || 1);
    const requested = (requestedByProduct.get(product.id) || 0) + quantity;
    requestedByProduct.set(product.id, requested);
    const selectedWeight = String(product.weight || "").trim();
    const selectedGrind = GRIND_OPTIONS.includes(item.selectedGrind)
      ? item.selectedGrind
      : GRIND_OPTIONS[0];
    const selectedGrindKey = selectedGrind.replace(/\s+/g, "-").toLowerCase();
    const unitPrice = roundCurrency(parsePrice(product.price));

    if (product.stock < requested) {
      throw new CheckoutError(`${product.name} is out of stock for the selected quantity.`);
    }

    const lineDescription = [product.shortDescription, selectedWeight, selectedGrind]
      .filter(Boolean)
      .join(" • ");

    return {
      id: `${product.id}-${selectedGrindKey}`,
      productId: product.id,
      slug: product.slug,
      name: product.name,
      description: lineDescription,
      price: unitPrice,
      unitPrice,
      image: product.image,
      quantity,
      weight: String(product.weight || selectedWeight || "").trim() || null,
      selectedWeight: selectedWeight || null,
      selectedGrind,
      lineTotal: roundCurrency(unitPrice * quantity),
    };
  });
};

const loadCoupon = async (couponCode, subtotal) => {
  if (!couponCode) {
    return { coupon: null, discountAmount: 0, appliedCode: null };
  }

  const code = cleanText(couponCode, 60).toUpperCase();
  const coupon = await prisma.coupon.findUnique({ where: { code } });

  if (!coupon || !coupon.isActive) {
    throw new CheckoutError("Coupon is invalid or inactive.");
  }

  const now = new Date();

  if (coupon.startsAt && coupon.startsAt > now) {
    throw new CheckoutError("Coupon is not active yet.");
  }

  if (coupon.expiresAt && coupon.expiresAt < now) {
    throw new CheckoutError("Coupon has expired.");
  }

  if (coupon.usageLimit != null && coupon.usageCount >= coupon.usageLimit) {
    throw new CheckoutError("Coupon usage limit reached.");
  }

  if (subtotal < Number(coupon.minOrderValue || 0)) {
    throw new CheckoutError(`Coupon requires a minimum order of ₹${Number(coupon.minOrderValue).toFixed(2)}.`);
  }

  let discountAmount = 0;

  if (coupon.type === "percentage") {
    discountAmount = roundCurrency((subtotal * Number(coupon.value)) / 100);
    if (coupon.maxDiscount != null) {
      discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
    }
  } else {
    discountAmount = Math.min(subtotal, Number(coupon.value));
  }

  return {
    coupon,
    discountAmount,
    appliedCode: code,
  };
};

const markOrderPaid = ({ order, paymentId }) =>
  prisma.$transaction(async (tx) => {
    // The browser and the Razorpay webhook both report a payment. Only the first one
    // to flip the status continues, so stock and coupons are never counted twice.
    const claimed = await tx.order.updateMany({
      where: { id: order.id, paymentStatus: { not: "paid" } },
      data: {
        paymentStatus: "paid",
        providerPaymentId: paymentId || order.providerPaymentId,
        paymentError: null,
      },
    });

    if (claimed.count === 0) {
      return order;
    }

    const shortages = [];

    for (const item of Array.isArray(order.orderData) ? order.orderData : []) {
      const quantity = Number(item.quantity);
      const updated = await tx.product.updateMany({
        where: { id: Number(item.productId), stock: { gte: quantity } },
        data: { stock: { decrement: quantity } },
      });

      if (updated.count === 0) {
        shortages.push(item.name);
        await tx.product.updateMany({
          where: { id: Number(item.productId) },
          data: { stock: 0 },
        });
      }
    }

    if (order.couponCode) {
      await tx.coupon.updateMany({
        where: { code: order.couponCode },
        data: { usageCount: { increment: 1 } },
      });
    }

    // The customer has already paid, so the order stands and the shortage is noted on it.
    if (shortages.length > 0) {
      console.error(`Order ${order.id} was paid but stock ran out for: ${shortages.join(", ")}`);
      await tx.order.update({
        where: { id: order.id },
        data: { paymentError: `Paid, but stock ran out for: ${shortages.join(", ")}` },
      });
    }

    return order;
  });

// A paid order must never be turned back into a failed one.
const markOrderFailed = (orderId, reason) =>
  prisma.order.updateMany({
    where: { id: orderId, paymentStatus: { not: "paid" } },
    data: { paymentStatus: "failed", paymentError: cleanText(reason, 300) || "Payment failed" },
  });

export const checkout = async (req, res) => {
  const razorpay = getRazorpayClient();

  if (!razorpay) {
    return res.status(503).json({
      success: false,
      message: "Razorpay is not configured. Add live payment credentials before checkout.",
    });
  }

  try {
    const { cart, couponCode } = req.body || {};
    const shippingAddress = pickShippingAddress(req.body || {});
    const username = req.user.username;

    if (!Array.isArray(cart) || cart.length === 0) {
      return res.status(400).json({ message: "Cart is empty.", success: false });
    }

    const missingField = validateShipping(shippingAddress);
    if (missingField) {
      return res.status(400).json({
        message: `Missing shipping field: ${missingField}`,
        success: false,
      });
    }

    if (!isValidEmail(shippingAddress.email)) {
      return res
        .status(400)
        .json({ message: "Please enter a valid email address.", success: false });
    }

    const sanitizedCart = await normalizeCartItems(cart);
    const subtotal = roundCurrency(
      sanitizedCart.reduce((sum, item) => sum + Number(item.lineTotal), 0)
    );
    const { coupon, discountAmount, appliedCode } = await loadCoupon(couponCode, subtotal);
    const total = roundCurrency(Math.max(0, subtotal - discountAmount));
    const orderAmountPaise = Math.max(100, Math.round(total * 100));

    if (!Number.isFinite(orderAmountPaise) || orderAmountPaise < 100) {
      return res.status(400).json({
        success: false,
        message: "Order amount must be at least 100 paise.",
      });
    }

    const order = await prisma.order.create({
      data: {
        username,
        orderData: sanitizedCart,
        shippingAddress,
        subtotal,
        discountAmount,
        total,
        couponCode: appliedCode,
        paymentStatus: "pending",
        fulfillmentStatus: "processing",
        paymentProvider: "razorpay",
      },
    });

    const razorpayOrder = await razorpay.orders.create({
      amount: orderAmountPaise,
      currency: "INR",
      receipt: `flawlez_${order.id}`,
      notes: {
        orderId: String(order.id),
        customer: username,
        couponCode: appliedCode || "",
      },
    });

    await prisma.order.update({
      where: { id: order.id },
      data: { providerOrderId: razorpayOrder.id },
    });

    res.json({
      success: true,
      orderId: order.id,
      keyId: process.env.RAZORPAY_KEY_ID,
      order_id: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
      razorpayOrder,
      pricing: {
        subtotal,
        discountAmount,
        total,
      },
      coupon: coupon
        ? {
            code: appliedCode,
            description: coupon.description,
            discountAmount,
          }
        : null,
    });
  } catch (error) {
    if (error instanceof CheckoutError) {
      return res.status(400).json({ message: error.message, success: false });
    }

    // A Razorpay 401 means our keys are wrong. Passing it on would sign the customer out.
    console.error("Checkout error:", error);
    res.status(error?.statusCode ? 502 : 500).json({
      message: "We could not start your payment. Please try again shortly.",
      success: false,
    });
  }
};

export const verifyPayment = async (req, res) => {
  const razorpay = getRazorpayClient();

  if (!razorpay || !process.env.RAZORPAY_KEY_SECRET) {
    return res.status(503).json({ message: "Razorpay not configured.", success: false });
  }

  try {
    const { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    const username = req.user.username;

    if (!orderId || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: "Missing required Razorpay verification fields.",
      });
    }

    const order = await prisma.order.findFirst({
      where: {
        id: Number(orderId),
        username,
      },
    });

    if (!order) {
      return res.status(404).json({ message: "Order not found.", success: false });
    }

    if (order.providerOrderId !== razorpay_order_id) {
      return res.status(400).json({ message: "Payment order mismatch.", success: false });
    }

    const signatureOk = verifyRazorpaySignature({
      orderId: razorpay_order_id,
      paymentId: razorpay_payment_id,
      signature: razorpay_signature,
      secret: process.env.RAZORPAY_KEY_SECRET,
    });

    if (!signatureOk) {
      await markOrderFailed(order.id, "Signature verification failed");

      return res.status(400).json({ message: "Payment verification failed.", success: false });
    }

    const updatedOrder = await markOrderPaid({
      order,
      paymentId: razorpay_payment_id,
    });

    res.json({ success: true, message: "Payment verified.", orderId: updatedOrder.id });
  } catch (error) {
    console.error("Verify payment error:", error);
    res.status(500).json({ message: "Server error", success: false });
  }
};

export const recordPaymentFailure = async (req, res) => {
  try {
    const { orderId, reason } = req.body || {};
    const username = req.user.username;

    const order = await prisma.order.findFirst({
      where: { id: Number(orderId), username },
    });

    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found." });
    }

    await markOrderFailed(order.id, reason);

    res.json({ success: true });
  } catch (error) {
    console.error("Record payment failure error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const validateCoupon = async (req, res) => {
  try {
    const { couponCode, cart } = req.body || {};

    if (!Array.isArray(cart) || cart.length === 0) {
      return res.status(400).json({ success: false, message: "Cart is empty." });
    }

    const sanitizedCart = await normalizeCartItems(cart);
    const subtotal = roundCurrency(
      sanitizedCart.reduce((sum, item) => sum + Number(item.lineTotal), 0)
    );
    const { coupon, discountAmount, appliedCode } = await loadCoupon(couponCode, subtotal);

    if (!coupon) {
      return res.status(400).json({ success: false, message: "Enter a coupon code." });
    }

    res.json({
      success: true,
      coupon: {
        code: appliedCode,
        description: coupon.description,
        discountAmount,
      },
      pricing: {
        subtotal,
        discountAmount,
        total: roundCurrency(Math.max(0, subtotal - discountAmount)),
      },
    });
  } catch (error) {
    if (error instanceof CheckoutError) {
      return res.status(400).json({ success: false, message: error.message });
    }

    console.error("Validate coupon error:", error);
    res.status(500).json({ success: false, message: "Coupon could not be checked." });
  }
};

export const razorpayWebhook = async (req, res) => {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      return res.status(204).end();
    }

    const signature = req.headers["x-razorpay-signature"];
    const body = req.body.toString("utf8");

    const valid = verifyWebhookSignature({
      body,
      signature,
      secret: webhookSecret,
    });

    if (!valid) {
      return res.status(400).json({ success: false, message: "Invalid webhook signature." });
    }

    const event = JSON.parse(body);
    const paymentEntity = event.payload?.payment?.entity;
    const providerOrderId = paymentEntity?.order_id;

    if (!providerOrderId) {
      return res.status(200).json({ success: true });
    }

    const order = await prisma.order.findFirst({
      where: { providerOrderId },
    });

    if (!order) {
      return res.status(200).json({ success: true });
    }

    if (event.event === "payment.captured" || event.event === "payment.authorized") {
      await markOrderPaid({
        order,
        paymentId: paymentEntity.id,
      });
    }

    if (event.event === "payment.failed") {
      await markOrderFailed(order.id, paymentEntity.error_description);
    }

    res.status(200).json({ success: true });
  } catch (error) {
    console.error("Razorpay webhook error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  }
};

export const getOrderById = async (req, res) => {
  try {
    const orderId = Number(req.params.orderId);
    const username = req.user.username;

    const order = await prisma.order.findFirst({
      where: { id: orderId, username },
    });

    if (!order) {
      return res.status(404).json({ message: "Order not found.", success: false });
    }

    res.json({ success: true, order: normalizeOrderResponse(order) });
  } catch (error) {
    console.error("Get order error:", error);
    res.status(500).json({ message: "Server error", success: false });
  }
};
