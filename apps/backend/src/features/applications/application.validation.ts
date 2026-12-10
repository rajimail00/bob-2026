import { z } from "zod";

export const createApplicationSchema = z.object({
  message: z.string().trim().max(1000).default(""),
  voiceNoteUrl: z.string().url().optional(),
}).refine((input) => Boolean(input.message.trim() || input.voiceNoteUrl), {
  message: "Add a short message or voice note",
});
export type CreateApplicationInput = z.infer<typeof createApplicationSchema>;

export const applicationIdParamsSchema = z.object({
  id: z.string().min(1),
});

export const respondToOfferSchema = z.object({
  accept: z.boolean(),
});
export type RespondToOfferInput = z.infer<typeof respondToOfferSchema>;
