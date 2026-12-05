import { z } from "zod";

/**
 * Input contract for future request-to-brief analysis.
 */
export const BriefRequestInputSchema = z.object({
  rawRequest: z
    .string()
    .trim()
    .min(10, "Please provide at least 10 characters describing the project request.")
    .max(10000, "Project request must be 10,000 characters or fewer."),
  clientContext: z.string().trim().max(2000).optional(),
});

export type BriefRequestInput = z.infer<typeof BriefRequestInputSchema>;
