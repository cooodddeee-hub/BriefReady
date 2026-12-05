import fs from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { z } from "zod";

const serverEnvPath = fileURLToPath(new URL("../../.env", import.meta.url));
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
} else {
  dotenv.config();
}

const EnvSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CLIENT_ORIGIN: z
    .url()
    .default("http://localhost:5173")
    .transform((value) => value.replace(/\/+$/, "")),
  // Set to 1 when deployed behind a single trusted reverse proxy (never unrestricted true).
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  // Cloudflare Workers AI credentials remain optional at startup so /api/health
  // stays available when AI credentials are not configured yet.
  CLOUDFLARE_ACCOUNT_ID: z.string().trim().optional(),
  CLOUDFLARE_API_TOKEN: z.string().trim().optional(),
  CLOUDFLARE_AI_MODEL: z
    .string()
    .trim()
    .min(1)
    .default("@cf/meta/llama-3.3-70b-instruct-fp8-fast"),
  CLOUDFLARE_AI_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(500)
    .max(90000)
    .default(45000),
  CLOUDFLARE_AI_MAX_TOKENS: z.coerce
    .number()
    .int()
    .min(256)
    .max(8192)
    .default(2048),
});

const parsed = EnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "Invalid server environment configuration:",
    z.flattenError(parsed.error).fieldErrors,
  );
  process.exit(1);
}

export const env = parsed.data;
