import crypto from "node:crypto";
import jwt from "jsonwebtoken";

export const PASSWORD_REQUIREMENTS_MESSAGE =
  "Password must be at least 8 characters and include uppercase, lowercase, a number, and a special character.";

export const PASSWORD_REQUIREMENTS_HINT =
  "Use 8+ characters with uppercase, lowercase, a number, and a special character.";

const adminUsernames = () =>
  (process.env.ADMIN_USERNAMES || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

// Exact match: usernames are case-sensitive, so "Admin" and "admin" are different accounts.
export const isAdminUsername = (username) =>
  adminUsernames().includes(String(username || "").trim());

// Case-insensitive: nobody may sign up with an admin name or a look-alike of it.
export const isReservedUsername = (username) => {
  const candidate = String(username || "").trim().toLowerCase();
  return adminUsernames().some((name) => name.toLowerCase() === candidate);
};

const LOGIN_TICKET_PURPOSE = "login-otp";

const getSecret = () => {
  if (!process.env.ACCESS_TOKEN_SECRET) {
    throw new Error("Server authentication is not configured. Add ACCESS_TOKEN_SECRET on the backend.");
  }

  return process.env.ACCESS_TOKEN_SECRET;
};

// Ties a session to the current password, so changing it signs out every other session.
export const passwordFingerprint = (passwordHash) =>
  crypto
    .createHmac("sha256", getSecret())
    .update(String(passwordHash || ""))
    .digest("hex")
    .slice(0, 24);

export const issueAccessToken = (user) =>
  jwt.sign(
    {
      username: user.username,
      isAdmin: Boolean(user.isAdmin),
      pwd: passwordFingerprint(user.password),
    },
    getSecret(),
    { algorithm: "HS256", expiresIn: "7d" }
  );

export const verifySessionToken = (token) => {
  const decoded = jwt.verify(token, getSecret(), { algorithms: ["HS256"] });

  if (decoded.purpose || typeof decoded.username !== "string") {
    throw new Error("Not a session token.");
  }

  return decoded;
};

// Proof that the password step succeeded. It is only good for finishing that login.
export const issueLoginTicket = (user) =>
  jwt.sign(
    {
      purpose: LOGIN_TICKET_PURPOSE,
      username: user.username,
      pwd: passwordFingerprint(user.password),
    },
    getSecret(),
    { algorithm: "HS256", expiresIn: "10m" }
  );

export const verifyLoginTicket = (ticket, username) => {
  try {
    const decoded = jwt.verify(String(ticket || ""), getSecret(), { algorithms: ["HS256"] });
    return decoded.purpose === LOGIN_TICKET_PURPOSE && decoded.username === username
      ? decoded
      : null;
  } catch {
    return null;
  }
};

export const normalizePhone = (phone) => {
  const normalized = String(phone || "").trim();
  const digits = normalized.replace(/\D/g, "");

  if (normalized.startsWith("+")) {
    return `+${digits}`;
  }

  if (digits.length === 10) {
    return `+91${digits}`;
  }

  if (digits.length === 12 && digits.startsWith("91")) {
    return `+${digits}`;
  }

  return `+${digits}`;
};

export const passwordMeetsRequirements = (password) => {
  const value = String(password || "");

  return (
    value.length >= 8 &&
    value.length <= 128 &&
    /[A-Z]/.test(value) &&
    /[a-z]/.test(value) &&
    /\d/.test(value) &&
    /[^A-Za-z0-9]/.test(value)
  );
};
