import { Router } from "express";
import { HealthResponseSchema } from "@briefready/shared";

export const healthRouter = Router();

/**
 * GET /api/health
 * Returns service availability and uptime metadata.
 */
healthRouter.get("/", (_req, res) => {
  const payload = HealthResponseSchema.parse({
    status: "ok",
    service: "briefready-api",
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
  });

  res.status(200).json(payload);
});
