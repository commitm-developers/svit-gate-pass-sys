import { randomUUID } from "node:crypto";
import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { env } from "./config/env.js";
import { corsMiddleware, verifyRequestOrigin } from "./config/cors.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { notFound } from "./middleware/notFound.js";
import apiRoutes from "./modules/index.js";
import { logger } from "./utils/logger.js";

const app = express();

app.disable("x-powered-by");

// Behind Render/Railway/nginx the real client IP and HTTPS info come from the proxy
if (env.isProduction) {
  app.set("trust proxy", 1);
}

app.use(
  pinoHttp({
    logger,
    genReqId: (_req, res) => {
      const id = randomUUID();
      res.setHeader("X-Request-Id", id);
      return id;
    },
    autoLogging: { ignore: (req) => req.url === "/api/v1/health" },
  }),
);
app.use(helmet());
app.use(corsMiddleware);
app.use(verifyRequestOrigin);
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: false, limit: "10kb" }));

app.use("/api/v1", apiRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
