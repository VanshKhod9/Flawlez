import "./src/config/env.js";

const [{ default: express }, { default: cors }, { default: helmet }, { apiLimiter }, { initializeTables }, { default: routes }, { razorpayWebhook }] =
  await Promise.all([
    import("express"),
    import("cors"),
    import("helmet"),
    import("./src/middleware/rateLimit.js"),
    import("./src/config/database.js"),
    import("./src/routes/index.js"),
    import("./src/controllers/orderController.js"),
  ]);

if (String(process.env.ACCESS_TOKEN_SECRET || "").length < 32) {
  console.warn("ACCESS_TOKEN_SECRET is missing or shorter than 32 characters. Set a long random value.");
}

const app = express();
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

const allowedOrigins = (process.env.CORS_ORIGINS || process.env.FRONTEND_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

if (allowedOrigins.length === 0) {
  console.warn("CORS_ORIGINS is not set, so any website can call this API. Set it to your site's address.");
}

app.use(
  cors({
    origin: allowedOrigins.length === 0 ? true : allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: false,
  })
);

app.post("/api/payments/webhook", express.raw({ type: "application/json" }), razorpayWebhook);
app.use("/api", apiLimiter);
// Only product uploads carry images, so only they accept large requests.
app.use("/api/admin/products", express.json({ limit: "10mb" }));
app.use(express.json({ limit: "1mb" }));

// Initialize database tables
await initializeTables();

// API routes
app.use("/api", routes);

app.use((error, _req, res, next) => {
  if (error?.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Uploaded image is too large. Please use a smaller image.",
    });
  }

  if (res.headersSent) {
    return next(error);
  }

  const status = error?.status >= 400 && error?.status < 500 ? error.status : 500;
  if (status === 500) console.error("Unhandled error:", error);

  res.status(status).json({
    success: false,
    message: status === 500 ? "Server error" : "The request could not be read.",
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
