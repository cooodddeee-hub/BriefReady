import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import type { AiService } from "./ai/ai.types.js";
import { createCloudflareAiService } from "./ai/cloudflare.service.js";
import { env } from "./config/env.js";
import {
  createRateLimiter,
  type RateLimitOptions,
} from "./middleware/rateLimit.js";
import { createAiRouter } from "./routes/ai.js";
import { createAnalyzeRouter } from "./routes/analyze.js";
import { createBriefRouter } from "./routes/brief.js";
import { healthRouter } from "./routes/health.js";
import { createQuestionsRouter } from "./routes/questions.js";

export interface AppDependencies {
  aiService?: AiService;
  rateLimit?: RateLimitOptions | false;
  clientOrigin?: string;
  trustProxy?: number;
}

const DEFAULT_RATE_LIMIT: RateLimitOptions = {
  windowMs: 60_000,
  maxRequests: 60,
};

export function createApp(deps: AppDependencies = {}) {
  const app = express();
  const aiService = deps.aiService ?? createCloudflareAiService();
  const trustProxyHops = deps.trustProxy ?? env.TRUST_PROXY_HOPS;

  app.disable("x-powered-by");
  if (trustProxyHops > 0) {
    app.set("trust proxy", trustProxyHops);
  }

  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Permitted-Cross-Domain-Policies", "none");
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=()",
    );
    next();
  });

  const allowedOrigin = (deps.clientOrigin ?? env.CLIENT_ORIGIN).replace(
    /\/+$/,
    "",
  );

  app.use(
    cors({
      origin: (requestOrigin, callback) => {
        if (!requestOrigin) {
          callback(null, false);
          return;
        }
        callback(null, requestOrigin === allowedOrigin);
      },
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type"],
      exposedHeaders: ["Content-Disposition", "Retry-After"],
      credentials: false,
    }),
  );
  app.use(express.json({ limit: "1mb" }));

  const limiter =
    deps.rateLimit === false
      ? null
      : createRateLimiter(deps.rateLimit ?? DEFAULT_RATE_LIMIT);

  app.use("/api/health", healthRouter);
  if (limiter) {
    app.use("/api/ai", limiter);
    app.use("/api/analyze", limiter);
    app.use("/api/questions", limiter);
    app.use("/api/brief", limiter);
  }

  app.use("/api/ai", createAiRouter(aiService));
  app.use("/api/analyze", createAnalyzeRouter(aiService));
  app.use("/api/questions", createQuestionsRouter(aiService));
  app.use("/api/brief", createBriefRouter(aiService));

  app.use((_req, res) => {
    res.status(404).json({ error: "Not found" });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const httpErr = err as { status?: number; statusCode?: number; type?: string };
    const status = httpErr.status ?? httpErr.statusCode;

    if (status === 413 || httpErr.type === "entity.too.large") {
      res.status(413).json({
        error: "Request body exceeds maximum allowed size.",
        code: "PAYLOAD_TOO_LARGE",
      });
      return;
    }

    if (err instanceof SyntaxError && status === 400) {
      res.status(400).json({
        error: "Invalid JSON request body.",
        code: "INVALID_JSON",
      });
      return;
    }

    console.error("Unhandled server error:", err.message);
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}
