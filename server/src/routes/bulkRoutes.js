import express from "express";
import { submitBulkInquiry } from "../controllers/bulkController.js";
import { inquiryLimiter } from "../middleware/rateLimit.js";

const router = express.Router();

router.post("/bulk-inquiry", inquiryLimiter, submitBulkInquiry);

export default router;
