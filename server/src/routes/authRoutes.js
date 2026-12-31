import express from "express";
import {
  register,
  completeRegister,
  login,
  completeLogin,
  googleAuthenticate,
  getProtected,
} from "../controllers/authController.js";
import { verifyToken } from "../middleware/auth.js";
import { authLimiter, loginLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

router.post("/register", authLimiter, register);
router.post("/register/complete", authLimiter, completeRegister);
router.post("/login", authLimiter, loginLimiter, login);
router.post("/login/complete", authLimiter, completeLogin);
router.post("/google", authLimiter, googleAuthenticate);
router.get("/protected", verifyToken, getProtected);

export default router;
