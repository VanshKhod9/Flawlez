import bcrypt from "bcryptjs";
import prisma from "../config/prisma.js";
import {
  issueAccessToken,
  passwordMeetsRequirements,
  PASSWORD_REQUIREMENTS_MESSAGE,
} from "../utils/auth.js";
import { cleanText, isValidEmail } from "../utils/validation.js";

const requiredAddressFields = ["full_name", "line1", "city", "state", "postal_code", "country"];

const mapAddressPayload = (payload) => ({
  label: cleanText(payload.label, 60) || "Default",
  fullName: cleanText(payload.full_name, 120),
  line1: cleanText(payload.line1),
  line2: cleanText(payload.line2) || null,
  city: cleanText(payload.city, 100),
  state: cleanText(payload.state, 100),
  postalCode: cleanText(payload.postal_code, 20),
  country: cleanText(payload.country, 100),
  phone: cleanText(payload.phone, 20) || null,
});

const findMissingAddressField = (body) =>
  requiredAddressFields.find((field) => !cleanText(body?.[field]));

const normalizeAddress = (address) => ({
  ...address,
  full_name: address.fullName,
  postal_code: address.postalCode,
});

const normalizeOrder = (order) => ({
  ...order,
  created_at: order.createdAt,
  payment_status: order.paymentStatus,
  order_data: order.orderData,
  items: Array.isArray(order.orderData) ? order.orderData : [],
  total: Number(order.total),
});

export const getAccount = async (req, res) => {
  try {
    const username = req.user.username;

    const [user, addresses, orders, subscription] = await Promise.all([
      prisma.user.findUnique({
        where: { username },
        select: {
          username: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          isAdmin: true,
          createdAt: true,
        },
      }),
      prisma.address.findMany({
        where: { username },
        orderBy: { createdAt: "desc" },
      }),
      prisma.order.findMany({
        where: { username },
        orderBy: { createdAt: "desc" },
      }),
      prisma.emailSubscription.findUnique({
        where: { username },
      }),
    ]);

    res.json({
      success: true,
      user,
      orders: orders.map(normalizeOrder),
      addresses: addresses.map(normalizeAddress),
      isSubscribed: Boolean(subscription),
    });
  } catch (error) {
    console.error("Error fetching account:", error);
    res.status(500).json({ message: "Server error", success: false });
  }
};

export const addAddress = async (req, res) => {
  try {
    const username = req.user.username;
    const missingField = findMissingAddressField(req.body);

    if (missingField) {
      return res.status(400).json({
        message: `Missing address field: ${missingField}`,
        success: false,
      });
    }

    const address = await prisma.address.create({
      data: {
        username,
        ...mapAddressPayload(req.body),
      },
    });

    res.json({ success: true, address: normalizeAddress(address) });
  } catch (error) {
    console.error("Error adding address:", error);
    res.status(500).json({ message: "Server error", success: false });
  }
};

export const updateAddress = async (req, res) => {
  try {
    const username = req.user.username;
    const addressId = Number(req.params.id);

    const address = await prisma.address.findFirst({
      where: { id: addressId, username },
    });

    if (!address) {
      return res.status(404).json({ message: "Address not found.", success: false });
    }

    const missingField = findMissingAddressField(req.body);
    if (missingField) {
      return res.status(400).json({
        message: `Missing address field: ${missingField}`,
        success: false,
      });
    }

    const updated = await prisma.address.update({
      where: { id: address.id },
      data: mapAddressPayload(req.body),
    });

    res.json({ success: true, address: normalizeAddress(updated) });
  } catch (error) {
    console.error("Error updating address:", error);
    res.status(500).json({ message: "Server error", success: false });
  }
};

export const deleteAddress = async (req, res) => {
  try {
    const username = req.user.username;
    const addressId = Number(req.params.id);

    const address = await prisma.address.findFirst({
      where: { id: addressId, username },
    });

    if (!address) {
      return res.status(404).json({ message: "Address not found.", success: false });
    }

    await prisma.address.delete({
      where: { id: address.id },
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting address:", error);
    res.status(500).json({ message: "Server error", success: false });
  }
};

export const changePassword = async (req, res) => {
  try {
    const username = req.user.username;
    const { currentPassword, newPassword } = req.body || {};

    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return res.status(400).json({
        message: "Current and new password are required.",
        success: false,
      });
    }

    if (!passwordMeetsRequirements(newPassword)) {
      return res.status(400).json({
        message: PASSWORD_REQUIREMENTS_MESSAGE,
        success: false,
      });
    }

    const user = await prisma.user.findUnique({
      where: { username },
      select: { password: true },
    });

    if (!user) {
      return res.status(404).json({ message: "User not found.", success: false });
    }

    const validPassword = await bcrypt.compare(currentPassword, user.password);

    if (!validPassword) {
      return res.status(400).json({
        message: "Current password is incorrect.",
        success: false,
      });
    }

    const hashedNewPassword = await bcrypt.hash(newPassword, 10);

    const updatedUser = await prisma.user.update({
      where: { username },
      data: { password: hashedNewPassword },
      select: { username: true, password: true, isAdmin: true },
    });

    // Every older session stops working, so this device gets a fresh one.
    res.json({
      success: true,
      message: "Password changed successfully.",
      accessToken: issueAccessToken(updatedUser),
    });
  } catch (error) {
    console.error("Error changing password:", error);
    res.status(500).json({ message: "Server error", success: false });
  }
};

export const getSubscriptionStatus = async (req, res) => {
  try {
    const username = req.user.username;

    const subscription = await prisma.emailSubscription.findUnique({
      where: { username },
    });

    res.json({ success: true, isSubscribed: Boolean(subscription) });
  } catch (error) {
    console.error("Error fetching subscription status:", error);
    res.status(500).json({ message: "Server error", success: false });
  }
};

export const subscribeEmail = async (req, res) => {
  try {
    const username = req.user.username;
    const email = cleanText(req.body?.email, 254).toLowerCase();

    if (!isValidEmail(email)) {
      return res
        .status(400)
        .json({ message: "Please enter a valid email address.", success: false });
    }

    await prisma.emailSubscription.upsert({
      where: { username },
      update: { email },
      create: { username, email },
    });

    res.json({
      success: true,
      message: "Successfully subscribed to newsletter.",
    });
  } catch (error) {
    console.error("Error subscribing to newsletter:", error);
    res.status(500).json({ message: "Server error", success: false });
  }
};
