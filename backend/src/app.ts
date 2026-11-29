import * as Sentry from "@sentry/node";

if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || "development",
    tracesSampleRate: 1.0,
  });
}

import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import swaggerUi from "swagger-ui-express";
import apiRoutes from "./routes/index.js";
import { swaggerDocument } from "./docs/swaggerSpec.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { apiGlobalLimiter } from "./middleware/rateLimiter.js";
import { incrementRequestCounter } from "./controllers/systemController.js";
import { ENV } from "./config/env.js";
import { logger } from "./config/logger.js";

export function createExpressApp(): express.Application {
  const app = express();

  // 1. Security Headers via Helmet (OWASP Requirement)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: [
            "'self'",
            "'unsafe-inline'",
            "'unsafe-eval'",
            "https://cdnjs.cloudflare.com",
          ],
          styleSrc: [
            "'self'",
            "'unsafe-inline'",
            "https://fonts.googleapis.com",
          ],
          fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'", "*"],
        },
      },
      crossOriginEmbedderPolicy: false,
    }),
  );

  // 2. CORS configuration
  const corsOrigin =
    typeof ENV.CORS_ORIGIN === "string" && ENV.CORS_ORIGIN.trim() !== ""
      ? ENV.CORS_ORIGIN.split(",").map((o) => o.trim())
      : true;
  app.use(
    cors({
      origin: corsOrigin,
      credentials: true,
    }),
  );

  // 3. Body parsers with payload limit protection
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(cookieParser());

  // 4. HTTP Request Logger via Morgan with Better Stack stream
  const morganStream = {
    write: (message: string) => {
      logger.info(message.trim());
    },
  };
  app.use(morgan("dev", { stream: morganStream }));

  // 5. Global metrics increment
  app.use((_req, _res, next) => {
    incrementRequestCounter();
    next();
  });

  // 5. Global API Rate Limiter
  app.use("/api/", apiGlobalLimiter);

  // 6. Swagger Documentation endpoints
  app.get("/api/docs/json", (_req, res) => {
    res.json(swaggerDocument);
  });
  app.use(
    "/api/docs",
    swaggerUi.serve,
    swaggerUi.setup(swaggerDocument, {
      customCss: ".swagger-ui .topbar { display: none }",
      customSiteTitle: "Course Platform REST API Documentation",
    }),
  );

  // 7. Mount Core API v1 routes
  app.use("/api/v1", apiRoutes);

  // Sentry Express error handler
  if (process.env.SENTRY_DSN) {
    Sentry.setupExpressErrorHandler(app);
  }

  // 8. Global Error Handler (OWASP generic errors in production)
  app.use(errorHandler);

  return app;
}
