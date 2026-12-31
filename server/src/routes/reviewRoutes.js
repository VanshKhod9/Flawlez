import express from "express";
import { getReviews, addReview, updateReview, deleteReview } from "../controllers/reviewController.js";
import { optionalAuth, verifyToken } from "../middleware/auth.js";
import { reviewLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

router.get("/reviews", optionalAuth, getReviews);
router.post("/reviews", verifyToken, reviewLimiter, addReview);
router.put("/reviews/:id", verifyToken, reviewLimiter, updateReview);
router.delete("/reviews/:id", verifyToken, deleteReview);

export default router;
