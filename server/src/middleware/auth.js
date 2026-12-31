import prisma from "../config/prisma.js";
import { passwordFingerprint, verifySessionToken } from "../utils/auth.js";

const readToken = (req) => {
  const [scheme, token] = String(req.headers.authorization || "").split(" ");
  return scheme === "Bearer" && token ? token : null;
};

// The account is loaded on every request, so removing admin rights, deleting a
// user or changing a password takes effect immediately.
const loadSessionUser = async (token) => {
  let decoded;

  try {
    decoded = verifySessionToken(token);
  } catch {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { username: decoded.username },
    select: { username: true, password: true, isAdmin: true, isVerified: true },
  });

  if (!user || !user.isVerified) return null;

  // Sessions issued before this check existed have no fingerprint; they still
  // expire within 7 days.
  if (decoded.pwd && decoded.pwd !== passwordFingerprint(user.password)) return null;

  return { username: user.username, isAdmin: Boolean(user.isAdmin) };
};

export const verifyToken = async (req, res, next) => {
  const token = readToken(req);

  if (!token) {
    return res.status(401).json({ message: "No token provided", success: false });
  }

  const user = await loadSessionUser(token);

  if (!user) {
    return res
      .status(401)
      .json({ message: "Invalid or expired token. Please login again.", success: false });
  }

  req.user = user;
  next();
};

// For public routes that show extra detail to signed-in users.
export const optionalAuth = async (req, _res, next) => {
  const token = readToken(req);
  if (token) {
    req.user = (await loadSessionUser(token)) || undefined;
  }
  next();
};

export const requireAdmin = (req, res, next) => {
  if (!req.user?.isAdmin) {
    return res.status(403).json({ message: "Admin access required.", success: false });
  }

  next();
};
