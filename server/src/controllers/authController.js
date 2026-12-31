import { Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import prisma from "../config/prisma.js";
import {
  isAdminUsername,
  isReservedUsername,
  issueAccessToken,
  issueLoginTicket,
  normalizePhone,
  passwordFingerprint,
  passwordMeetsRequirements,
  PASSWORD_REQUIREMENTS_MESSAGE,
  verifyLoginTicket,
} from "../utils/auth.js";
import { cleanText } from "../utils/validation.js";

const MSG91_SERVER_CONFIG_ERROR =
  "Server OTP verification is not configured. Add MSG91_AUTH_KEY on the backend.";
const MSG91_SERVER_AUTH_ERROR =
  "Server OTP verification failed. Check MSG91_AUTH_KEY on the backend.";
const MSG91_SERVER_VERIFY_ERROR = "Unable to verify OTP with MSG91. Please try again.";
const SERVER_AUTH_CONFIG_ERROR =
  "Server authentication is not configured. Add ACCESS_TOKEN_SECRET on the backend.";
const DATABASE_UNAVAILABLE_ERROR = "Database is temporarily unavailable. Please try again.";
const DATABASE_SCHEMA_ERROR =
  "Database schema is out of date. Restart the backend or apply the latest Prisma schema changes.";
const GOOGLE_SERVER_CONFIG_ERROR =
  "Google sign-in is not configured. Add GOOGLE_CLIENT_ID on the backend.";
const OTP_PHONE_MISMATCH_ERROR = "This OTP was not issued for the phone number on the account.";
const INVALID_LOGIN_MESSAGE = "Invalid username or password.";
const USERNAME_PATTERN = /^[A-Za-z0-9._@+-]{3,60}$/;
const PHONE_PATTERN = /^\+\d{10,15}$/;

// Compared against when a username is unknown, so both cases take the same time.
const UNKNOWN_USER_HASH = bcrypt.hashSync(randomBytes(16).toString("hex"), 10);

const GOOGLE_VERIFY_ERROR = "Unable to verify your Google account. Please try again.";

let googleClient;

const getGoogleClient = () => {
  if (!process.env.GOOGLE_CLIENT_ID) {
    throw new Error(GOOGLE_SERVER_CONFIG_ERROR);
  }

  if (!googleClient) {
    googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
  }

  return googleClient;
};

// MSG91 does not document which response field holds the verified number, so every
// value in the response is checked for it.
const responseIncludesPhone = (value, phone) => {
  if (typeof value === "string" || typeof value === "number") {
    const text = String(value).trim();
    return /^\+?[\d\s-]{10,20}$/.test(text) && normalizePhone(text) === phone;
  }

  if (value && typeof value === "object") {
    return Object.values(value).some((item) => responseIncludesPhone(item, phone));
  }

  return false;
};

const verifyMsg91AccessToken = async (accessToken, expectedPhone) => {
  if (!process.env.MSG91_AUTH_KEY) {
    throw new Error(MSG91_SERVER_CONFIG_ERROR);
  }

  let response;

  try {
    response = await fetch("https://control.msg91.com/api/v5/widget/verifyAccessToken", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        authkey: process.env.MSG91_AUTH_KEY,
        "access-token": accessToken,
      }),
    });
  } catch (error) {
    throw new Error(MSG91_SERVER_VERIFY_ERROR);
  }

  const rawText = await response.text();
  let data = {};

  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(MSG91_SERVER_AUTH_ERROR);
    }

    const description =
      data?.message || data?.error || data?.description || data?.errors?.[0]?.message || "";

    console.error("MSG91 verification error:", response.status, description);
    throw new Error(MSG91_SERVER_VERIFY_ERROR);
  }

  if (data.type !== "success") {
    throw new Error("OTP verification failed");
  }

  // Without this, an OTP sent to any phone would unlock any account.
  if (!expectedPhone || !responseIncludesPhone(data, expectedPhone)) {
    console.error("MSG91 phone check failed. Response fields:", Object.keys(data).join(", "));
    throw new Error(OTP_PHONE_MISMATCH_ERROR);
  }

  return data;
};

const sanitizeUsername = (value) => {
  const cleaned = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 18);

  return cleaned.length >= 3 ? cleaned : "";
};

const buildPreferredGoogleUsername = (payload) => {
  const emailLocalPart = String(payload?.email || "").split("@")[0] || "";
  return (
    sanitizeUsername(emailLocalPart) ||
    sanitizeUsername(payload?.name) ||
    sanitizeUsername(payload?.given_name) ||
    `flawlez${Math.floor(Math.random() * 90000 + 10000)}`
  );
};

const getUniqueUsername = async (tx, baseUsername, currentUserId = null) => {
  let suffix = 0;

  while (true) {
    const suffixText = suffix > 0 ? String(suffix) : "";
    const prefix = baseUsername.slice(0, Math.max(3, 18 - suffixText.length));
    const candidate = `${prefix}${suffixText}`;
    const existingUser = await tx.user.findFirst({
      where: { username: candidate },
    });

    if (!isReservedUsername(candidate) && (!existingUser || existingUser.id === currentUserId)) {
      return candidate;
    }

    suffix += 1;
  }
};

const verifyGoogleCredential = async (credential) => {
  try {
    const ticket = await getGoogleClient().verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();

    if (!payload?.sub || !payload?.email || !payload?.email_verified) {
      throw new Error(GOOGLE_VERIFY_ERROR);
    }

    return payload;
  } catch (error) {
    if (error.message === GOOGLE_SERVER_CONFIG_ERROR) {
      throw error;
    }

    throw new Error(GOOGLE_VERIFY_ERROR);
  }
};

const getConflictMessage = (users, username, phone) => {
  if (
    isReservedUsername(username) ||
    users.some(
      (user) => user.username.toLowerCase() === username.toLowerCase() && user.isVerified
    )
  ) {
    return "Username already exists.";
  }

  if (users.some((user) => user.phone === phone && user.isVerified)) {
    return "Phone number already registered.";
  }

  return "";
};

const getAuthErrorResponse = (error) => {
  if (
    error.message === "OTP verification failed" ||
    error.message === OTP_PHONE_MISMATCH_ERROR ||
    error.name === "RegisterConflict" ||
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
  ) {
    return {
      status: 400,
      message:
        error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
          ? "Username or phone number is already registered."
          : error.message,
    };
  }

  if (
    error.message === MSG91_SERVER_CONFIG_ERROR ||
    error.message === MSG91_SERVER_AUTH_ERROR ||
    error.message === MSG91_SERVER_VERIFY_ERROR ||
    error.message === GOOGLE_SERVER_CONFIG_ERROR ||
    error.message === SERVER_AUTH_CONFIG_ERROR
  ) {
    return { status: 500, message: error.message };
  }

  if (error.message === GOOGLE_VERIFY_ERROR) {
    return { status: 401, message: error.message };
  }

  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    (error.code === "P1001" || error.code === "P2024")
  ) {
    return { status: 503, message: DATABASE_UNAVAILABLE_ERROR };
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2022") {
    return { status: 503, message: DATABASE_SCHEMA_ERROR };
  }

  return { status: 500, message: "Server error" };
};

export const register = async (req, res) => {
  const { username, password, phone } = req.body || {};
  const trimmedUsername = cleanText(username, 60);
  const normalizedPhone = normalizePhone(phone);

  if (!trimmedUsername || !password || !phone) {
    return res
      .status(400)
      .json({ message: "Username, password, and phone are required.", success: false });
  }

  if (!USERNAME_PATTERN.test(trimmedUsername)) {
    return res.status(400).json({
      message: "Usernames need 3 or more letters, numbers, dots, dashes or underscores.",
      success: false,
    });
  }

  if (!PHONE_PATTERN.test(normalizedPhone)) {
    return res.status(400).json({ message: "Enter a valid phone number.", success: false });
  }

  if (typeof password !== "string" || !passwordMeetsRequirements(password)) {
    return res.status(400).json({
      message: PASSWORD_REQUIREMENTS_MESSAGE,
      success: false,
    });
  }

  try {
    const existingUsers = await prisma.user.findMany({
      where: {
        OR: [
          { username: { equals: trimmedUsername, mode: "insensitive" } },
          { phone: normalizedPhone },
        ],
      },
      select: {
        id: true,
        username: true,
        phone: true,
        isVerified: true,
      },
    });

    const conflictMessage = getConflictMessage(existingUsers, trimmedUsername, normalizedPhone);

    if (conflictMessage) {
      return res.json({
        message: conflictMessage,
        success: false,
      });
    }

    res.json({ success: true, phone: normalizedPhone });
  } catch (error) {
    console.error("Register error:", error);
    const { status, message } = getAuthErrorResponse(error);
    res.status(status).json({ message, success: false });
  }
};

export const completeRegister = async (req, res) => {
  const { username, password, phone, accessToken } = req.body || {};
  const trimmedUsername = cleanText(username, 60);
  const normalizedPhone = normalizePhone(phone);

  if (!trimmedUsername || !password || !phone || !accessToken) {
    return res.status(400).json({
      message: "Username, password, phone, and OTP access token are required.",
      success: false,
    });
  }

  if (!USERNAME_PATTERN.test(trimmedUsername)) {
    return res.status(400).json({
      message: "Usernames need 3 or more letters, numbers, dots, dashes or underscores.",
      success: false,
    });
  }

  if (!PHONE_PATTERN.test(normalizedPhone)) {
    return res.status(400).json({ message: "Enter a valid phone number.", success: false });
  }

  if (typeof password !== "string" || !passwordMeetsRequirements(password)) {
    return res.status(400).json({
      message: PASSWORD_REQUIREMENTS_MESSAGE,
      success: false,
    });
  }

  try {
    await verifyMsg91AccessToken(accessToken, normalizedPhone);

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.$transaction(async (tx) => {
      const existingUsers = await tx.user.findMany({
        where: {
          OR: [
          { username: { equals: trimmedUsername, mode: "insensitive" } },
          { phone: normalizedPhone },
        ],
        },
        select: {
          id: true,
          username: true,
          phone: true,
          isVerified: true,
        },
      });

      const conflictMessage = getConflictMessage(existingUsers, trimmedUsername, normalizedPhone);
      if (conflictMessage) {
        const error = new Error(conflictMessage);
        error.name = "RegisterConflict";
        throw error;
      }

      const staleUsers = existingUsers.filter((existingUser) => !existingUser.isVerified);
      if (staleUsers.length > 0) {
        await tx.user.deleteMany({
          where: {
            id: {
              in: staleUsers.map((existingUser) => existingUser.id),
            },
          },
        });
      }

      return tx.user.create({
        data: {
          username: trimmedUsername,
          password: hashedPassword,
          phone: normalizedPhone,
          isVerified: true,
          isAdmin: false,
        },
        select: {
          username: true,
          password: true,
          isAdmin: true,
        },
      });
    });

    res.json({
      success: true,
      accessToken: issueAccessToken(user),
      message: "Registration successful.",
      user: {
        username: user.username,
        isAdmin: Boolean(user.isAdmin),
      },
    });
  } catch (error) {
    console.error("Complete register error:", error);
    const { status, message } = getAuthErrorResponse(error);
    res.status(status).json({ message, success: false });
  }
};

export const login = async (req, res) => {
  const { username, password } = req.body || {};
  const trimmedUsername = typeof username === "string" ? username.trim() : "";

  if (!trimmedUsername || typeof password !== "string" || !password) {
    return res.status(400).json({
      message: "Username and password are required.",
      success: false,
    });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { username: trimmedUsername },
      select: {
        username: true,
        password: true,
        phone: true,
        isVerified: true,
      },
    });

    // One answer for unknown users and wrong passwords, so usernames can't be probed.
    const validPassword = await bcrypt.compare(password, user?.password || UNKNOWN_USER_HASH);
    if (!user || !validPassword) {
      return res.status(401).json({ message: INVALID_LOGIN_MESSAGE, success: false });
    }

    if (!user.isVerified) {
      return res.status(403).json({
        message: "Account not verified. Complete signup with OTP first.",
        success: false,
      });
    }

    if (!user.phone) {
      return res.status(403).json({
        message: "This account has no phone number. Please sign in with Google.",
        success: false,
      });
    }

    res.json({ success: true, phone: user.phone, loginTicket: issueLoginTicket(user) });
  } catch (error) {
    console.error("Login error:", error);
    const { status, message } = getAuthErrorResponse(error);
    res.status(status).json({ message, success: false });
  }
};

export const completeLogin = async (req, res) => {
  const { username, accessToken, loginTicket } = req.body || {};
  const trimmedUsername = typeof username === "string" ? username.trim() : "";

  if (!trimmedUsername || !accessToken) {
    return res.status(400).json({
      message: "Username and OTP access token are required.",
      success: false,
    });
  }

  try {
    const ticket = verifyLoginTicket(loginTicket, trimmedUsername);
    const user = ticket
      ? await prisma.user.findUnique({
          where: { username: trimmedUsername },
          select: {
            username: true,
            password: true,
            phone: true,
            isAdmin: true,
            isVerified: true,
          },
        })
      : null;

    if (!user?.isVerified || ticket.pwd !== passwordFingerprint(user.password)) {
      return res.status(401).json({
        message: "Your login session expired. Please enter your password again.",
        success: false,
      });
    }

    await verifyMsg91AccessToken(accessToken, normalizePhone(user.phone));

    // ADMIN_USERNAMES promotes an account; removing admin access is done from the admin panel.
    if (!user.isAdmin && isAdminUsername(user.username)) {
      await prisma.user.update({
        where: { username: user.username },
        data: { isAdmin: true },
      });
      user.isAdmin = true;
    }

    res.json({
      success: true,
      accessToken: issueAccessToken(user),
      message: "Login successful.",
      user: {
        username: user.username,
        isAdmin: Boolean(user.isAdmin),
      },
    });
  } catch (error) {
    console.error("Complete login error:", error);
    const { status, message } = getAuthErrorResponse(error);
    res.status(status).json({ message, success: false });
  }
};

export const getProtected = (req, res) => {
  res.json({ success: true, message: "Protected content", user: req.user });
};

export const googleAuthenticate = async (req, res) => {
  const { credential } = req.body || {};

  if (typeof credential !== "string" || !credential) {
    return res.status(400).json({
      message: "Google credential is required.",
      success: false,
    });
  }

  try {
    const payload = await verifyGoogleCredential(credential);
    const email = String(payload.email || "").trim().toLowerCase();
    const googleId = String(payload.sub || "").trim();

    const user = await prisma.$transaction(async (tx) => {
      const matchedUser = await tx.user.findFirst({
        where: {
          OR: [{ googleId }, { email }],
        },
      });

      const firstName = String(payload.given_name || matchedUser?.firstName || "").trim() || null;
      const lastName = String(payload.family_name || matchedUser?.lastName || "").trim() || null;
      const preferredUsername = buildPreferredGoogleUsername(payload);

      if (matchedUser) {
        const resolvedUsername = matchedUser.username
          ? matchedUser.username
          : await getUniqueUsername(tx, preferredUsername, matchedUser.id);

        return tx.user.update({
          where: { id: matchedUser.id },
          data: {
            username: resolvedUsername,
            email,
            googleId,
            firstName,
            lastName,
            isVerified: true,
            isAdmin: matchedUser.isAdmin || isAdminUsername(resolvedUsername),
          },
        });
      }

      const username = await getUniqueUsername(tx, preferredUsername);
      const generatedPassword = await bcrypt.hash(randomBytes(24).toString("hex"), 10);

      return tx.user.create({
        data: {
          username,
          email,
          googleId,
          password: generatedPassword,
          firstName,
          lastName,
          isVerified: true,
          isAdmin: false,
        },
      });
    });

    res.json({
      success: true,
      accessToken: issueAccessToken(user),
      message: "Google sign-in successful.",
      user: {
        username: user.username,
        isAdmin: Boolean(user.isAdmin),
      },
    });
  } catch (error) {
    console.error("Google auth error:", error);
    const { status, message } = getAuthErrorResponse(error);
    res.status(status).json({ message, success: false });
  }
};
