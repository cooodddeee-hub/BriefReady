import { z } from "zod";

/**
 * Request body contract for POST /api/ai/test.
 */
export const AiTestRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Message is required.")
    .max(2000, "Message must be 2,000 characters or fewer."),
});

export type AiTestRequest = z.infer<typeof AiTestRequestSchema>;

/**
 * Validated structured response returned by POST /api/ai/test.
 */
export const AiTestResponseSchema = z.object({
  status: z.literal("success"),
  message: z.string().min(1),
  testResult: z.string().min(1),
});

export type AiTestResponse = z.infer<typeof AiTestResponseSchema>;
