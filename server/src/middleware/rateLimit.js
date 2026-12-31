import { ipKeyGenerator, rateLimit } from "express-rate-limit";

const MINUTE = 60 * 1000;

// Render sits behind Cloudflare, which overwrites cf-connecting-ip with the real
// visitor address. The header is only trusted there, since anyone can send it to
// a server that is reachable directly.
const clientIp = (req) => {
  const forwarded = process.env.RENDER ? req.headers["cf-connecting-ip"] : null;
  return ipKeyGenerator(String(forwarded || req.ip || "unknown"));
};

const createLimiter = ({ windowMs, limit, message, ...options }) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: clientIp,
    message: { success: false, message },
    ...options,
  });

export const apiLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 600,
  message: "Too many requests. Please slow down and try again shortly.",
});

export const authLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 60,
  message: "Too many sign-in attempts. Please try again in 15 minutes.",
});

// Counts only failed attempts against one username from one address.
export const loginLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 8,
  message: "Too many failed sign-in attempts. Please try again in 15 minutes.",
  skipSuccessfulRequests: true,
  keyGenerator: (req) =>
    `${clientIp(req)}:${String(req.body?.username || "").trim().toLowerCase().slice(0, 60)}`,
});

export const passwordLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 8,
  message: "Too many password attempts. Please try again in 15 minutes.",
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `user:${req.user.username}`,
});

export const checkoutLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 40,
  message: "Too many checkout attempts. Please try again shortly.",
});

export const inquiryLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: 5,
  message: "Too many inquiries sent. Please try again later.",
});

export const reviewLimiter = createLimiter({
  windowMs: 60 * MINUTE,
  limit: 20,
  message: "Too many reviews submitted. Please try again later.",
});
