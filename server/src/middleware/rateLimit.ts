import type { NextFunction, Request, Response } from "express";

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

/**
 * Creates a lightweight fixed-window in-memory rate limiter keyed by client IP.
 * Suitable for single-instance MVP protection against accidental request floods or abuse.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const { windowMs, maxRequests } = options;
  const buckets = new Map<string, BucketEntry>();
  let lastCleanup = Date.now();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();

    if (now - lastCleanup >= windowMs) {
      for (const [key, entry] of buckets.entries()) {
        if (entry.resetAt <= now) {
          buckets.delete(key);
        }
      }
      lastCleanup = now;
    }

    const clientKey = req.ip || req.socket.remoteAddress || "unknown";
    const existing = buckets.get(clientKey);

    if (!existing || existing.resetAt <= now) {
      buckets.set(clientKey, {
        count: 1,
        resetAt: now + windowMs,
      });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existing.resetAt - now) / 1000),
      );
      res.setHeader("Retry-After", String(retryAfterSeconds));
      res.status(429).json({
        error: "Too many requests. Please wait a moment and try again.",
        code: "RATE_LIMIT_EXCEEDED",
      });
      return;
    }

    existing.count += 1;
    next();
  };
}
